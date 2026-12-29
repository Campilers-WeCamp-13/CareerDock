const dashboardValidation = require('./dashboard.validation');
const dashboardService = require('./dashboard.service');

async function getSummary(req, res) {
  const summary = await dashboardService.getSummary(req.user.id);
  res.status(200).json(summary);
}

async function getInsights(req, res) {
  const query = dashboardValidation.validateInsightsQuery(req.query);
  const insights = await dashboardService.getInsights(req.user.id, query);
  res.status(200).json(insights);
}

module.exports = {
  getSummary,
  getInsights,
};
