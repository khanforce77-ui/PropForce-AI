import { Inject, Injectable, Logger } from '@nestjs/common';
import { withTenant, withUser, type PrismaClient } from '@propforce/db';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/app-error';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { PRISMA } from '../database/database.module';
import { EmailSender } from '../email/email.sender';
import type { RegisterInput } from './auth.schemas';
import { generateToken, getDummyHash, hashPassword, hashToken, verifyPassword } from './crypto';
import { JwtService, type MfaMethod } from './jwt.service';
import { MfaService } from './mfa.service';
import { maskPhone, WhatsAppOtpService } from './whatsapp-otp.service';
import { mergeWithDefaults, type PlatformSettings } from '../platform/site-content.schemas';
import { renderEmail } from '../email/templates';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export type LoginResult =
  | { mfaRequired: false; tokens: IssuedTokens }
  | {
      mfaRequired: true;
      mfaToken: string;
      /** Second factors this login may use; recovery codes always work too. */
      mfaMethods: MfaMethod[];
      /** Masked number WhatsApp codes go to, when WhatsApp is one of the methods. */
      phoneHint?: string;
    };

const invalidCredentials = () =>
  new AppError(401, 'AUTH_INVALID_CREDENTIALS', 'Email or password is incorrect.');
const invalidSession = () => new AppError(401, 'AUTH_SESSION_INVALID', 'Please sign in again.');

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'agency'}-${randomUUID().slice(0, 6)}`;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly email: EmailSender,
    private readonly jwt: JwtService,
    private readonly mfa: MfaService,
    private readonly otp: WhatsAppOtpService,
  ) {}

  /**
   * Creates the user, the agency (tenant), its settings and the owner membership.
   * The response is identical whether or not the email already exists, so registration
   * cannot be used to discover accounts; an existing user gets a notice email instead.
   */
  async register(input: RegisterInput): Promise<void> {
    const signups = await this.prisma.featureFlag.findUnique({
      where: { key: 'platform.allow_signups' },
    });
    if (signups && !signups.enabled) {
      throw new AppError(403, 'SIGNUPS_CLOSED', 'New agency sign-ups are closed right now.');
    }
    if (input.accountType === 'developer' && input.agency.emirate !== 'Dubai') {
      throw new AppError(
        400,
        'VALIDATION_FAILED',
        'Developer accounts are available in Dubai only.',
        [{ path: 'agency.emirate', message: 'Developer accounts are Dubai only' }],
      );
    }
    if (!this.config.supportedEmirates.includes(input.agency.emirate)) {
      throw new AppError(400, 'VALIDATION_FAILED', 'This emirate is not supported yet.', [
        {
          path: 'agency.emirate',
          message: `Supported: ${this.config.supportedEmirates.join(', ')}`,
        },
      ]);
    }

    // A WhatsApp number proven with a code (POST /auth/phone/send) is saved as verified.
    let phone: string | null = null;
    if (input.phone && input.phoneCode) {
      phone = this.otp.parsePhone(input.phone);
      await this.otp.verify('phone_verify', phone, input.phoneCode);
      // Only the number's owner (who has just entered the code) learns that it is taken.
      if (await this.prisma.user.findUnique({ where: { phone } })) throw phoneInUse();
    }

    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      await this.safeSend({
        to: input.email,
        subject: 'Someone tried to register with your email',
        ...renderEmail(
          {
            preheader: 'An account already exists for this email.',
            heading: 'You already have a PropForce account',
            paragraphs: [
              'Someone tried to register a new account with this email address, but an account already exists.',
              'If this was you, sign in, or reset your password if you forgot it.',
            ],
            button: { label: 'Reset password', url: `${this.config.webUrl}/reset-password` },
            footnote: 'If this was not you, you can ignore this email. Your account is unchanged.',
          },
          this.config.webUrl,
        ),
      });
      return;
    }

    const passwordHash = await hashPassword(input.password);
    const agencyId = randomUUID();
    // Plan and limits for new agencies, as set by platform admins.
    const defaults = (
      mergeWithDefaults(
        'platform',
        (await this.prisma.siteSetting.findUnique({ where: { key: 'platform' } }))?.value,
      ) as PlatformSettings
    ).newAgencyDefaults;
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        ...(phone ? { phone, phoneVerifiedAt: new Date() } : {}),
      },
    });

    try {
      await withTenant(this.prisma, { tenantId: agencyId, userId: user.id }, async (tx) => {
        await tx.agency.create({
          data: {
            id: agencyId,
            name: input.agency.name,
            kind: input.accountType,
            slug: slugify(input.agency.name),
            emirate: input.agency.emirate,
            plan: defaults.plan,
            seatLimit: defaults.seatLimit,
            listingLimit: defaults.listingLimit,
            settings: { create: {} },
          },
        });
        await tx.membership.create({
          data: { tenantId: agencyId, userId: user.id, role: 'owner' },
        });
        await tx.auditLog.create({
          data: {
            tenantId: agencyId,
            actorType: 'user',
            actorUserId: user.id,
            action: 'agency.registered',
            entityType: 'agency',
            entityId: agencyId,
            after: {
              name: input.agency.name,
              emirate: input.agency.emirate,
              kind: input.accountType,
            },
          },
        });
      });
    } catch (err) {
      // Keep registration atomic from the user's point of view.
      await this.prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      throw err;
    }

    await this.sendVerification(user.id, user.email);
  }

  async verifyEmail(token: string): Promise<void> {
    const record = await this.consumeToken(token, 'email_verification');
    await this.prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    });
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt) return;
    await this.sendVerification(user.id, user.email);
  }

  async login(email: string, password: string, client: ClientInfo): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) {
      await verifyPassword(await getDummyHash(), password);
      throw invalidCredentials();
    }
    if (!(await verifyPassword(user.passwordHash, password))) throw invalidCredentials();
    if (!user.emailVerifiedAt) {
      throw new AppError(403, 'AUTH_EMAIL_UNVERIFIED', 'Please verify your email address first.');
    }
    const methods = await this.mfa.methods(user.id);
    if (methods.length > 0) return this.mfaStep(user.id, methods, user.phone);
    return { mfaRequired: false, tokens: await this.startSession(user.id, client) };
  }

  /**
   * Sign-in with a WhatsApp code, step 1. The answer is the same whether or not the number has
   * an account: unknown numbers get no message, but the request still counts towards the limits.
   */
  async sendLoginCode(phoneInput: string, client: ClientInfo): Promise<void> {
    const phone = this.otp.parsePhone(phoneInput);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    const deliver = Boolean(user?.phoneVerifiedAt && !user.suspendedAt);
    await this.otp.send('login', phone, {
      ...(deliver && user ? { userId: user.id } : {}),
      ...(client.ip ? { ip: client.ip } : {}),
      deliver,
    });
  }

  /**
   * Sign-in with a WhatsApp code, step 2. The code proves the phone, which is one factor: users
   * with an authenticator app continue to that step. Users whose only second factor is WhatsApp
   * must sign in with their password, so one phone never gives both factors.
   */
  async loginWithCode(phoneInput: string, code: string, client: ClientInfo): Promise<LoginResult> {
    const phone = this.otp.parsePhone(phoneInput);
    await this.otp.verify('login', phone, code);
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user?.phoneVerifiedAt) throw invalidCredentials();
    if (!user.emailVerifiedAt) {
      throw new AppError(403, 'AUTH_EMAIL_UNVERIFIED', 'Please verify your email address first.');
    }
    const methods = await this.mfa.methods(user.id);
    if (methods.includes('totp')) return this.mfaStep(user.id, ['totp'], null);
    if (methods.length > 0 || user.isPlatformAdmin) {
      throw new AppError(
        403,
        'AUTH_PASSWORD_REQUIRED',
        'Your account uses two-step sign-in. Please sign in with your email and password.',
      );
    }
    return { mfaRequired: false, tokens: await this.startSession(user.id, client) };
  }

  /** Sends a code to prove a number before saving it on the signed-in user's account. */
  async sendPhoneCode(userId: string, phoneInput: string, client: ClientInfo): Promise<string> {
    const phone = this.otp.parsePhone(phoneInput);
    const owner = await this.prisma.user.findUnique({ where: { phone } });
    if (owner && owner.id !== userId) throw phoneInUse();
    await this.otp.send('phone_verify', phone, {
      userId,
      ...(client.ip ? { ip: client.ip } : {}),
    });
    return maskPhone(phone);
  }

  /** Saves a number proven with a code. Optionally turns on WhatsApp two-factor too. */
  async verifyPhone(
    userId: string,
    input: { phone: string; code: string; enableMfa: boolean },
  ): Promise<{ recoveryCodes: string[] | null }> {
    const phone = this.otp.parsePhone(input.phone);
    await this.otp.verify('phone_verify', phone, input.code, userId);
    const owner = await this.prisma.user.findUnique({ where: { phone } });
    if (owner && owner.id !== userId) throw phoneInUse();
    await this.prisma.user.update({
      where: { id: userId },
      data: { phone, phoneVerifiedAt: new Date() },
    });
    if (input.enableMfa) return this.mfa.enableWhatsApp(userId);
    return { recoveryCodes: null };
  }

  /** Removes the number (and WhatsApp two-factor). Needs the password. */
  async removePhone(userId: string, password: string): Promise<void> {
    await this.requirePassword(userId, password);
    await this.mfa.disableWhatsApp(userId);
    await this.prisma.user.update({
      where: { id: userId },
      data: { phone: null, phoneVerifiedAt: null },
    });
  }

  async requirePassword(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
      throw new AppError(401, 'AUTH_INVALID_CREDENTIALS', 'Password is incorrect.');
    }
  }

  private async mfaStep(
    userId: string,
    methods: MfaMethod[],
    phone: string | null,
  ): Promise<LoginResult> {
    return {
      mfaRequired: true,
      mfaToken: await this.jwt.signMfaChallenge(userId, methods),
      mfaMethods: methods,
      ...(methods.includes('whatsapp') && phone ? { phoneHint: maskPhone(phone) } : {}),
    };
  }

  /** Completes a login once every required factor has been checked. */
  async startSession(userId: string, client: ClientInfo): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { suspendedAt: true },
    });
    if (user.suspendedAt) throw accountSuspended();
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    return this.createSession(userId, randomUUID(), client);
  }

  /**
   * Rotates the refresh token. A token that was already rotated or revoked is treated as stolen:
   * every session in its family is revoked.
   */
  async refresh(refreshToken: string | undefined, client: ClientInfo): Promise<IssuedTokens> {
    if (!refreshToken) throw invalidSession();
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hashToken(refreshToken) },
    });
    if (!session) throw invalidSession();

    if (session.revokedAt) {
      await this.prisma.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.logger.warn(`Refresh token reuse detected; revoked session family ${session.familyId}`);
      throw invalidSession();
    }
    if (session.expiresAt <= new Date()) throw invalidSession();

    // Revoke atomically so two concurrent refreshes cannot both succeed.
    const revoked = await this.prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count !== 1) throw invalidSession();

    const user = await this.prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) throw invalidSession();
    if (user.suspendedAt) throw accountSuspended();
    return this.createSession(user.id, session.familyId, client);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;
    const token = await this.issueToken(user.id, 'password_reset', RESET_TTL_MS);
    await this.safeSend({
      to: user.email,
      subject: 'Reset your PropForce password',
      ...renderEmail(
        {
          preheader: 'Reset your password within 30 minutes.',
          heading: 'Reset your password',
          paragraphs: ['We received a request to reset the password for your PropForce account.'],
          button: {
            label: 'Choose a new password',
            url: `${this.config.webUrl}/reset-password?token=${token}`,
          },
          footnote:
            'This link expires in 30 minutes. If you did not ask for this, you can ignore this email.',
        },
        this.config.webUrl,
      ),
    });
  }

  /** Sets a new password and signs the user out everywhere. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const record = await this.consumeToken(token, 'password_reset');
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        // Receiving the reset email also proves ownership of the address.
        data: { passwordHash, emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  /** Resolves an access token to an active session. Used by the auth guard. */
  async authenticate(accessToken: string): Promise<{ userId: string; sessionId: string } | null> {
    const claims = await this.jwt.verify(accessToken);
    if (!claims) return null;
    const session = await this.prisma.session.findUnique({ where: { id: claims.sid } });
    // Each access token is bound to one session row. Refresh, logout and password reset revoke
    // that row, so an old access token stops working immediately rather than at expiry.
    if (!session || session.userId !== claims.sub) return null;
    if (session.revokedAt || session.expiresAt <= new Date()) return null;
    return { userId: session.userId, sessionId: session.id };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        locale: true,
        emailVerifiedAt: true,
        isPlatformAdmin: true,
        phone: true,
        phoneVerifiedAt: true,
      },
    });
    const mfaMethods = await this.mfa.methods(userId);
    const mfaEnabled = mfaMethods.length > 0;
    const memberships = await withUser(this.prisma, { userId }, (tx) =>
      tx.membership.findMany({
        where: { userId, status: 'active' },
        select: {
          id: true,
          role: true,
          agency: {
            select: {
              id: true,
              name: true,
              slug: true,
              emirate: true,
              status: true,
              kind: true,
              approvalStatus: true,
              statusReason: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
    // Owners and admins must use two-factor authentication. Enforced on tenant routes (PR 5).
    const mfaRequired =
      user.isPlatformAdmin || memberships.some((m) => m.role === 'owner' || m.role === 'admin');
    return { user: { ...user, mfaEnabled, mfaMethods }, mfaRequired, memberships };
  }

  async listSessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, ip: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return sessions.map((s) => ({ ...s, current: s.id === currentSessionId }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const target = await this.prisma.session.findFirst({ where: { id: sessionId, userId } });
    if (!target) throw new AppError(404, 'NOT_FOUND', 'Session not found.');
    await this.prisma.session.updateMany({
      where: { familyId: target.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ───────────────────────────── helpers ─────────────────────────────

  private async createSession(
    userId: string,
    familyId: string,
    client: ClientInfo,
  ): Promise<IssuedTokens> {
    const refreshToken = generateToken();
    const refreshTokenExpiresAt = new Date(
      Date.now() + this.config.refreshTokenTtlDays * 86_400_000,
    );
    const session = await this.prisma.session.create({
      data: {
        userId,
        familyId,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: refreshTokenExpiresAt,
        ip: client.ip?.slice(0, 64) ?? null,
        userAgent: client.userAgent?.slice(0, 512) ?? null,
      },
    });
    const accessToken = await this.jwt.sign({ sub: userId, sid: session.id });
    return {
      accessToken,
      accessTokenExpiresIn: this.config.jwt.accessTtlSeconds,
      refreshToken,
      refreshTokenExpiresAt,
    };
  }

  private async issueToken(
    userId: string,
    type: 'email_verification' | 'password_reset',
    ttlMs: number,
  ): Promise<string> {
    const token = generateToken();
    await this.prisma.$transaction([
      // Only the latest token of each type stays usable.
      this.prisma.userToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.userToken.create({
        data: {
          userId,
          type,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + ttlMs),
        },
      }),
    ]);
    return token;
  }

  private async consumeToken(token: string, type: 'email_verification' | 'password_reset') {
    const tokenHash = hashToken(token);
    const claimed = await this.prisma.userToken.updateMany({
      where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new AppError(400, 'AUTH_TOKEN_INVALID', 'This link is invalid or has expired.');
    }
    return this.prisma.userToken.findUniqueOrThrow({
      where: { tokenHash },
      include: { user: true },
    });
  }

  private async sendVerification(userId: string, email: string): Promise<void> {
    const token = await this.issueToken(userId, 'email_verification', VERIFICATION_TTL_MS);
    await this.safeSend({
      to: email,
      subject: 'Verify your email for PropForce',
      ...renderEmail(
        {
          preheader: 'Confirm your email to finish setting up PropForce.',
          heading: 'Confirm your email address',
          paragraphs: [
            'Welcome to PropForce. Confirm your email address to finish setting up your account.',
          ],
          button: {
            label: 'Verify email',
            url: `${this.config.webUrl}/verify-email?token=${token}`,
          },
          footnote: 'This link expires in 24 hours.',
        },
        this.config.webUrl,
      ),
    });
  }

  /** Email failures must not reveal account state or break the request; they are logged. */
  private async safeSend(message: Parameters<EmailSender['send']>[0]): Promise<void> {
    try {
      await this.email.send(message);
    } catch (err) {
      this.logger.error(`Failed to send email "${message.subject}": ${(err as Error).message}`);
    }
  }
}

function phoneInUse() {
  return new AppError(
    409,
    'AUTH_PHONE_IN_USE',
    'This WhatsApp number is already linked to another PropForce account.',
  );
}

function accountSuspended() {
  return new AppError(
    403,
    'ACCOUNT_SUSPENDED',
    'This account is suspended. Contact PropForce support.',
  );
}
