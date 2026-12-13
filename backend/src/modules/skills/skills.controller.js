const { parseIdParam } = require('../../shared/utils/pagination');
const skillsService = require('./skills.service');

async function list(req, res) {
  const skills = await skillsService.listSkills(req.user.id);
  res.status(200).json(skills);
}

async function create(req, res) {
  const skill = await skillsService.createSkill(req.user.id, req.body);
  res.status(201).json(skill);
}

async function remove(req, res) {
  const skillId = parseIdParam(req.params.id);
  await skillsService.deleteSkill(req.user.id, skillId);
  res.status(204).send();
}

module.exports = {
  list,
  create,
  remove,
};
