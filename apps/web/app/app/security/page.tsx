'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { Suspense, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/auth-shell';
import { WhatsAppCodeFields } from '@/components/auth/whatsapp-code-fields';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { landingPath, useAuth } from '@/lib/auth';
import { formatPhone, useWhatsAppOtpEnabled } from '@/lib/whatsapp-otp';

function Security() {
  const required = useSearchParams().get('required') === '1';
  const router = useRouter();
  const { me, request, refreshMe } = useAuth();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const whatsappEnabled = useWhatsAppOtpEnabled();

  async function start() {
    setError(null);
    try {
      const res = await request<{ secret: string; otpauthUri: string }>('/me/mfa/totp/setup', {
        method: 'POST',
      });
      setSetup({
        secret: res.secret,
        qr: await QRCode.toDataURL(res.otpauthUri, { margin: 1, width: 200 }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start setup.');
    }
  }

  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    try {
      const res = await request<{ recoveryCodes: string[] }>('/me/mfa/totp/confirm', {
        body: { code: String(new FormData(e.currentTarget).get('code') ?? '').trim() },
      });
      setCodes(res.recoveryCodes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not verify the code.');
    }
  }

  async function continueOn() {
    const fresh = await refreshMe();
    if (fresh) router.replace(landingPath(fresh));
  }

  if (codes) {
    return (
      <AuthShell
        title="Save your recovery codes"
        subtitle="Each code works once if you lose your phone. They will not be shown again."
      >
        <ul
          className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-4 font-mono text-sm"
          data-testid="recovery-codes"
        >
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Button className="mt-6 w-full" onClick={() => void continueOn()}>
          I saved them, continue
        </Button>
      </AuthShell>
    );
  }

  const methods = me?.user.mfaMethods ?? (me?.user.mfaEnabled ? ['totp'] : []);
  const whatsappSection =
    whatsappEnabled || me?.user.phone ? (
      <WhatsAppSection
        onRecoveryCodes={setCodes}
        requireForMfa={required && !me?.user.mfaEnabled}
      />
    ) : null;

  if (me?.user.mfaEnabled) {
    return (
      <AuthShell title="Two-factor authentication">
        <Alert tone="success">Two-factor authentication is on for your account.</Alert>
        <ul className="mt-4 flex flex-col gap-1 text-sm">
          <li>Authenticator app: {methods.includes('totp') ? 'On' : 'Off'}</li>
          <li>WhatsApp codes: {methods.includes('whatsapp') ? 'On' : 'Off'}</li>
        </ul>
        {required ? (
          <Button className="mt-4 w-full" onClick={() => void continueOn()}>
            Continue
          </Button>
        ) : null}
        {!methods.includes('totp') ? (
          <div className="mt-6 border-t border-border pt-4">
            <p className="mb-3 text-sm text-muted-foreground">
              Add an authenticator app as well. It works without internet or WhatsApp, and the
              platform admin area needs it.
            </p>
            {error ? <Alert className="mb-4">{error}</Alert> : null}
            {!setup ? (
              <Button variant="outline" className="w-full" onClick={() => void start()}>
                Set up authenticator app
              </Button>
            ) : (
              <TotpForm setup={setup} onSubmit={confirm} />
            )}
          </div>
        ) : null}
        {whatsappSection}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Turn on two-factor authentication"
      subtitle={
        required
          ? 'Agency owners and admins must use an authenticator app (or WhatsApp codes) to sign in.'
          : undefined
      }
    >
      {error ? <Alert className="mb-4">{error}</Alert> : null}
      {!setup ? (
        <Button className="w-full" onClick={() => void start()}>
          Set up authenticator app
        </Button>
      ) : (
        <TotpForm setup={setup} onSubmit={confirm} />
      )}
      {whatsappSection}
    </AuthShell>
  );
}

function TotpForm({
  setup,
  onSubmit,
}: {
  setup: { secret: string; qr: string };
  onSubmit: (e: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  const confirm = onSubmit;
  return (
    <form onSubmit={confirm} className="flex flex-col gap-4">
      <p className="text-sm">
        Scan this QR code with Google Authenticator, Microsoft Authenticator or 1Password.
      </p>
      <img
        src={setup.qr}
        alt="QR code for your authenticator app"
        width={200}
        height={200}
        className="self-center rounded-lg bg-white p-2"
      />
      <p className="text-xs text-muted-foreground">
        Or enter this key manually:{' '}
        <code data-testid="totp-secret" className="break-all">
          {setup.secret}
        </code>
      </p>
      <Field id="code" label="6-digit code from the app">
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
      </Field>
      <Button type="submit">Turn on</Button>
    </form>
  );
}

/** Add, verify or remove the WhatsApp number, and turn WhatsApp codes for sign-in on or off. */
function WhatsAppSection({
  onRecoveryCodes,
  requireForMfa,
}: {
  onRecoveryCodes: (codes: string[]) => void;
  requireForMfa: boolean;
}) {
  const { me, request, refreshMe } = useAuth();
  const [otp, setOtp] = useState({ phone: '', code: '', sent: false });
  const [useForMfa, setUseForMfa] = useState(true);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const phone = me?.user.phone ?? null;
  const mfaOn = me?.user.mfaMethods?.includes('whatsapp') ?? false;

  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await refreshMe();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run(async () => {
      const enableMfa = requireForMfa || useForMfa;
      const res = await request<{ recoveryCodes: string[] | null }>('/me/phone/verify', {
        body: { phone: otp.phone, code: otp.code, enableMfa },
      });
      setNotice('Your WhatsApp number is verified. You can now sign in with a WhatsApp code.');
      if (res.recoveryCodes) onRecoveryCodes(res.recoveryCodes);
    }, 'Could not verify the code.');
  }

  function withPassword(path: string, done: string) {
    void run(async () => {
      const res = await request<{ recoveryCodes?: string[] | null } | undefined>(path, {
        body: { password },
      });
      setPassword('');
      setNotice(done);
      if (res?.recoveryCodes) onRecoveryCodes(res.recoveryCodes);
    }, 'Something went wrong. Please try again.');
  }

  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby="whatsapp-heading">
      <h2 id="whatsapp-heading" className="mb-1 font-semibold">
        WhatsApp
      </h2>
      {error ? <Alert className="my-3">{error}</Alert> : null}
      {notice ? (
        <Alert tone="success" className="my-3">
          {notice}
        </Alert>
      ) : null}
      {phone ? (
        <div className="flex flex-col gap-3 text-sm">
          <p>
            Number: <strong>{formatPhone(phone)}</strong> (verified). You can sign in with a
            WhatsApp code.
          </p>
          <p>Two-step sign-in with WhatsApp codes: {mfaOn ? 'On' : 'Off'}</p>
          <Field id="waPassword" label="Your password (to change these settings)">
            <Input
              id="waPassword"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            {mfaOn ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !password}
                onClick={() =>
                  withPassword('/me/mfa/whatsapp/disable', 'WhatsApp two-step sign-in is off.')
                }
              >
                Turn off WhatsApp two-step
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !password}
                onClick={() =>
                  withPassword('/me/mfa/whatsapp/enable', 'WhatsApp two-step sign-in is on.')
                }
              >
                Use WhatsApp for two-step sign-in
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || !password}
              onClick={() => withPassword('/me/phone/remove', 'Your WhatsApp number was removed.')}
            >
              Remove number
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3" noValidate>
          <p className="text-sm text-muted-foreground">
            Add your WhatsApp number to sign in with a code, and optionally use it for two-step
            sign-in.
          </p>
          <WhatsAppCodeFields
            send={async (p) =>
              (await request<{ sentTo: string }>('/me/phone/send', { body: { phone: p } })).sentTo
            }
            onChange={setOtp}
          />
          {!requireForMfa ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={useForMfa}
                onChange={(e) => setUseForMfa(e.target.checked)}
              />
              <span>Also use WhatsApp codes for two-step sign-in</span>
            </label>
          ) : null}
          <Button type="submit" disabled={busy || !otp.sent || otp.code.length !== 6}>
            {requireForMfa ? 'Verify and turn on' : 'Verify number'}
          </Button>
        </form>
      )}
    </section>
  );
}

export default function SecurityPage() {
  return (
    <Suspense>
      <Security />
    </Suspense>
  );
}
