const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const dashboardController = require('./dashboard.controller');

const router = express.Router();

router.use(requireAuth);
router.get('/', asyncHandler(dashboardController.getSummary));
router.get('/insights', asyncHandler(dashboardController.getInsights));

module.exports = router;
