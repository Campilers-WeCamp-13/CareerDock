const express = require('express');
const asyncHandler = require('../../shared/utils/asyncHandler');
const requireAuth = require('../../shared/middleware/auth.middleware');
const interviewsController = require('./interviews.controller');

const applicationInterviewsRouter = express.Router({ mergeParams: true });
applicationInterviewsRouter.use(requireAuth);
applicationInterviewsRouter.get('/', asyncHandler(interviewsController.listByApplication));
applicationInterviewsRouter.post('/', asyncHandler(interviewsController.createForApplication));

const interviewsRouter = express.Router();
interviewsRouter.use(requireAuth);

interviewsRouter.get('/', asyncHandler(interviewsController.list));
interviewsRouter.post('/', asyncHandler(interviewsController.create));
interviewsRouter.get('/summary', asyncHandler(interviewsController.summary));
interviewsRouter.get('/:id', asyncHandler(interviewsController.getById));
interviewsRouter.patch('/:id', asyncHandler(interviewsController.update));
interviewsRouter.delete('/:id', asyncHandler(interviewsController.remove));

module.exports = {
  applicationInterviewsRouter,
  interviewsRouter,
};
