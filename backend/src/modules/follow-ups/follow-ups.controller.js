const followUpsValidation = require('./follow-ups.validation');
const followUpsService = require('./follow-ups.service');

async function list(req, res) {
  const query = followUpsValidation.validateListQuery(req.query);
  const result = await followUpsService.listFollowUps(req.user.id, query);
  res.status(200).json(result);
}

async function summary(req, res) {
  const query = followUpsValidation.validateSummaryQuery(req.query);
  const result = await followUpsService.getFollowUpSummary(req.user.id, query);
  res.status(200).json(result);
}

async function getById(req, res) {
  const id = followUpsValidation.validateIdParam(req.params.id);
  const followUp = await followUpsService.getFollowUpById(req.user.id, id);
  res.status(200).json(followUp);
}

async function create(req, res) {
  const input = followUpsValidation.validateFollowUpBody(req.body);
  const idempotencyKey = followUpsValidation.validateIdempotencyKey(req.get('Idempotency-Key'));
  const followUp = await followUpsService.createFollowUp(req.user.id, input, idempotencyKey);
  res.status(201).json(followUp);
}

async function update(req, res) {
  const id = followUpsValidation.validateIdParam(req.params.id);
  const input = followUpsValidation.validateFollowUpBody(req.body, { partial: true });
  const followUp = await followUpsService.updateFollowUp(req.user.id, id, input);
  res.status(200).json(followUp);
}

async function remove(req, res) {
  const id = followUpsValidation.validateIdParam(req.params.id);
  await followUpsService.deleteFollowUp(req.user.id, id);
  res.status(204).send();
}

module.exports = {
  list,
  summary,
  getById,
  create,
  update,
  remove,
};
