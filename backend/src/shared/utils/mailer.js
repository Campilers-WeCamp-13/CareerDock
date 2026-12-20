const env = require('../config/env');
const AppError = require('./AppError');
const logger = require('./logger');

const BREVO_SEND_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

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
 * Send a 6-digit email verification OTP to a pending registrant.
 */
async function sendVerificationOtpEmail({ to, fullName, otp, expiresInMinutes }) {
  const safeName = escapeHtml(fullName);
  const subject = 'Verify your CareerDock email';
  const textContent = [
    `Hi ${fullName},`,
    '',
    `Your CareerDock verification code is: ${otp}`,
    '',
    `This code expires in ${expiresInMinutes} minutes.`,
    'If you did not request this code, you can safely ignore this email.',
  ].join('\n');
  const htmlContent = [
    `<p>Hi ${safeName},</p>`,
    `<p>Your CareerDock verification code is:</p>`,
    `<p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${otp}</p>`,
    `<p>This code expires in ${expiresInMinutes} minutes.</p>`,
    `<p>If you did not request this code, you can safely ignore this email.</p>`,
  ].join('');

  await sendEmail({ to, subject, textContent, htmlContent });
}

/**
 * Send a 6-digit password reset OTP to an existing user.
 */
async function sendPasswordResetOtpEmail({ to, fullName, otp, expiresInMinutes }) {
  const safeName = escapeHtml(fullName);
  const subject = 'Reset your CareerDock password';
  const textContent = [
    `Hi ${fullName},`,
    '',
    `Your CareerDock password reset code is: ${otp}`,
    '',
    `This code expires in ${expiresInMinutes} minutes.`,
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');
  const htmlContent = [
    `<p>Hi ${safeName},</p>`,
    `<p>Your CareerDock password reset code is:</p>`,
    `<p style="font-size:24px;font-weight:bold;letter-spacing:4px;">${otp}</p>`,
    `<p>This code expires in ${expiresInMinutes} minutes.</p>`,
    `<p>If you did not request a password reset, you can safely ignore this email.</p>`,
  ].join('');

  await sendEmail({ to, subject, textContent, htmlContent });
}

module.exports = {
  sendEmail,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
};
