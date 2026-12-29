const settingsValidation = require('./settings.validation');
const settingsService = require('./settings.service');

async function getNotificationSettings(req, res) {
  const settings = await settingsService.getNotificationSettings(req.user.id);
  res.status(200).json(settings);
}

async function updateNotificationSettings(req, res) {
  const input = settingsValidation.validateNotificationSettingsBody(req.body);
  const settings = await settingsService.updateNotificationSettings(req.user.id, input);
  res.status(200).json(settings);
}

module.exports = {
  getNotificationSettings,
  updateNotificationSettings,
};
