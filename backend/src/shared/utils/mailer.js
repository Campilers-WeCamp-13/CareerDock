const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const AppError = require('./AppError');
const logger = require('./logger');
const { VIETNAM_TIMEZONE } = require('./date');

const BREVO_SEND_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';
const OTP_EMAIL_TEMPLATE_PATH = path.join(__dirname, 'templates', 'otp-email.html');
const OTP_EMAIL_TEMPLATE = fs.readFileSync(OTP_EMAIL_TEMPLATE_PATH, 'utf8');
const INTERVIEW_REMINDER_TEMPLATE = fs.readFileSync(
  path.join(__dirname, 'templates', 'interview-reminder-email.html'),
  'utf8'
);
const SEND_TIMEOUT_MS = 15_000;
const INTERVIEW_TYPE_LABELS = { ONLINE: 'Online', ONSITE: 'On-site', PHONE: 'Phone' };
const REMINDER_LABELS = { 60: '1 hour before', 1440: '1 day before', 2880: '2 days before' };

/**
 * Send a transactional email using the configured provider (currently Brevo HTTP API).
 */
async function sendEmail({ to, subject, textContent, htmlContent }) {
  if (env.emailProvider !== 'brevo') {
    logger.error('Unsupported email provider configured', { provider: env.emailProvider });
    throw new AppError(502, 'EMAIL_SEND_FAILED', 'Email service is not properly configured');
  }

  if (!env.emailApiKey || !env.emailFrom) {
    logger.error('Missing email configuration', {
      hasApiKey: Boolean(env.emailApiKey),
      hasFrom: Boolean(env.emailFrom),
    });
    throw new AppError(502, 'EMAIL_SEND_FAILED', 'Email service is not properly configured');
  }

  let response;
  try {
    response = await fetch(BREVO_SEND_EMAIL_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        'api-key': env.emailApiKey,
      },
      body: JSON.stringify({
        sender: {
          name: env.emailFromName || 'CareerDock',
          email: env.emailFrom,
        },
        to: [{ email: to }],
        subject,
        textContent,
        htmlContent,
      }),
    });
  } catch (err) {
    logger.error('Failed to reach Brevo email API', { err });
    throw new AppError(502, 'EMAIL_SEND_FAILED', 'Unable to send verification email. Please try again');
  }

  if (!response.ok) {
    let errorBody;
    try {
      errorBody = await response.text();
    } catch {
      errorBody = '';
    }
    logger.error('Brevo email API returned error status', {
      status: response.status,
      body: errorBody.slice(0, 500),
    });
    throw new AppError(502, 'EMAIL_SEND_FAILED', 'Unable to send verification email. Please try again');
  }
}

/**
 * Escape HTML special characters for user-provided values placed in email markup.
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Build an optional logo table cell when a valid HTTP(S) logo URL is configured.
 */
function buildLogoCell() {
  const logoUrl = env.emailLogoUrl;
  if (!logoUrl || !/^https?:\/\//i.test(logoUrl)) {
    return '';
  }
  const safeLogoUrl = escapeHtml(logoUrl);
  return (
    `<td style="vertical-align:middle;padding-right:10px;">` +
    `<img src="${safeLogoUrl}" alt="CareerDock" width="47" height="28" style="display:block;border:0;" />` +
    `</td>`
  );
}

/**
 * Fill {{placeholders}} in a template. Values must already be escaped.
 */
function fillTemplate(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    Object.hasOwn(values, key) ? values[key] : match
  );
}

/**
 * Render the shared OTP HTML email template with escaped placeholder values.
 */
function renderOtpEmailHtml({
  title,
  headline,
  subheadline,
  fullName,
  intro,
  codeLabel,
  otp,
  expiresInMinutes,
  ignoreMessage,
}) {
  const values = {
    title: escapeHtml(title),
    logoCell: buildLogoCell(),
    headline: escapeHtml(headline),
    subheadline: escapeHtml(subheadline),
    fullName: escapeHtml(fullName),
    intro: escapeHtml(intro),
    codeLabel: escapeHtml(codeLabel),
    otp: escapeHtml(otp),
    expiresInMinutes: escapeHtml(expiresInMinutes),
    ignoreMessage: escapeHtml(ignoreMessage),
  };

  return fillTemplate(OTP_EMAIL_TEMPLATE, values);
}

/**
 * Send a 6-digit email verification OTP to a pending registrant.
 */
async function sendVerificationOtpEmail({ to, fullName, otp, expiresInMinutes }) {
  const subject = 'Verify your CareerDock account';
  const intro = 'Thank you for registering with CareerDock.';
  const codeLabel = 'Your email verification code is:';
  const ignoreMessage = 'If you did not request this verification code, you can ignore this email.';
  const textContent = [
    `Hello ${fullName},`,
    '',
    intro,
    codeLabel,
    `${otp}`,
    '',
    `This code will expire in ${expiresInMinutes} minutes. Please do not share this code with anyone.`,
    '',
    ignoreMessage,
    '',
    'CareerDock Team',
  ].join('\n');
  const htmlContent = renderOtpEmailHtml({
    title: subject,
    headline: 'Your career journey starts here.',
    subheadline: 'Track your applications. Stay organized. Land your next opportunity.',
    fullName,
    intro,
    codeLabel,
    otp,
    expiresInMinutes,
    ignoreMessage,
  });

  await sendEmail({ to, subject, textContent, htmlContent });
}

/**
 * Send a 6-digit password reset OTP to an existing user.
 */
async function sendPasswordResetOtpEmail({ to, fullName, otp, expiresInMinutes }) {
  const subject = 'Reset your CareerDock password';
  const intro = 'We received a request to reset your CareerDock password.';
  const codeLabel = 'Your password reset code is:';
  const ignoreMessage = 'If you did not request a password reset, you can ignore this email.';
  const textContent = [
    `Hello ${fullName},`,
    '',
    intro,
    codeLabel,
    `${otp}`,
    '',
    `This code will expire in ${expiresInMinutes} minutes. Please do not share this code with anyone.`,
    '',
    ignoreMessage,
    '',
    'CareerDock Team',
  ].join('\n');
  const htmlContent = renderOtpEmailHtml({
    title: subject,
    headline: 'Reset your password.',
    subheadline: 'Use the verification code below to set a new password for your account.',
    fullName,
    intro,
    codeLabel,
    otp,
    expiresInMinutes,
    ignoreMessage,
  });

  await sendEmail({ to, subject, textContent, htmlContent });
}

/**
 * Format a start time as "28 Dec 2026 · 13:30 (GMT+7)" (PRD module 8).
 */
function formatInterviewDateTime(startsAt) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: VIETNAM_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(startsAt).map(({ type, value }) => [type, value])
  );

  return `${parts.day} ${parts.month} ${parts.year} · ${parts.hour}:${parts.minute} (GMT+7)`;
}

/**
 * Send the reminder email for an upcoming interview. The copy follows PRD module 8.
 */
async function sendInterviewReminderEmail({
  to,
  fullName,
  companyName,
  jobTitle,
  round,
  interviewType,
  startsAt,
  durationMinutes,
  reminderMinutes,
}) {
  const subject = `Interview Reminder: ${round} at ${companyName}`;
  const headline = 'Your upcoming interview is starting soon.';
  const subheadline = 'Review your details, prepare your notes, and join on time.';
  const intro = 'This is a reminder for your upcoming scheduled interview:';
  const settingsNote =
    'Email reminders are enabled in your Settings. You can turn them off anytime in Notification preferences.';
  const closing = 'Good luck with your interview!';
  const details = [
    ['Role', `${jobTitle} — ${companyName}`],
    ['Round', round],
    ['Date & Time', formatInterviewDateTime(startsAt)],
    ['Format', `${INTERVIEW_TYPE_LABELS[interviewType]} (${durationMinutes} minutes)`],
    ['Reminder', REMINDER_LABELS[reminderMinutes] || `${reminderMinutes} minutes before`],
  ];

  const textContent = [
    headline,
    subheadline,
    '',
    `Hello ${fullName},`,
    '',
    intro,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    settingsNote,
    '',
    closing,
    '',
    'CareerDock Team',
  ].join('\n');
  const htmlContent = fillTemplate(INTERVIEW_REMINDER_TEMPLATE, {
    title: escapeHtml(subject),
    logoCell: buildLogoCell(),
    headline,
    subheadline,
    fullName: escapeHtml(fullName),
    intro,
    details: details
      .map(([label, value]) => `<strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}`)
      .join('<br />'),
    settingsNote,
    closing,
  });

  await sendEmail({ to, subject, textContent, htmlContent });
}

module.exports = {
  sendEmail,
  sendInterviewReminderEmail,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
};
