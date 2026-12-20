const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const followUpsController = require('./follow-ups.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/', asyncHandler(followUpsController.list));
router.post('/', asyncHandler(followUpsController.create));
router.get('/summary', asyncHandler(followUpsController.summary));
router.get('/:id', asyncHandler(followUpsController.getById));
router.patch('/:id', asyncHandler(followUpsController.update));
router.delete('/:id', asyncHandler(followUpsController.remove));

module.exports = router;
