const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const mailer = require('../../shared/utils/mailer');
const {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  signAccessToken,
} = require('../../shared/utils/jwt');

const BCRYPT_SALT_ROUNDS = 10;
const REFRESH_TOKEN_BYTES = 48;
const RESET_TOKEN_BYTES = 32;
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

const USER_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  email: true,
  createdAt: true,
};

/**
 * Check whether an error came from a PostgreSQL/Prisma unique constraint violation.
 */
function isUniqueViolation(err) {
  return Boolean(err && (err.code === 'P2002' || err.cause?.code === '23505'));
}

/**
 * Hash a 6-digit OTP bound to its target email so plain codes are never stored in the database.
 */
function hashVerificationCode(email, code) {
  return crypto.createHash('sha256').update(`${email}:${code}`).digest('hex');
}

/**
 * Hash a 6-digit password reset OTP bound to its target email.
 */
function hashResetCode(email, code) {
  return crypto.createHash('sha256').update(`reset:${email}:${code}`).digest('hex');
}

/**
 * Hash a one-time password reset token with SHA-256 so plain tokens are never stored.
 */
function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a cryptographically random opaque password reset token.
 */
function generateResetToken() {
  return crypto.randomBytes(RESET_TOKEN_BYTES).toString('hex');
}

/**
 * Generate a cryptographically random 6-digit numeric OTP string.
 */
function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * Compare two hex digests in constant time.
 */
function verifyCodeHash(expectedHash, providedHash) {
  if (typeof expectedHash !== 'string' || typeof providedHash !== 'string') {
    return false;
  }
  const expected = Buffer.from(expectedHash, 'hex');
  const provided = Buffer.from(providedHash, 'hex');
  if (expected.length === 0 || expected.length !== provided.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, provided);
}

/**
 * Ensure the resend cooldown window has elapsed for a pending registration.
 */
function assertResendCooldownElapsed(lastSentAt, now) {
  const cooldownMs = env.emailResendCooldownSeconds * MS_PER_SECOND;
  if (lastSentAt && now.getTime() - lastSentAt.getTime() < cooldownMs) {
    throw new AppError(
      429,
      'TOO_MANY_REQUESTS',
      'Please wait before requesting another verification code'
    );
  }
}

/**
 * Start registration by storing a pending record and sending an email OTP before creating a user.
 */
async function register({ fullName, email, password }) {
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(409, 'EMAIL_TAKEN', 'This email is already registered');
  }

  const now = new Date();
  const existingPending = await prisma.pendingRegistration.findUnique({
    where: { email },
    select: { id: true, lastSentAt: true },
  });

  if (existingPending) {
    assertResendCooldownElapsed(existingPending.lastSentAt, now);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const otp = generateOtpCode();
  const codeHash = hashVerificationCode(email, otp);
  const expiresAt = new Date(now.getTime() + env.emailOtpTtlMinutes * MS_PER_MINUTE);

  await mailer.sendVerificationOtpEmail({
    to: email,
    fullName,
    otp,
    expiresInMinutes: env.emailOtpTtlMinutes,
  });

  await prisma.pendingRegistration.upsert({
    where: { email },
    create: {
      email,
      fullName,
      passwordHash,
      codeHash,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
    },
    update: {
      fullName,
      passwordHash,
      codeHash,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
    },
  });

  return {
    message: 'Verification code sent to your email',
    email,
    expiresIn: env.emailOtpTtlMinutes * 60,
    resendAfter: env.emailResendCooldownSeconds,
  };
}

/**
 * Verify a pending registration OTP and create the verified user account atomically.
 */
async function verifyEmail({ email, code }) {
  const pending = await prisma.pendingRegistration.findUnique({
    where: { email },
  });

  if (!pending) {
    throw new AppError(
      400,
      'INVALID_VERIFICATION_CODE',
      'Invalid or expired verification code'
    );
  }

  const now = new Date();
  if (pending.expiresAt <= now) {
    throw new AppError(
      400,
      'VERIFICATION_EXPIRED',
      'Verification code has expired. Please request a new code'
    );
  }

  if (pending.attempts >= env.emailOtpMaxAttempts) {
    throw new AppError(
      400,
      'VERIFICATION_MAX_ATTEMPTS',
      'Too many invalid attempts. Please request a new code'
    );
  }

  const providedHash = hashVerificationCode(email, code);
  if (!verifyCodeHash(pending.codeHash, providedHash)) {
    await prisma.pendingRegistration.update({
      where: { id: pending.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(400, 'INVALID_VERIFICATION_CODE', 'Invalid verification code');
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const deleted = await tx.pendingRegistration.deleteMany({
        where: { id: pending.id, codeHash: pending.codeHash },
      });

      if (deleted.count === 0) {
        throw new AppError(400, 'INVALID_VERIFICATION_CODE', 'Invalid verification code');
      }

      return tx.user.create({
        data: {
          fullName: pending.fullName,
          email: pending.email,
          passwordHash: pending.passwordHash,
          emailVerifiedAt: now,
        },
        select: USER_PUBLIC_SELECT,
      });
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      await prisma.pendingRegistration.deleteMany({ where: { id: pending.id } });
      throw new AppError(409, 'EMAIL_TAKEN', 'This email is already registered');
    }
    throw err;
  }
}

/**
 * Resend a fresh verification OTP for an existing pending registration.
 */
async function resendVerification({ email }) {
  const pending = await prisma.pendingRegistration.findUnique({
    where: { email },
  });

  if (!pending) {
    throw new AppError(404, 'NOT_FOUND', 'No pending registration found for this email');
  }

  const now = new Date();
  assertResendCooldownElapsed(pending.lastSentAt, now);

  const otp = generateOtpCode();
  const codeHash = hashVerificationCode(email, otp);
  const expiresAt = new Date(now.getTime() + env.emailOtpTtlMinutes * MS_PER_MINUTE);

  await mailer.sendVerificationOtpEmail({
    to: email,
    fullName: pending.fullName,
    otp,
    expiresInMinutes: env.emailOtpTtlMinutes,
  });

  await prisma.pendingRegistration.update({
    where: { id: pending.id },
    data: {
      codeHash,
      expiresAt,
      attempts: 0,
      lastSentAt: now,
    },
  });

  return {
    message: 'Verification code resent to your email',
    email,
    expiresIn: env.emailOtpTtlMinutes * 60,
    resendAfter: env.emailResendCooldownSeconds,
  };
}

/**
 * Step 1: Send (or resend) a 6-digit password reset OTP to an existing user's email.
 */
async function requestPasswordReset({ email }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, fullName: true, email: true },
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'No account was found with this email.');
  }

  const now = new Date();
  const existingReset = await prisma.passwordReset.findUnique({
    where: { userId: user.id },
    select: { id: true, lastSentAt: true },
  });

  if (existingReset) {
    assertResendCooldownElapsed(existingReset.lastSentAt, now);
  }

  const otp = generateOtpCode();
  const codeHash = hashResetCode(email, otp);
  const expiresAt = new Date(now.getTime() + env.emailOtpTtlMinutes * MS_PER_MINUTE);

  await mailer.sendPasswordResetOtpEmail({
    to: user.email,
    fullName: user.fullName,
    otp,
    expiresInMinutes: env.emailOtpTtlMinutes,
  });

  await prisma.passwordReset.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      codeHash,
      attempts: 0,
      expiresAt,
      lastSentAt: now,
      verifiedAt: null,
      resetTokenHash: null,
    },
    update: {
      codeHash,
      attempts: 0,
      expiresAt,
      lastSentAt: now,
      verifiedAt: null,
      resetTokenHash: null,
    },
  });

  return {
    message: 'Password reset code sent to your email',
    email: user.email,
    expiresIn: env.emailOtpTtlMinutes * 60,
    resendAfter: env.emailResendCooldownSeconds,
  };
}

/**
 * Step 2: Verify the password reset OTP and exchange it for a one-time resetToken.
 */
async function verifyPasswordResetOtp({ email, code }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (!user) {
    throw new AppError(
      400,
      'INVALID_VERIFICATION_CODE',
      'Invalid or expired verification code'
    );
  }

  const resetRecord = await prisma.passwordReset.findUnique({
    where: { userId: user.id },
  });

  if (!resetRecord || resetRecord.verifiedAt) {
    throw new AppError(
      400,
      'INVALID_VERIFICATION_CODE',
      'Invalid or expired verification code'
    );
  }

  const now = new Date();
  if (resetRecord.expiresAt <= now) {
    throw new AppError(
      400,
      'VERIFICATION_EXPIRED',
      'Verification code has expired. Please request a new code'
    );
  }

  if (resetRecord.attempts >= env.emailOtpMaxAttempts) {
    throw new AppError(
      400,
      'VERIFICATION_MAX_ATTEMPTS',
      'Too many invalid attempts. Please request a new code'
    );
  }

  const providedHash = hashResetCode(email, code);
  if (!verifyCodeHash(resetRecord.codeHash, providedHash)) {
    await prisma.passwordReset.update({
      where: { id: resetRecord.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(400, 'INVALID_VERIFICATION_CODE', 'Invalid verification code');
  }

  const resetToken = generateResetToken();
  const resetTokenHash = hashResetToken(resetToken);
  const expiresAt = new Date(now.getTime() + env.emailOtpTtlMinutes * MS_PER_MINUTE);

  await prisma.passwordReset.update({
    where: { id: resetRecord.id },
    data: {
      verifiedAt: now,
      resetTokenHash,
      expiresAt,
    },
  });

  return {
    message: 'Verification code confirmed',
    resetToken,
    expiresIn: env.emailOtpTtlMinutes * 60,
  };
}

/**
 * Step 3: Update password using a verified one-time resetToken and revoke all active sessions.
 */
async function resetPassword({ resetToken, newPassword }) {
  const tokenHash = hashResetToken(resetToken);
  const resetRecord = await prisma.passwordReset.findUnique({
    where: { resetTokenHash: tokenHash },
  });

  if (!resetRecord || !resetRecord.verifiedAt) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset token');
  }

  const now = new Date();
  if (resetRecord.expiresAt <= now) {
    await prisma.passwordReset.deleteMany({ where: { id: resetRecord.id } });
    throw new AppError(
      400,
      'RESET_TOKEN_EXPIRED',
      'Your reset session has expired. Please request a new code'
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    const deleted = await tx.passwordReset.deleteMany({
      where: { id: resetRecord.id, resetTokenHash: tokenHash },
    });

    if (deleted.count === 0) {
      throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset token');
    }

    await tx.user.update({
      where: { id: resetRecord.userId },
      data: { passwordHash },
    });

    await tx.refreshToken.updateMany({
      where: { userId: resetRecord.userId, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  return { message: 'Password reset successfully. Please sign in.' };
}

/**
 * Hash a raw refresh token with SHA-256 so plain tokens are never stored in the database.
 */
function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a cryptographically random opaque refresh token.
 */
function generateRefreshToken() {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
}

/**
 * Issue an access token + opaque refresh token pair and store the hashed refresh token.
 */
async function issueSessionTokens(userId, message, db = prisma) {
  const accessToken = signAccessToken(userId);
  const refreshToken = generateRefreshToken();
  const refreshTokenMaxAgeMs = env.refreshTokenTtlDays * MS_PER_DAY;
  const expiresAt = new Date(Date.now() + refreshTokenMaxAgeMs);

  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt,
    },
  });

  return {
    body: {
      message,
      accessToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
    },
    refreshToken,
    refreshTokenMaxAgeMs,
  };
}

/**
 * Verify email/password credentials, issue a 15-minute access token, and persist a hashed refresh token.
 */
async function login({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      passwordHash: true,
    },
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  return issueSessionTokens(user.id, 'Login successful');
}

/**
 * Rotate a valid refresh token cookie and issue a fresh access + refresh token pair.
 */
async function refreshSession(rawRefreshToken) {
  if (!rawRefreshToken || typeof rawRefreshToken !== 'string' || !rawRefreshToken.trim()) {
    throw new AppError(401, 'AUTHENTICATION_REQUIRED', 'Authentication required');
  }

  const tokenHash = hashRefreshToken(rawRefreshToken.trim());
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
    },
  });

  if (!existing) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token');
  }

  const now = new Date();
  if (existing.revokedAt) {
    // Reuse of a revoked refresh token indicates possible theft; revoke active user sessions.
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token');
  }

  if (existing.expiresAt <= now) {
    await prisma.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new AppError(
      401,
      'TOKEN_EXPIRED',
      'Your session has expired. Please log in again'
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.refreshToken.updateMany({
      where: {
        id: existing.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (updated.count === 0) {
      await tx.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token');
    }

    return issueSessionTokens(existing.userId, 'Token refreshed', tx);
  });
}

/**
 * Revoke the presented refresh token if active (idempotent).
 */
async function logout(rawRefreshToken) {
  if (!rawRefreshToken || typeof rawRefreshToken !== 'string' || !rawRefreshToken.trim()) {
    return;
  }

  await prisma.refreshToken.updateMany({
    where: {
      tokenHash: hashRefreshToken(rawRefreshToken.trim()),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

/**
 * Fetch public profile fields for the authenticated user.
 */
async function getCurrentUser(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_PUBLIC_SELECT,
  });

  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  return user;
}

/**
 * Update the authenticated user's full name and/or password without revoking sessions.
 */
async function updateCurrentUser(userId, { fullName, currentPassword, newPassword }) {
  const wantsPasswordChange = Boolean(newPassword);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      fullName: true,
      passwordHash: true,
    },
  });

  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const fullNameChanged = fullName !== undefined && fullName !== user.fullName;
  if (!fullNameChanged && !wantsPasswordChange) {
    throw new AppError(
      400,
      'NO_CHANGES',
      'No changes to save. Update your name or enter a new password.'
    );
  }

  const data = {};
  if (fullNameChanged) {
    data.fullName = fullName;
  }

  if (wantsPasswordChange) {
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isCurrentPasswordValid) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect', [
        { field: 'currentPassword', message: 'Current password is incorrect' },
      ]);
    }

    if (newPassword === currentPassword) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'New password must be different from your current password',
        [
          {
            field: 'newPassword',
            message: 'New password must be different from your current password',
          },
        ]
      );
    }

    data.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    select: USER_PUBLIC_SELECT,
  });
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
  login,
  refreshSession,
  logout,
  getCurrentUser,
  updateCurrentUser,
  hashRefreshToken,
  hashVerificationCode,
  hashResetCode,
  hashResetToken,
};
