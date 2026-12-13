const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const applicationsController = require('./applications.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/', asyncHandler(applicationsController.list));
router.post('/', asyncHandler(applicationsController.create));
router.get('/:id', asyncHandler(applicationsController.getById));
router.patch('/:id', asyncHandler(applicationsController.update));
router.delete('/:id', asyncHandler(applicationsController.remove));

module.exports = router;
