import { listApplications } from '../../applications/services/applicationService'
import { getFollowUpScope, listFollowUps } from '../../follow-ups/services/followUpService'
import { getInterviewScope, listInterviews } from '../../interviews/services/interviewService'
import { computeInsights } from '../utils/insightsCompute'
import { fetchInsights } from './insightsApi'

// Mock mode is the default for local development, matching the other features.
export const INSIGHTS_MOCK_MODE = import.meta.env.VITE_USE_MOCK !== 'false'

// /api/dashboard/insights is agreed but not built yet. Until it answers, the
// numbers are computed in the browser from the records the workspace already
// holds (see utils/insightsCompute), so the page is usable and the definitions
// are pinned by tests. Real mode never falls back to that.
export async function getInsights(user, range, now = Date.now()) {
  if (!INSIGHTS_MOCK_MODE) return fetchInsights(range)

  const [applications, interviews, followUps] = await Promise.all([
    listApplications(),
    listInterviews(getInterviewScope(user)),
    listFollowUps(getFollowUpScope(user)),
  ])

  return computeInsights({ applications, interviews, followUps, range, now })
}
