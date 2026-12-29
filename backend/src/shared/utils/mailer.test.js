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

  describe('sendInterviewReminderEmail', () => {
    const reminder = {
      to: 'anh@example.com',
      fullName: 'Nguyen Anh',
      companyName: 'Nova <Tech>',
      jobTitle: 'Backend Intern',
      round: 'Technical Interview',
      interviewType: 'ONLINE',
      startsAt: new Date('2026-12-28T13:30:00+07:00'),
      durationMinutes: 60,
      reminderMinutes: 15,
    };

    async function sendAndReadBody(overrides) {
      const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, status: 201 });
      vi.stubGlobal('fetch', fetchMock);
      await mailer.sendInterviewReminderEmail({ ...reminder, ...overrides });
      return JSON.parse(fetchMock.mock.calls[0][1].body);
    }

    it('uses the subject and copy from the PRD', async () => {
      const body = await sendAndReadBody();

      expect(body.to).toEqual([{ email: 'anh@example.com' }]);
      expect(body.subject).toBe('Interview Reminder: Technical Interview at Nova <Tech>');
      expect(body.textContent).toBe([
        'Your upcoming interview is starting soon.',
        'Review your details, prepare your notes, and join on time.',
        '',
        'Hello Nguyen Anh,',
        '',
        'This is a reminder for your upcoming scheduled interview:',
        '',
        'Role: Backend Intern — Nova <Tech>',
        'Round: Technical Interview',
        'Date & Time: 28 Dec 2026 · 13:30 (GMT+7)',
        'Format: Online (60 minutes)',
        'Reminder: 15 minutes before',
        '',
        'Email reminders are enabled in your Settings. You can turn them off anytime in Notification preferences.',
        '',
        'Good luck with your interview!',
        '',
        'CareerDock Team',
      ].join('\n'));
    });

    it('escapes user values and fills every placeholder in the HTML', async () => {
      const { htmlContent } = await sendAndReadBody();

      expect(htmlContent).toContain('<strong>Role:</strong> Backend Intern — Nova &lt;Tech&gt;');
      expect(htmlContent).toContain('<strong>Reminder:</strong> 15 minutes before');
      expect(htmlContent).toContain('Your upcoming interview is starting soon.');
      expect(htmlContent).toContain('Good luck with your interview!');
      expect(htmlContent).not.toContain('Nova <Tech>');
      expect(htmlContent).not.toContain('{{');
    });

    it.each([
      [5, '5 minutes before'],
      [60, '1 hour before'],
      [1440, '1 day before'],
      [2880, '2 days before'],
    ])('labels a %s-minute reminder as "%s"', async (reminderMinutes, label) => {
      const body = await sendAndReadBody({ reminderMinutes });

      expect(body.textContent).toContain(`Reminder: ${label}`);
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
