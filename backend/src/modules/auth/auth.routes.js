const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const authController = require('./auth.controller');

const router = express.Router();

router.post('/register', asyncHandler(authController.register));
router.post('/verify-email', asyncHandler(authController.verifyEmail));
router.post('/resend-verification', asyncHandler(authController.resendVerification));
router.post('/forgot-password', asyncHandler(authController.forgotPassword));
router.post('/forgot-password/verify-otp', asyncHandler(authController.verifyResetOtp));
router.post('/forgot-password/reset', asyncHandler(authController.resetPassword));
router.post('/login', asyncHandler(authController.login));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', asyncHandler(authController.logout));
router.get('/me', requireAuth, asyncHandler(authController.me));
router.patch('/me', requireAuth, asyncHandler(authController.updateMe));

module.exports = router;
