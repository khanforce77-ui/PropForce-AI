'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from './api';

/** Whether the API can send WhatsApp codes right now (false while loading or on error). */
export function useWhatsAppOtpEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    apiRequest<{ enabled: boolean }>('/auth/whatsapp')
      .then((r) => live && setEnabled(r.enabled))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return enabled;
}

/** "+971 50 123 4567" for a stored 971501234567. */
export function formatPhone(phone: string): string {
  const m = /^971(\d{2})(\d{3})(\d{4})$/.exec(phone);
  return m ? `+971 ${m[1]} ${m[2]} ${m[3]}` : `+${phone}`;
}
