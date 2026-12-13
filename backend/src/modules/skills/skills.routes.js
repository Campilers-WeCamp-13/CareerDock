const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const skillsController = require('./skills.controller');

const router = express.Router();

router.use(requireAuth);
router.get('/', asyncHandler(skillsController.list));
router.post('/', asyncHandler(skillsController.create));
router.delete('/:id', asyncHandler(skillsController.remove));

module.exports = router;
