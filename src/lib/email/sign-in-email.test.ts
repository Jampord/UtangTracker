import { describe, expect, it } from 'vitest';
import { buildSignInEmail } from './sign-in-email';

describe('buildSignInEmail', () => {
  const msg = buildSignInEmail({ email: 'ben@example.com', otp: '482913', appUrl: 'https://mua.test' });

  it('addresses the user and puts the code in the subject', () => {
    expect(msg.to).toBe('ben@example.com');
    expect(msg.subject).toBe('Your May Utang Ako? sign-in code: 482913');
  });

  it('includes code, link and expiry in the text body', () => {
    expect(msg.text).toContain('482913');
    expect(msg.text).toContain('https://mua.test/verify#email=ben%40example.com&otp=482913');
    expect(msg.text).toContain('Expires in 10 minutes');
  });

  it('escapes the link in HTML', () => {
    expect(msg.html).toContain('href="https://mua.test/verify#email=ben%40example.com&amp;otp=482913"');
    expect(msg.html).toContain('482913');
  });

  it('escapes a hostile email in the HTML', () => {
    const hostile = buildSignInEmail({ email: '"<b>"@x.y', otp: '123456', appUrl: 'https://mua.test' });
    expect(hostile.html).not.toContain('<b>');
    expect(hostile.html).not.toContain('"<');
  });
});
