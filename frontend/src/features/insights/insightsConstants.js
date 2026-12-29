// Frontend option values for Job search insights (F09).
// API field mapping belongs in the service layer (services/insightsApi.js).

// The cohort window the API accepts. "all" has no start date.
export const INSIGHT_RANGES = [
  { value: '30', label: 'Last 30 days' },
  { value: '60', label: 'Last 60 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
]

export const DEFAULT_INSIGHT_RANGE = '60'

// Momentum is grouped and paged in the frontend (the API returns one entry per
// day). `size` is how many periods a window shows, set by AC-INS-07: 30 days,
// 8 weeks, 12 months, 5 years.
export const MOMENTUM_GROUPINGS = [
  { value: 'day', label: 'Day', size: 30 },
  { value: 'week', label: 'Week', size: 8 },
  { value: 'month', label: 'Month', size: 12 },
  { value: 'year', label: 'Year', size: 5 },
]

// AC-INS-07. Weeks are the scale a job search is actually paced in.
export const DEFAULT_MOMENTUM_GROUPING = 'week'

// AC-INS-11, 12. One breakdown panel; the dropdown picks what is counted, and
// these five are what the PRD lists. They are not five charts stacked up: the
// reader asks one question at a time, and counts of applications, of interview
// records and of follow-up tasks are not comparable anyway.
//
// `filter` is the Applications filter a bar opens (AC-INS-13): a status and a
// platform are filters of their own, a job title is reachable only through the
// keyword search. The last two count linked records rather than applications,
// so there is no application filter to open and their rows are plain bars.
export const BREAKDOWN_DIMENSIONS = [
  { value: 'pipeline', label: 'Pipeline status', filter: 'status', noun: 'stages' },
  { value: 'platform', label: 'Platform', filter: 'platform', noun: 'platforms' },
  { value: 'position', label: 'Position', filter: 'keyword', noun: 'job titles' },
  { value: 'interview', label: 'Interview status', filter: null, noun: 'interview states' },
  { value: 'followUp', label: 'Follow-up status', filter: null, noun: 'follow-up states' },
]

export const DEFAULT_BREAKDOWN_DIMENSION = 'pipeline'

// The pipeline in funnel order, which is not the order the contract lists the
// keys in: Offer sits between Interview and Rejected so the two hues that a
// red-green reader cannot separate are never neighbours (see styles/insights.css).
export const PIPELINE_STAGES = [
  { key: 'APPLIED', label: 'Applied' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'INTERVIEW', label: 'Interview' },
  { key: 'OFFER', label: 'Offer' },
  { key: 'REJECTED', label: 'Rejected' },
]

export const INTERVIEW_STATES = [
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
]

export const FOLLOW_UP_STATES = [
  { key: 'OPEN', label: 'Open' },
  { key: 'OVERDUE', label: 'Overdue' },
  { key: 'COMPLETED', label: 'Completed' },
]

// How many rows the API returns for the two "top" lists.
export const BREAKDOWN_LIMIT = 8

// Under three applications, a platform's or a title's interview and offer
// numbers are noise; the row says so rather than letting them read as a rate.
export const SMALL_SAMPLE_LIMIT = 3

// Used when the notification settings endpoint has not answered: the contract's
// own default for inactivityThresholdDays.
export const DEFAULT_INACTIVITY_THRESHOLD_DAYS = 14

// Insights read the same fixed GMT+7 calendar as the rest of the app.
export const INSIGHT_OFFSET_MINUTES = 7 * 60
