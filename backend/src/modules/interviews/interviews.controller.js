const { parseIdParam } = require('../../shared/utils/pagination');
const { validateInterviewBody } = require('./interviews.validation');
const interviewsService = require('./interviews.service');

async function list(req, res) {
  const items = await interviewsService.listInterviews(req.user.id, req.query);
  res.status(200).json({ items });
}

async function summary(req, res) {
  const counts = await interviewsService.getInterviewSummary(req.user.id);
  res.status(200).json(counts);
}

async function getById(req, res) {
  const interviewId = parseIdParam(req.params.id);
  const interview = await interviewsService.getInterviewById(req.user.id, interviewId);
  res.status(200).json(interview);
}

async function create(req, res) {
  const input = validateInterviewBody(req.body);
  const interview = await interviewsService.createForApplication(req.user.id, input.applicationId,input);
  res.status(201).json(interview);
}

async function update(req, res) {
  const interviewId = parseIdParam(req.params.id);
  const input = validateInterviewBody(req.body, { partial: true });
  const interview = await interviewsService.updateInterview(req.user.id, interviewId, input);
  res.status(200).json(interview);
}

async function remove(req, res) {
  const interviewId = parseIdParam(req.params.id);
  await interviewsService.deleteInterview(req.user.id, interviewId);
  res.status(204).send();
}

// These handlers support the currently mounted application-scoped routes.
async function listByApplication(req, res) {
  const applicationId = parseIdParam(req.params.id, 'applicationId');
  const items = await interviewsService.listByApplication(req.user.id, applicationId);
  res.status(200).json(items);
}

async function createForApplication(req, res) {
  const applicationId = parseIdParam(req.params.id, 'applicationId');
  const input = validateInterviewBody({ ...req.body, applicationId });
  const interview = await interviewsService.createForApplication(
    req.user.id,
    applicationId,
    input,
  );
  res.status(201).json(interview);
}

module.exports = {
  list,
  summary,
  getById,
  create,
  update,
  remove,
  listByApplication,
  createForApplication,
};