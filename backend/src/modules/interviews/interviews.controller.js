const { parseIdParam } = require('../../shared/utils/pagination');
const interviewsService = require('./interviews.service');

async function listByApplication(req, res) {
  const applicationId = parseIdParam(req.params.id, 'applicationId');
  const items = await interviewsService.listByApplication(req.user.id, applicationId);
  res.status(200).json(items);
}

async function createForApplication(req, res) {
  const applicationId = parseIdParam(req.params.id, 'applicationId');
  const interview = await interviewsService.createForApplication(
    req.user.id,
    applicationId,
    req.body
  );
  res.status(201).json(interview);
}

async function update(req, res) {
  const interviewId = parseIdParam(req.params.id);
  const interview = await interviewsService.updateInterview(
    req.user.id,
    interviewId,
    req.body
  );
  res.status(200).json(interview);
}

async function remove(req, res) {
  const interviewId = parseIdParam(req.params.id);
  await interviewsService.deleteInterview(req.user.id, interviewId);
  res.status(204).send();
}

module.exports = {
  listByApplication,
  createForApplication,
  update,
  remove,
};
