const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');

const NOTIFICATION_SETTINGS_SELECT = {
  inactivityThresholdDays: true,
  interviewEmailEnabled: true,
};

function userNotFound() {
  return new AppError(404, 'NOT_FOUND', 'User not found');
}

async function getNotificationSettings(userId) {
  const settings = await prisma.user.findUnique({
    where: { id: userId },
    select: NOTIFICATION_SETTINGS_SELECT,
  });

  if (!settings) throw userNotFound();
  return settings;
}

/**
 * Update only the settings that were sent and return both current values.
 */
async function updateNotificationSettings(userId, input) {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data: input,
      select: NOTIFICATION_SETTINGS_SELECT,
    });
  } catch (error) {
    if (error.code === 'P2025') throw userNotFound();
    throw error;
  }
}

module.exports = {
  getNotificationSettings,
  updateNotificationSettings,
};
