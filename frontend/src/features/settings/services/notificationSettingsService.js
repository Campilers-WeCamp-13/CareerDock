import { request } from '../../../shared/api/client'
import { parseInactivityThreshold } from '../../../shared/notifications/notificationPreferences'

const SETTINGS_PATH = '/settings/notifications'

function validateResponse(settings) {
  if (typeof settings?.inactivityThresholdDays !== 'number'
    || parseInactivityThreshold(settings.inactivityThresholdDays) === null
    || typeof settings.interviewEmailEnabled !== 'boolean') {
    throw new Error('Invalid notification settings response')
  }
  return settings
}

export async function getNotificationSettings() {
  return validateResponse(await request('GET', SETTINGS_PATH))
}

export async function updateNotificationSettings(changes) {
  return validateResponse(await request('PATCH', SETTINGS_PATH, changes))
}
