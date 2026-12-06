'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';

const RESEND_SECONDS = 30;

/**
 * A WhatsApp number with a "Send code" button, then a box for the 6-digit code.
 * `send` asks the API to send the code and returns the masked number it went to.
 */
export function WhatsAppCodeFields({
  send,
  onChange,
  phoneLabel = 'WhatsApp number',
  phoneError,
  codeError,
  defaultPhone = '',
}: {
  send: (phone: string) => Promise<string | undefined>;
  onChange: (value: { phone: string; code: string; sent: boolean }) => void;
  phoneLabel?: string;
  phoneError?: string | undefined;
  codeError?: string | undefined;
  defaultPhone?: string;
}) {
  const [phone, setPhone] = useState(defaultPhone);
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    onChange({ phone, code, sent: sentTo !== null });
    // Runs on value changes only; onChange is a state setter or stable callback.
  }, [phone, code, sentTo]);

  async function onSend() {
    setBusy(true);
    setError(null);
    try {
      const to = await send(phone);
      setSentTo(to ?? phone);
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the code. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field
        id="whatsappPhone"
        label={phoneLabel}
        error={error ?? phoneError}
        hint="UAE mobile, e.g. +971 50 123 4567"
      >
        <div className="flex gap-2">
          <Input
            id="whatsappPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+971 50 123 4567"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setSentTo(null);
              setCode('');
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            disabled={busy || wait > 0 || phone.trim().length < 6}
            onClick={() => void onSend()}
          >
            {busy ? 'Sending…' : wait > 0 ? `Resend in ${wait}s` : sentTo ? 'Resend' : 'Send code'}
          </Button>
        </div>
      </Field>
      {sentTo ? (
        <Field
          id="whatsappCode"
          label="Code from WhatsApp"
          error={codeError}
          hint={`We sent a 6-digit code to ${sentTo} on WhatsApp.`}
        >
          <Input
            id="whatsappCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </Field>
      ) : null}
    </div>
  );
}
