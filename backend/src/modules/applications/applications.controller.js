const applicationsValidation = require('./applications.validation');
const applicationsService = require('./applications.service');

async function list(req, res) {
  const query = applicationsValidation.validateListQuery(req.query);
  const pageData = await applicationsService.listApplications(req.user.id, query);
  res.status(200).json(pageData);
}

async function getById(req, res) {
  const id = applicationsValidation.validateIdParam(req.params.id);
  const application = await applicationsService.getApplicationById(req.user.id, id);
  res.status(200).json(application);
}

async function create(req, res) {
  const input = applicationsValidation.validateApplicationBody(req.body);
  const application = await applicationsService.createApplication(req.user.id, input);
  res.status(201).json(application);
}

async function update(req, res) {
  const id = applicationsValidation.validateIdParam(req.params.id);
  const input = applicationsValidation.validateApplicationBody(req.body, { partial: true });
  const application = await applicationsService.updateApplication(req.user.id, id, input);
  res.status(200).json(application);
}

async function remove(req, res) {
  const id = applicationsValidation.validateIdParam(req.params.id);
  await applicationsService.deleteApplication(req.user.id, id);
  res.status(204).send();
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
};
