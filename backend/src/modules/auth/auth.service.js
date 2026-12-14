const bcrypt = require('bcryptjs');
const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  signAccessToken,
} = require('../../shared/utils/jwt');

const BCRYPT_SALT_ROUNDS = 10;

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
 * Verify credentials and issue a 15-minute access token.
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

  const accessToken = signAccessToken(user.id);

  return {
    message: 'Login successful',
    accessToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  };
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
  getCurrentUser,
};
