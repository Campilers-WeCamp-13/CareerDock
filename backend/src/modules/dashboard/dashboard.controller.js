const dashboardService = require('./dashboard.service');

async function getSummary(req, res) {
  const summary = await dashboardService.getSummary(req.user.id);
  res.status(200).json(summary);
}

module.exports = {
  getSummary,
};
