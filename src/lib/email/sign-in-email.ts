import type { EmailMessage } from './types';

const APP_NAME = 'May Utang Ako?';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSignInEmail(input: { email: string; otp: string; appUrl: string }): EmailMessage {
  const { email, otp, appUrl } = input;
  const link = `${appUrl}/verify#email=${encodeURIComponent(email)}&otp=${encodeURIComponent(otp)}`;
  const subject = `Your ${APP_NAME} sign-in code: ${otp}`;

  const text = [
    APP_NAME,
    '',
    'Your sign-in code is:',
    otp,
    '',
    `Or sign in directly: ${link}`,
    '',
    "Expires in 10 minutes. If you didn't ask for this, ignore this email.",
  ].join('\n');

  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">
<h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(APP_NAME)}</h1>
<p style="margin:0 0 8px">Your sign-in code is</p>
<p style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;letter-spacing:6px;font-weight:700;margin:0 0 24px">${escapeHtml(otp)}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px">Sign in</a></p>
<p style="color:#555;font-size:13px;margin:0">Expires in 10 minutes. If you didn't ask for this, ignore this email.</p>
</div>`;

  return { to: email, subject, text, html };
}
