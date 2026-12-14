const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../../shared/config/env');
const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  signAccessToken,
} = require('../../shared/utils/jwt');

const BCRYPT_SALT_ROUNDS = 10;
const REFRESH_TOKEN_BYTES = 48;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const USER_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  username: true,
  createdAt: true,
};

/**
 * Check whether an error came from a PostgreSQL/Prisma unique constraint violation.
 */
function isUniqueViolation(err) {
  return Boolean(err && (err.code === 'P2002' || err.cause?.code === '23505'));
}

/**
 * Register a new user account with a bcrypt-hashed password.
 */
async function register({ fullName, username, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  try {
    return await prisma.user.create({
      data: {
        fullName,
        username,
        passwordHash,
      },
      select: USER_PUBLIC_SELECT,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, 'USERNAME_TAKEN', 'This username is already registered');
    }
    throw err;
  }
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
 * Verify credentials, issue a 15-minute access token, and persist a hashed refresh token.
 */
async function login({ username, password }) {
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      passwordHash: true,
    },
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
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

module.exports = {
  register,
  login,
  refreshSession,
  logout,
  getCurrentUser,
  hashRefreshToken,
};
