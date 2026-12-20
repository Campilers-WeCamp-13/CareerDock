require('dotenv').config();

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  logLevel: process.env.LOG_LEVEL,
  corsOrigin: process.env.CORS_ORIGIN,
  refreshTokenTtlDays: parsePositiveInt(process.env.REFRESH_TOKEN_TTL_DAYS, 7),
  emailProvider: (process.env.EMAIL_PROVIDER || '').trim().toLowerCase(),
  emailApiKey: process.env.EMAIL_API_KEY || '',
  emailFromName: (process.env.EMAIL_FROM_NAME || 'CareerDock').trim(),
  emailFrom: (process.env.EMAIL_FROM || '').trim(),
  emailLogoUrl: (process.env.EMAIL_LOGO_URL || '').trim(),
  emailOtpTtlMinutes: parsePositiveInt(process.env.EMAIL_OTP_TTL_MINUTES, 15),
  emailResendCooldownSeconds: parsePositiveInt(process.env.EMAIL_RESEND_COOLDOWN_SECONDS, 60),
  emailOtpMaxAttempts: parsePositiveInt(process.env.EMAIL_OTP_MAX_ATTEMPTS, 5),
};
