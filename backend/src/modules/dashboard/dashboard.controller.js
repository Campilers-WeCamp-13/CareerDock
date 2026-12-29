const dashboardValidation = require('./dashboard.validation');
const dashboardService = require('./dashboard.service');

async function getWorkspace(req, res) {
  const workspace = await dashboardService.getWorkspace(req.user.id);
  res.status(200).json(workspace);
}


async function getInsights(req, res) {
  const query = dashboardValidation.validateInsightsQuery(req.query);
  const insights = await dashboardService.getInsights(req.user.id, query);
  res.status(200).json(insights);
}

module.exports = {
  getWorkspace,
  getInsights,
};
