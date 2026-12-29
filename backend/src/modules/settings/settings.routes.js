const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const settingsController = require('./settings.controller');

const router = express.Router();

router.use(requireAuth);
router.get('/notifications', asyncHandler(settingsController.getNotificationSettings));
router.patch('/notifications', asyncHandler(settingsController.updateNotificationSettings));

module.exports = router;
