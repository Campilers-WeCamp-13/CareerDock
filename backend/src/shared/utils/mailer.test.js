import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const require = createRequire(import.meta.url);
const env = require('../config/env');
const mailer = require('./mailer');

describe('mailer', () => {
  const originalProvider = env.emailProvider;
  const originalApiKey = env.emailApiKey;
  const originalFromName = env.emailFromName;
  const originalFrom = env.emailFrom;
  const originalLogoUrl = env.emailLogoUrl;

  beforeEach(() => {
    vi.clearAllMocks();
    env.emailProvider = 'brevo';
    env.emailApiKey = 'test-brevo-api-key';
    env.emailFromName = 'CareerDock';
    env.emailFrom = 'no-reply@careerdock.example';
    env.emailLogoUrl = '';
  });

  afterEach(() => {
    env.emailProvider = originalProvider;
    env.emailApiKey = originalApiKey;
    env.emailFromName = originalFromName;
    env.emailFrom = originalFrom;
    env.emailLogoUrl = originalLogoUrl;
    vi.unstubAllGlobals();
  });

  it('sends OTP email via Brevo HTTP API with escaped HTML content', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
    });
    vi.stubGlobal('fetch', fetchMock);

    await mailer.sendVerificationOtpEmail({
      to: 'anh@example.com',
      fullName: 'Nguyen <Anh>',
      otp: '123456',
      expiresInMinutes: 15,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({
      'Content-Type': 'application/json',
      'api-key': 'test-brevo-api-key',
    });

    const body = JSON.parse(options.body);
    expect(body.sender).toEqual({
      name: 'CareerDock',
      email: 'no-reply@careerdock.example',
    });
    expect(body.to).toEqual([{ email: 'anh@example.com' }]);
    expect(body.subject).toBe('Verify your CareerDock account');
    expect(body.textContent).toContain('123456');
    expect(body.textContent).toContain('15 minutes');
    expect(body.textContent).toContain('CareerDock Team');
    expect(body.htmlContent).toContain('Your career journey starts here.');
    expect(body.htmlContent).toContain('123456');
    expect(body.htmlContent).toContain('15 minutes');
    expect(body.htmlContent).toContain('Nguyen &lt;Anh&gt;');
    expect(body.htmlContent).not.toContain('Nguyen <Anh>');
    expect(body.htmlContent).not.toContain('{{');
    expect(body.htmlContent).not.toContain('<img');
  });

  it('includes an escaped logo image when emailLogoUrl is configured with HTTPS', async () => {
    env.emailLogoUrl = 'https://careerdock.example/logo-mark.png?a=1&b=2';
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
    });
    vi.stubGlobal('fetch', fetchMock);

    await mailer.sendVerificationOtpEmail({
      to: 'anh@example.com',
      fullName: 'Nguyen Anh',
      otp: '123456',
      expiresInMinutes: 15,
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.htmlContent).toContain(
      '<img src="https://careerdock.example/logo-mark.png?a=1&amp;b=2" alt="CareerDock" width="47" height="28" style="display:block;border:0;" />'
    );
  });

  it('omits the logo image when emailLogoUrl uses a non-HTTP scheme', async () => {
    env.emailLogoUrl = 'javascript:alert(1)';
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
    });
    vi.stubGlobal('fetch', fetchMock);

    await mailer.sendVerificationOtpEmail({
      to: 'anh@example.com',
      fullName: 'Nguyen Anh',
      otp: '123456',
      expiresInMinutes: 15,
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.htmlContent).not.toContain('<img');
  });

  it('throws 502 EMAIL_SEND_FAILED when provider is unsupported', async () => {
    env.emailProvider = 'unknown';

    await expect(
      mailer.sendVerificationOtpEmail({
        to: 'anh@example.com',
        fullName: 'Nguyen Anh',
        otp: '123456',
        expiresInMinutes: 10,
      })
    ).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('throws 502 EMAIL_SEND_FAILED when API key or sender email is missing', async () => {
    env.emailApiKey = '';

    await expect(
      mailer.sendVerificationOtpEmail({
        to: 'anh@example.com',
        fullName: 'Nguyen Anh',
        otp: '123456',
        expiresInMinutes: 10,
      })
    ).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('throws 502 EMAIL_SEND_FAILED when Brevo returns non-2xx status', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: vi.fn().mockResolvedValueOnce('Unauthorized'),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      mailer.sendVerificationOtpEmail({
        to: 'anh@example.com',
        fullName: 'Nguyen Anh',
        otp: '123456',
        expiresInMinutes: 10,
      })
    ).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('throws 502 EMAIL_SEND_FAILED when fetch rejects with a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Network down')));

    await expect(
      mailer.sendVerificationOtpEmail({
        to: 'anh@example.com',
        fullName: 'Nguyen Anh',
        otp: '123456',
        expiresInMinutes: 10,
      })
    ).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('sends password reset OTP email via Brevo HTTP API with escaped HTML content', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
    });
    vi.stubGlobal('fetch', fetchMock);

    await mailer.sendPasswordResetOtpEmail({
      to: 'anh@example.com',
      fullName: 'Nguyen <Anh>',
      otp: '654321',
      expiresInMinutes: 15,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.subject).toBe('Reset your CareerDock password');
    expect(body.textContent).toContain('654321');
    expect(body.textContent).toContain('password reset');
    expect(body.textContent).toContain('15 minutes');
    expect(body.htmlContent).toContain('Reset your password.');
    expect(body.htmlContent).toContain('654321');
    expect(body.htmlContent).toContain('15 minutes');
    expect(body.htmlContent).toContain('Nguyen &lt;Anh&gt;');
    expect(body.htmlContent).not.toContain('{{');
  });
});
