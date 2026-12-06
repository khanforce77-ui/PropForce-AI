'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/auth-shell';
import { WhatsAppCodeFields } from '@/components/auth/whatsapp-code-fields';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import {
  ApiError,
  apiRequest,
  type LoginResponse,
  type MfaChallenge,
  type TokenResponse,
} from '@/lib/api';
import { landingPath, useAuth } from '@/lib/auth';
import { useWhatsAppOtpEnabled } from '@/lib/whatsapp-otp';

type SecondStep = 'totp' | 'whatsapp' | 'recovery';

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const whatsappEnabled = useWhatsAppOtpEnabled();
  const [mode, setMode] = useState<'email' | 'whatsapp'>('email');
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [step, setStep] = useState<SecondStep>('totp');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState({ phone: '', code: '', sent: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function finish(token: TokenResponse) {
    const me = await setSession(token);
    router.replace(landingPath(me));
  }

  async function handle(res: LoginResponse) {
    if ('mfaRequired' in res) {
      setChallenge(res);
      setStep(res.mfaMethods.includes('totp') ? 'totp' : 'whatsapp');
      setCodeSentTo(null);
    } else await finish(res);
  }

  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH_MFA_CHALLENGE_INVALID') setChallenge(null);
      if (err instanceof ApiError && err.code === 'AUTH_PASSWORD_REQUIRED') setMode('email');
      setError(err instanceof ApiError ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  function onPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      await handle(
        await apiRequest<LoginResponse>('/auth/login', {
          body: { email: form.get('email'), password: form.get('password') },
        }),
      );
    }, 'Could not sign in. Please try again.');
  }

  function onWhatsApp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run(async () => {
      await handle(
        await apiRequest<LoginResponse>('/auth/whatsapp/login/verify', {
          body: { phone: otp.phone, code: otp.code },
        }),
      );
    }, 'Could not sign in. Please try again.');
  }

  function sendSecondStepCode() {
    if (!challenge) return;
    void run(async () => {
      const res = await apiRequest<{ sentTo: string }>('/auth/mfa/whatsapp/send', {
        body: { mfaToken: challenge.mfaToken },
      });
      setCodeSentTo(res.sentTo);
    }, 'Could not send the WhatsApp code.');
  }

  function onCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!challenge) return;
    const value = String(new FormData(e.currentTarget).get('code') ?? '').trim();
    const field = { totp: 'code', whatsapp: 'whatsappCode', recovery: 'recoveryCode' }[step];
    void run(async () => {
      await finish(
        await apiRequest<TokenResponse>('/auth/mfa/verify', {
          body: { mfaToken: challenge.mfaToken, [field]: value },
        }),
      );
    }, 'Could not verify the code.');
  }

  if (challenge) {
    const canWhatsApp = challenge.mfaMethods.includes('whatsapp');
    const canTotp = challenge.mfaMethods.includes('totp');
    const subtitle = {
      totp: 'Enter the 6-digit code from your authenticator app.',
      whatsapp: codeSentTo
        ? `Enter the 6-digit code we sent to ${codeSentTo} on WhatsApp.`
        : `We will send a code to your WhatsApp${challenge.phoneHint ? ` (${challenge.phoneHint})` : ''}.`,
      recovery: 'Enter one of your recovery codes.',
    }[step];
    return (
      <AuthShell title="Two-factor authentication" subtitle={subtitle}>
        {step === 'whatsapp' && !codeSentTo ? (
          <div className="flex flex-col gap-4">
            {error ? <Alert>{error}</Alert> : null}
            <Button type="button" disabled={busy} onClick={sendSecondStepCode}>
              {busy ? 'Sending…' : 'Send code to WhatsApp'}
            </Button>
          </div>
        ) : (
          <form onSubmit={onCode} className="flex flex-col gap-4" noValidate>
            {error ? <Alert>{error}</Alert> : null}
            <Field
              id="code"
              label={
                step === 'recovery'
                  ? 'Recovery code'
                  : step === 'whatsapp'
                    ? 'Code from WhatsApp'
                    : 'Authentication code'
              }
            >
              <Input
                key={step}
                id="code"
                name="code"
                autoFocus
                autoComplete="one-time-code"
                inputMode={step === 'recovery' ? 'text' : 'numeric'}
                required
              />
            </Field>
            <Button type="submit" disabled={busy}>
              Verify
            </Button>
            {step === 'whatsapp' ? (
              <button
                type="button"
                className="text-sm text-primary underline underline-offset-2"
                disabled={busy}
                onClick={sendSecondStepCode}
              >
                Send a new code
              </button>
            ) : null}
          </form>
        )}
        <div className="mt-4 flex flex-col items-center gap-2 text-sm">
          {canTotp && step !== 'totp' ? (
            <button
              type="button"
              className="text-primary underline underline-offset-2"
              onClick={() => setStep('totp')}
            >
              Use authenticator app instead
            </button>
          ) : null}
          {canWhatsApp && step !== 'whatsapp' ? (
            <button
              type="button"
              className="text-primary underline underline-offset-2"
              onClick={() => setStep('whatsapp')}
            >
              Get a code on WhatsApp instead
            </button>
          ) : null}
          {step !== 'recovery' ? (
            <button
              type="button"
              className="text-primary underline underline-offset-2"
              onClick={() => setStep('recovery')}
            >
              Use a recovery code
            </button>
          ) : null}
        </div>
      </AuthShell>
    );
  }

  const switcher = whatsappEnabled ? (
    <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm" role="tablist">
      {(['email', 'whatsapp'] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="tab"
          aria-selected={mode === m}
          className={`rounded-md px-3 py-1.5 font-medium ${mode === m ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
          onClick={() => {
            setMode(m);
            setError(null);
          }}
        >
          {m === 'email' ? 'Email & password' : 'WhatsApp code'}
        </button>
      ))}
    </div>
  ) : null;

  const footer = (
    <div className="flex justify-between text-sm">
      <Link href="/forgot-password" className="text-primary hover:underline">
        Forgot password?
      </Link>
      <Link href="/register" className="text-primary hover:underline">
        Create an agency
      </Link>
    </div>
  );

  if (mode === 'whatsapp') {
    return (
      <AuthShell title="Sign in" subtitle="Get a sign-in code on WhatsApp.">
        {switcher}
        <form onSubmit={onWhatsApp} className="flex flex-col gap-4" noValidate>
          {error ? <Alert>{error}</Alert> : null}
          <WhatsAppCodeFields
            send={async (phone) => {
              await apiRequest('/auth/whatsapp/login/send', { body: { phone } });
              return undefined;
            }}
            onChange={setOtp}
          />
          <Button type="submit" disabled={busy || !otp.sent || otp.code.length !== 6}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Works once you have added your WhatsApp number to your account (at sign-up or in
            Security).
          </p>
          {footer}
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Sign in" subtitle="Welcome back to PropForce AI.">
      {switcher}
      <form onSubmit={onPassword} className="flex flex-col gap-4">
        {error ? <Alert>{error}</Alert> : null}
        <Field id="email" label="Email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field id="password" label="Password">
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        {footer}
      </form>
    </AuthShell>
  );
}
