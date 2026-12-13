const authValidation = require('./auth.validation');
const authService = require('./auth.service');

async function register(req, res) {
  const input = authValidation.validateRegisterBody(req.body);
  const user = await authService.register(input);
  res.status(201).json(user);
}

async function login(req, res) {
  const input = authValidation.validateLoginBody(req.body);
  const result = await authService.login(input);
  res.status(200).json(result);
}

async function me(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  res.status(200).json(user);
}

module.exports = {
  register,
  login,
  me,
};
