import type { INestApplication } from '@nestjs/common';
import { FakeWhatsAppClient } from '@propforce/whatsapp';
import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { normalizePhone, OTP_WHATSAPP_CLIENT } from '../src/auth/whatsapp-otp.service';
import {
  createTestApp,
  registration,
  resetDatabase,
  resetRateLimits,
  tokenFrom,
  type TestApp,
} from './helpers';

let t: TestApp;
let app: INestApplication;
let wa: FakeWhatsAppClient;
const http = () => request(app.getHttpServer());

const PHONE = '971501234567';

/** The last code sent to a number. */
function codeFor(phone = PHONE): string {
  const msg = [...wa.sent].reverse().find((s) => s.msg.to === phone)?.msg;
  if (!msg || msg.type !== 'otp') throw new Error(`No WhatsApp code sent to ${phone}`);
  return msg.code;
}

beforeAll(async () => {
  t = await createTestApp({
    AUTH_RATE_LIMIT_PER_MINUTE: '1000',
    WHATSAPP_OTP_PHONE_NUMBER_ID: '1560744100454198',
  });
  app = t.app;
  wa = app.get<FakeWhatsAppClient>(OTP_WHATSAPP_CLIENT);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetDatabase(t.owner);
  resetRateLimits(app);
  t.emails.length = 0;
  wa.sent.length = 0;
});

async function registerWithPhone(overrides: Record<string, unknown> = {}) {
  await http().post('/v1/auth/phone/send').send({ phone: '+971 50 123 4567' }).expect(202);
  const body = registration({ phone: '050 123 4567', phoneCode: codeFor(), ...overrides });
  await http().post('/v1/auth/register').send(body).expect(202);
  await http()
    .post('/v1/auth/verify-email')
    .send({ token: tokenFrom(t.emails.at(-1)) })
    .expect(204);
  return body;
}

async function loginWithWhatsApp() {
  await http().post('/v1/auth/whatsapp/login/send').send({ phone: PHONE }).expect(202);
  return http().post('/v1/auth/whatsapp/login/verify').send({ phone: PHONE, code: codeFor() });
}

describe('phone numbers', () => {
  it('normalises UAE numbers and rejects bad ones', () => {
    expect(normalizePhone('+971 50 123 4567')).toBe(PHONE);
    expect(normalizePhone('00971501234567')).toBe(PHONE);
    expect(normalizePhone('050-123-4567')).toBe(PHONE);
    expect(normalizePhone('+971 4 123 4567')).toBeNull(); // landline: no WhatsApp
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone('+44 7700 900123')).toBe('447700900123');
  });

  it('only sends to UAE numbers by default', async () => {
    const res = await http().post('/v1/auth/phone/send').send({ phone: '+44 7700 900123' });
    expect(res.status).toBe(400);
    expect(wa.sent).toHaveLength(0);
  });

  it('reports that WhatsApp codes are available', async () => {
    expect((await http().get('/v1/auth/whatsapp').expect(200)).body).toEqual({ enabled: true });
  });
});

describe('sign-up with a WhatsApp number', () => {
  it('sends the copy-code template from the PropForce number and saves the verified number', async () => {
    await registerWithPhone();
    expect(wa.sent[0]).toMatchObject({
      creds: { phoneNumberId: '1560744100454198' },
      msg: { type: 'otp', to: PHONE, templateName: 'propforce_otp', languageCode: 'en' },
    });
    const user = await t.owner.user.findFirstOrThrow();
    expect(user.phone).toBe(PHONE);
    expect(user.phoneVerifiedAt).not.toBeNull();
    // Only a hash is stored.
    const row = await t.owner.phoneOtp.findFirstOrThrow();
    expect(row.codeHash).not.toContain(codeFor());
    expect(row.consumedAt).not.toBeNull();
  });

  it('refuses a wrong code and creates nothing', async () => {
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    const wrong = codeFor() === '000000' ? '111111' : '000000';
    const res = await http()
      .post('/v1/auth/register')
      .send(registration({ phone: PHONE, phoneCode: wrong }));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_OTP_INVALID');
    expect(await t.owner.user.count()).toBe(0);
  });

  it('needs both phone and code, or neither', async () => {
    await http()
      .post('/v1/auth/register')
      .send(registration({ phone: PHONE }))
      .expect(400);
  });

  it('refuses a number already linked to another account', async () => {
    await registerWithPhone();
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    const res = await http()
      .post('/v1/auth/register')
      .send(registration({ email: 'other@example.test', phone: PHONE, phoneCode: codeFor() }));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('AUTH_PHONE_IN_USE');
  });
});

describe('codes', () => {
  it('locks a code after 5 wrong attempts', async () => {
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    const good = codeFor();
    const wrong = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await http()
        .post('/v1/auth/register')
        .send(registration({ phone: PHONE, phoneCode: wrong }))
        .expect(401);
    }
    await http()
      .post('/v1/auth/register')
      .send(registration({ phone: PHONE, phoneCode: good }))
      .expect(401);
  });

  it('a new code replaces the old one, and codes are single use', async () => {
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    const first = codeFor();
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    const second = codeFor();
    if (first !== second) {
      await http()
        .post('/v1/auth/register')
        .send(registration({ phone: PHONE, phoneCode: first }))
        .expect(401);
    }
    await http()
      .post('/v1/auth/register')
      .send(registration({ phone: PHONE, phoneCode: second }))
      .expect(202);
    await http()
      .post('/v1/auth/register')
      .send(registration({ email: 'x@example.test', phone: PHONE, phoneCode: second }))
      .expect(401);
  });

  it('expired codes do not work', async () => {
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    await t.owner.phoneOtp.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await http()
      .post('/v1/auth/register')
      .send(registration({ phone: PHONE, phoneCode: codeFor() }))
      .expect(401);
  });

  it('limits codes per number', async () => {
    for (let i = 0; i < 3; i++) {
      await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    }
    const res = await http().post('/v1/auth/phone/send').send({ phone: PHONE });
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('AUTH_OTP_RATE_LIMITED');
    expect(wa.sent).toHaveLength(3);
  });

  it('limits codes per IP across numbers', async () => {
    for (let i = 0; i < 10; i++) {
      resetRateLimits(app); // the per-minute route limit is tested elsewhere
      await http()
        .post('/v1/auth/phone/send')
        .send({ phone: `97150000000${i}` })
        .expect(202);
    }
    resetRateLimits(app);
    await http().post('/v1/auth/phone/send').send({ phone: '971509999999' }).expect(429);
  });

  it('reports send failures instead of pretending the code went out', async () => {
    const failing = await createTestApp({ WHATSAPP_OTP_PHONE_NUMBER_ID: '1560744100454198' });
    const client = failing.app.get<FakeWhatsAppClient>(OTP_WHATSAPP_CLIENT);
    Object.assign(client, {
      send: async () => ({ ok: false, retryable: false, code: 'TEMPLATE_ERROR' }),
    });
    const res = await request(failing.app.getHttpServer())
      .post('/v1/auth/phone/send')
      .send({ phone: '971507777777' });
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('AUTH_OTP_SEND_FAILED');
    await failing.close();
  });
});

describe('sign-in with a WhatsApp code', () => {
  it('signs in with a code sent to the verified number', async () => {
    await registerWithPhone();
    wa.sent.length = 0;
    const res = await loginWithWhatsApp();
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.headers['set-cookie']?.[0]).toMatch(/^pf_refresh=/);
  });

  it('gives the same answer for unknown numbers and sends nothing', async () => {
    const res = await http()
      .post('/v1/auth/whatsapp/login/send')
      .send({ phone: '971505555555' })
      .expect(202);
    expect(res.body.message).toMatch(/If this number is linked/);
    expect(wa.sent).toHaveLength(0);
    // Unknown numbers still count towards the per-number limit.
    await http().post('/v1/auth/whatsapp/login/send').send({ phone: '971505555555' }).expect(202);
    await http().post('/v1/auth/whatsapp/login/send').send({ phone: '971505555555' }).expect(202);
    await http().post('/v1/auth/whatsapp/login/send').send({ phone: '971505555555' }).expect(429);
  });

  it('a sign-up code cannot be used to sign in', async () => {
    await registerWithPhone();
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    await http()
      .post('/v1/auth/whatsapp/login/verify')
      .send({ phone: PHONE, code: codeFor() })
      .expect(401);
  });

  it('asks for the authenticator app when the user has one', async () => {
    const body = await registerWithPhone();
    const login = await http()
      .post('/v1/auth/login')
      .send({ email: body.email, password: body.password })
      .expect(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken as string}` };
    const setup = await http().post('/v1/me/mfa/totp/setup').set(auth).expect(200);
    const totp = new TOTP({ secret: Secret.fromBase32(setup.body.secret as string) });
    await http()
      .post('/v1/me/mfa/totp/confirm')
      .set(auth)
      .send({ code: totp.generate() })
      .expect(200);

    // Let the same time step be used again (replay protection is tested in mfa.e2e).
    await t.owner.mfaFactor.updateMany({ data: { lastUsedStep: null } });
    const res = await loginWithWhatsApp();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      mfaRequired: true,
      mfaToken: expect.any(String),
      mfaMethods: ['totp'],
    });
    // The WhatsApp step is used up: it cannot be the second factor as well.
    await http()
      .post('/v1/auth/mfa/whatsapp/send')
      .send({ mfaToken: res.body.mfaToken })
      .expect(400);
    await http()
      .post('/v1/auth/mfa/verify')
      .send({ mfaToken: res.body.mfaToken, code: totp.generate() })
      .expect(200);
  });
});

describe('WhatsApp two-factor', () => {
  async function signedIn() {
    const body = registration();
    await http().post('/v1/auth/register').send(body).expect(202);
    await http()
      .post('/v1/auth/verify-email')
      .send({ token: tokenFrom(t.emails.at(-1)) })
      .expect(204);
    const login = await http()
      .post('/v1/auth/login')
      .send({ email: body.email, password: body.password })
      .expect(200);
    return { ...body, auth: { Authorization: `Bearer ${login.body.accessToken as string}` } };
  }

  async function enableWhatsApp(auth: Record<string, string>) {
    const sent = await http()
      .post('/v1/me/phone/send')
      .set(auth)
      .send({ phone: PHONE })
      .expect(202);
    expect(sent.body.sentTo).toBe('+971 ••• ••567');
    const res = await http()
      .post('/v1/me/phone/verify')
      .set(auth)
      .send({ phone: PHONE, code: codeFor(), enableMfa: true })
      .expect(200);
    expect(res.body.recoveryCodes).toHaveLength(10);
    return res.body.recoveryCodes as string[];
  }

  it('adds a number from Security, then password + WhatsApp code signs in', async () => {
    const u = await signedIn();
    await enableWhatsApp(u.auth);
    const me = await http().get('/v1/me').set(u.auth).expect(200);
    expect(me.body.user).toMatchObject({
      phone: PHONE,
      mfaEnabled: true,
      mfaMethods: ['whatsapp'],
    });

    const step1 = await http()
      .post('/v1/auth/login')
      .send({ email: u.email, password: u.password })
      .expect(200);
    expect(step1.body).toEqual({
      mfaRequired: true,
      mfaToken: expect.any(String),
      mfaMethods: ['whatsapp'],
      phoneHint: '+971 ••• ••567',
    });
    wa.sent.length = 0;
    await http()
      .post('/v1/auth/mfa/whatsapp/send')
      .send({ mfaToken: step1.body.mfaToken })
      .expect(202);
    await http()
      .post('/v1/auth/mfa/verify')
      .send({ mfaToken: step1.body.mfaToken, code: '123456' })
      .expect(401); // no authenticator app
    await http()
      .post('/v1/auth/mfa/verify')
      .send({ mfaToken: step1.body.mfaToken, whatsappCode: codeFor() })
      .expect(200);
  });

  it('a WhatsApp code alone cannot sign in when WhatsApp is also the second factor', async () => {
    const u = await signedIn();
    await enableWhatsApp(u.auth);
    const res = await loginWithWhatsApp();
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('AUTH_PASSWORD_REQUIRED');
  });

  it('counts for agency owners but not for the platform admin area', async () => {
    const u = await signedIn();
    await enableWhatsApp(u.auth);
    const me = await http().get('/v1/me').set(u.auth).expect(200);
    const agencyId = me.body.memberships[0].agency.id as string;
    await http()
      .get('/v1/members')
      .set({ ...u.auth, 'X-Tenant-Id': agencyId })
      .expect(200);

    await t.owner.user.updateMany({ data: { isPlatformAdmin: true } });
    const res = await http().get('/v1/platform/summary').set(u.auth);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('MFA_REQUIRED');
  });

  it('turning WhatsApp two-factor off needs the password and removes recovery codes', async () => {
    const u = await signedIn();
    await enableWhatsApp(u.auth);
    await http()
      .post('/v1/me/mfa/whatsapp/disable')
      .set(u.auth)
      .send({ password: 'wrong password here' })
      .expect(401);
    await http()
      .post('/v1/me/mfa/whatsapp/disable')
      .set(u.auth)
      .send({ password: u.password })
      .expect(204);
    const mfa = await http().get('/v1/me/mfa').set(u.auth).expect(200);
    expect(mfa.body).toEqual({ enabled: false, methods: [], recoveryCodesRemaining: 0 });
    // The number stays, so WhatsApp sign-in works again.
    expect((await loginWithWhatsApp()).status).toBe(200);
  });

  it('a code sent to one user cannot verify the number for another', async () => {
    const u = await signedIn();
    await http().post('/v1/auth/phone/send').send({ phone: PHONE }).expect(202);
    await http()
      .post('/v1/me/phone/verify')
      .set(u.auth)
      .send({ phone: PHONE, code: codeFor() })
      .expect(401);
  });
});
