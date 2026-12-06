import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PrismaClient } from '@propforce/db';
import type { WhatsAppClient } from '@propforce/whatsapp';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { AppError } from '../common/app-error';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { PRISMA } from '../database/database.module';
import { EncryptionService } from '../security/encryption.service';

export const OTP_WHATSAPP_CLIENT = Symbol('OTP_WHATSAPP_CLIENT');

export type OtpPurpose = 'phone_verify' | 'login' | 'mfa';

/** Matches the expiry shown in the Meta template ("This code expires in 10 minutes"). */
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
/** Per number: at most 3 codes in 15 minutes and 10 in 24 hours. */
const PHONE_SHORT_WINDOW_MS = 15 * 60 * 1000;
const PHONE_SHORT_LIMIT = 3;
const PHONE_DAY_LIMIT = 10;
/** Per IP: at most 10 codes per hour (any number). */
const IP_HOUR_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const rateLimited = () =>
  new AppError(
    429,
    'AUTH_OTP_RATE_LIMITED',
    'Too many codes were requested. Please wait a few minutes and try again.',
  );
const invalidCode = () =>
  new AppError(401, 'AUTH_OTP_INVALID', 'The code is wrong or has expired. Request a new code.');
export const otpUnavailable = () =>
  new AppError(
    503,
    'AUTH_OTP_UNAVAILABLE',
    'WhatsApp codes are not available right now. Please sign in with your email instead.',
  );

/**
 * Normalises a phone number to E.164 digits without "+". Accepts "+971 50 123 4567",
 * "00971501234567" and UAE local "050 123 4567". Returns null if it is not a valid number.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[+\d][\d\s().-]*$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    // already international
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 10) {
    digits = `971${digits.slice(1)}`; // UAE local mobile format
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  // UAE mobiles are 9 digits after 971 and start with 5.
  if (digits.startsWith('971') && !/^9715\d{8}$/.test(digits)) return null;
  return digits;
}

/** "+971 ••• ••567": shows where a code went without revealing the number. */
export function maskPhone(phone: string): string {
  return `+${phone.slice(0, 3)} ••• ••${phone.slice(-3)}`;
}

/**
 * Sends and checks 6-digit codes over WhatsApp from PropForce's own number.
 *
 * Codes are stored only as an HMAC bound to the purpose and number, expire after 10 minutes,
 * allow 5 attempts and are single use. Requesting a new code invalidates older ones. Sends are
 * rate limited per number, per IP and per day, all counted in Postgres so serverless instances
 * share the limits.
 */
@Injectable()
export class WhatsAppOtpService {
  private readonly log = new Logger(WhatsAppOtpService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(OTP_WHATSAPP_CLIENT) private readonly client: WhatsAppClient | null,
    private readonly encryption: EncryptionService,
  ) {}

  get enabled(): boolean {
    return Boolean(this.client && this.config.whatsapp.otp);
  }

  /** Parses a number and checks that codes may be sent to its country. */
  parsePhone(input: string): string {
    const phone = normalizePhone(input);
    if (!phone) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Enter a valid WhatsApp number.', [
        { path: 'phone', message: 'Use the international format, e.g. +971 50 123 4567' },
      ]);
    }
    const allowed = this.config.whatsapp.otp?.countryCodes ?? ['971'];
    if (!allowed.some((cc) => phone.startsWith(cc))) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Only UAE WhatsApp numbers are supported.', [
        { path: 'phone', message: 'Use a UAE number starting with +971' },
      ]);
    }
    return phone;
  }

  /**
   * Issues a code. With `deliver: false` the request is recorded (so it counts towards the limits
   * exactly like a real one) but nothing is sent: used for sign-in to unknown numbers, so the
   * response does not reveal which numbers have accounts.
   */
  async send(
    purpose: OtpPurpose,
    phone: string,
    opts: { userId?: string; ip?: string; deliver?: boolean } = {},
  ): Promise<void> {
    const otp = this.config.whatsapp.otp;
    if (!this.client || !otp) throw otpUnavailable();
    const now = Date.now();
    const ip = opts.ip?.slice(0, 64);

    const [phoneShort, phoneDay, ipHour, platformDay] = await Promise.all([
      this.prisma.phoneOtp.count({
        where: { phone, createdAt: { gt: new Date(now - PHONE_SHORT_WINDOW_MS) } },
      }),
      this.prisma.phoneOtp.count({ where: { phone, createdAt: { gt: new Date(now - DAY_MS) } } }),
      ip
        ? this.prisma.phoneOtp.count({
            where: { ip, createdAt: { gt: new Date(now - 60 * 60 * 1000) } },
          })
        : Promise.resolve(0),
      this.prisma.phoneOtp.count({
        where: { sent: true, createdAt: { gt: new Date(now - DAY_MS) } },
      }),
    ]);
    if (phoneShort >= PHONE_SHORT_LIMIT || phoneDay >= PHONE_DAY_LIMIT || ipHour >= IP_HOUR_LIMIT) {
      throw rateLimited();
    }
    if (platformDay >= otp.dailyLimit) {
      this.log.error(`WhatsApp OTP daily limit (${otp.dailyLimit}) reached`);
      throw otpUnavailable();
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const [, row] = await this.prisma.$transaction([
      // Only the latest code for a number and purpose stays usable.
      this.prisma.phoneOtp.updateMany({
        where: { phone, purpose, consumedAt: null },
        data: { consumedAt: new Date(now) },
      }),
      this.prisma.phoneOtp.create({
        data: {
          purpose,
          phone,
          userId: opts.userId ?? null,
          codeHash: this.hash(purpose, phone, code),
          expiresAt: new Date(now + OTP_TTL_MS),
          ip: ip ?? null,
        },
      }),
    ]);
    if (opts.deliver === false) return;

    const result = await this.client.send(
      { phoneNumberId: otp.phoneNumberId, accessToken: this.config.whatsapp.systemUserToken ?? '' },
      { type: 'otp', to: phone, templateName: otp.template, languageCode: otp.language, code },
    );
    if (!result.ok) {
      this.log.warn(
        `WhatsApp OTP send failed: ${result.code} ${result.providerCode ?? ''} ${result.providerMessage ?? ''}`,
      );
      await this.prisma.phoneOtp.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      if (result.code === 'RECIPIENT_INVALID') {
        throw new AppError(
          400,
          'AUTH_OTP_RECIPIENT_INVALID',
          'We could not send a WhatsApp message to this number. Check that it uses WhatsApp.',
        );
      }
      throw new AppError(
        502,
        'AUTH_OTP_SEND_FAILED',
        'We could not send the WhatsApp code. Please try again, or use your email instead.',
      );
    }
    await this.prisma.phoneOtp.update({ where: { id: row.id }, data: { sent: true } });
  }

  /**
   * Checks a code and consumes it. With `userId`, the code must have been issued to that user.
   * Every attempt counts, so a code cannot be guessed (5 tries out of a million).
   */
  async verify(purpose: OtpPurpose, phone: string, code: string, userId?: string): Promise<void> {
    if (!/^\d{6}$/.test(code)) throw invalidCode();
    const row = await this.prisma.phoneOtp.findFirst({
      where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || (userId !== undefined && row.userId !== userId)) throw invalidCode();
    const counted = await this.prisma.phoneOtp.updateMany({
      where: { id: row.id, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count !== 1) throw invalidCode();
    const expected = Buffer.from(row.codeHash);
    const actual = Buffer.from(this.hash(purpose, phone, code));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw invalidCode();
    }
    const consumed = await this.prisma.phoneOtp.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw invalidCode();
  }

  private hash(purpose: OtpPurpose, phone: string, code: string): string {
    return this.encryption.hmac(`whatsapp_otp:${purpose}:${phone}:${code}`);
  }
}
