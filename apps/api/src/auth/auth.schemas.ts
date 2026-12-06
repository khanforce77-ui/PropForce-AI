import { EMIRATES } from '@propforce/contracts';
import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
// Length-based policy (NIST SP 800-63B): no composition rules, no forced rotation.
const password = z.string().min(12, 'Use at least 12 characters').max(128);
const token = z.string().min(20).max(200);

const phone = z.string().trim().min(6).max(25);
const otpCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code');

export const registerSchema = z
  .strictObject({
    fullName: z.string().trim().min(2).max(120),
    email,
    password,
    agency: z.strictObject({
      name: z.string().trim().min(2).max(160),
      emirate: z.enum(EMIRATES),
    }),
    acceptTerms: z.literal(true, { message: 'Terms must be accepted' }),
    /** `developer` = property developer (payment plans and payment reminders). Dubai only. */
    accountType: z.enum(['agency', 'developer']).default('agency'),
    /** Optional WhatsApp number, verified with a code from POST /auth/phone/send. */
    phone: phone.optional(),
    phoneCode: otpCode.optional(),
  })
  .refine((v) => Boolean(v.phone) === Boolean(v.phoneCode), {
    message: 'Provide both phone and phoneCode, or neither',
    path: ['phoneCode'],
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });
export const emailOnlySchema = z.strictObject({ email });
export const tokenSchema = z.strictObject({ token });
export const resetPasswordSchema = z.strictObject({ token, newPassword: password });

const totpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
const recoveryCode = z.string().trim().min(10).max(20);

/** Exactly one of `code` (authenticator app), `whatsappCode` or `recoveryCode`. */
const secondFactor = {
  code: totpCode.optional(),
  recoveryCode: recoveryCode.optional(),
  whatsappCode: otpCode.optional(),
};
const exactlyOneFactor = (v: {
  code?: string | undefined;
  recoveryCode?: string | undefined;
  whatsappCode?: string | undefined;
}) => [v.code, v.recoveryCode, v.whatsappCode].filter(Boolean).length === 1;

export const mfaLoginSchema = z
  .strictObject({ mfaToken: z.string().min(20).max(2000), ...secondFactor })
  .refine(exactlyOneFactor, { message: 'Provide one of code, whatsappCode or recoveryCode' });
export const totpConfirmSchema = z.strictObject({ code: totpCode });
export const mfaDisableSchema = z
  .strictObject({ password: z.string().min(1).max(128), ...secondFactor })
  .refine(exactlyOneFactor, { message: 'Provide one of code, whatsappCode or recoveryCode' });

export const phoneSchema = z.strictObject({ phone });
export const phoneCodeSchema = z.strictObject({ phone, code: otpCode });
export const mePhoneVerifySchema = z.strictObject({
  phone,
  code: otpCode,
  /** Also use WhatsApp codes as the second sign-in step. */
  enableMfa: z.boolean().default(false),
});
export const mfaTokenSchema = z.strictObject({ mfaToken: z.string().min(20).max(2000) });
export const passwordOnlySchema = z.strictObject({ password: z.string().min(1).max(128) });
