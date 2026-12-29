// The sample workspace: one coherent job search, written into the mock stores
// so every page has something to read. docs/api.md lists it as frontend work
// with no endpoint of its own.
//
// Every date is an offset from today, so the sample never goes stale: the
// momentum chart always has a last fortnight, interviews always have a next
// week, and follow-ups are always overdue by the same number of days.
//
// Mock mode only. With a real backend this writes nothing: the records would
// never reach the server, and a page half from localStorage and half from the
// API is worse than an empty one.

import { replaceMockApplications } from '../../features/applications/services/mockServer'
import {
  INTERVIEW_MOCK_MODE, getInterviewScope, replaceMockInterviews,
} from '../../features/interviews/services/interviewService'
import {
  FOLLOW_UP_MOCK_MODE, getFollowUpScope, replaceMockFollowUps,
} from '../../features/follow-ups/services/followUpService'

export const SAMPLE_WORKSPACE_ENABLED = import.meta.env.VITE_USE_MOCK !== 'false'

// The same fixed GMT+7 calendar the rest of the app reads.
const OFFSET_MINUTES = 7 * 60
const DAY = 86_400_000

const today = (now = Date.now()) =>
  new Date(now + OFFSET_MINUTES * 60_000).toISOString().slice(0, 10)

const shift = (date, days) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)

const at = (date, time = '09:00') => `${date}T${time}:00+07:00`

// [days ago, status, platform, other name, job title, company, status moved N days ago]
const APPLICATIONS = [
  [2, 'APPLIED', 'LINKEDIN', null, 'Frontend Intern', 'Zen8 Labs', null],
  [3, 'APPLIED', 'TOPCV', null, 'Junior Frontend Developer', 'FPT Software', null],
  [5, 'APPLIED', 'OTHER', 'VietnamWorks', 'Business Analyst Intern', 'VNG', null],
  [6, 'INTERVIEW', 'LINKEDIN', null, 'Junior Frontend Developer', 'MoMo', 1],
  [8, 'APPLIED', 'ITVIEC', null, 'ReactJS Developer', 'KMS Technology', null],
  [9, 'IN_PROGRESS', 'OTHER', 'TopDev', 'Junior Frontend Developer', 'Axon Active', 4],
  [12, 'INTERVIEW', 'TOPCV', null, 'QA Intern', 'Tiki', 7],
  [14, 'REJECTED', 'LINKEDIN', null, 'Data Analyst Intern', 'Shopee', 5],
  [16, 'APPLIED', 'OTHER', 'Glints', 'Frontend Intern', 'Katalon', null],
  [19, 'IN_PROGRESS', 'ITVIEC', null, 'ReactJS Developer', 'NAB Innovation Centre', null],
  [21, 'OFFER', 'LINKEDIN', null, 'Junior Frontend Developer', 'Zalo', 3],
  [24, 'REJECTED', 'OTHER', 'CareerViet', 'Business Analyst Intern', 'Techcombank', 11],
  [27, 'OFFER', 'TOPCV', null, 'QA Intern', 'VNPAY', 8],
  [30, 'REJECTED', 'OTHER', 'Indeed', 'Data Analyst Intern', 'Grab', 17],
  // Interviewing for a month: the status moved recently, so it is not awaiting.
  [33, 'INTERVIEW', 'OTHER', 'Company website', 'Frontend Intern', 'Got It AI', 4],
  [36, 'REJECTED', 'ITVIEC', null, 'Junior Developer', 'Rikkeisoft', 20],
  // Applied and never heard back: these are what Awaiting counts.
  [40, 'APPLIED', 'LINKEDIN', null, 'UI Developer', 'Base.vn', null],
  [44, 'REJECTED', 'OTHER', 'YBOX', 'Marketing Intern', 'Unilever Vietnam', 30],
  [48, 'IN_PROGRESS', 'TOPCV', null, 'Junior Frontend Developer', 'Sapo', null],
  [52, 'REJECTED', 'OTHER', 'Facebook', 'Frontend Intern', 'Haravan', 38],
  // Older than the default 60-day range: they show up only in the momentum
  // chart and in the wider ranges.
  [66, 'REJECTED', 'LINKEDIN', null, 'Frontend Intern', 'Teko', 55],
  [73, 'REJECTED', 'TOPCV', null, 'QA Intern', 'NashTech', 60],
  [80, 'REJECTED', 'OTHER', 'VietnamWorks', 'Data Analyst Intern', 'Masan Group', 70],
  [95, 'OFFER', 'ITVIEC', null, 'Junior Developer', 'Vietis', 80],
  [104, 'REJECTED', 'LINKEDIN', null, 'Junior Frontend Developer', 'Lazada', 92],
  [120, 'REJECTED', 'OTHER', 'TopDev', 'ReactJS Developer', 'Onecorp', 110],
  [141, 'REJECTED', 'TOPCV', null, 'Frontend Intern', 'Viettel Digital', 130],
  [168, 'REJECTED', 'OTHER', 'Glints', 'Marketing Intern', 'Coolmate', 160],
  // Last year, so the chart has something to show grouped by year.
  [310, 'REJECTED', 'LINKEDIN', null, 'Intern Developer', 'Sendo', 300],
  [330, 'REJECTED', 'TOPCV', null, 'Intern Developer', 'Giao Hang Nhanh', 320],
  [355, 'REJECTED', 'OTHER', 'YBOX', 'Marketing Intern', 'Highlands Coffee', 345],
  [390, 'REJECTED', 'ITVIEC', null, 'Intern Developer', 'TMA Solutions', 380],
]

// [application index (1-based), days from today, status, round, type]
const INTERVIEWS = [
  [4, -2, 'COMPLETED', 'Technical round 1', 'ONLINE'],
  [4, 3, 'SCHEDULED', 'Technical round 2', 'ONLINE'],
  [7, 1, 'SCHEDULED', 'HR screening', 'PHONE'],
  [15, -28, 'COMPLETED', 'HR screening', 'PHONE'],
  [15, -20, 'COMPLETED', 'Technical round 1', 'ONLINE'],
  [15, 6, 'SCHEDULED', 'Final round', 'ON_SITE'],
  [11, -15, 'COMPLETED', 'Technical round', 'ONLINE'],
  [11, -9, 'COMPLETED', 'Final round', 'ON_SITE'],
  [13, -18, 'COMPLETED', 'HR screening', 'PHONE'],
  // Called off by the company: cancelled is not an interview that happened.
  [10, -10, 'CANCELLED', 'Technical round', 'ONLINE'],
  [6, 4, 'SCHEDULED', 'HR screening', 'ONLINE'],
  [16, -30, 'COMPLETED', 'Technical round', 'ON_SITE'],
  // Outside the 60-day cohort, so the range picker visibly changes the counts.
  [24, -88, 'COMPLETED', 'Technical round', 'ONLINE'],
]

const TIMES = ['09:00', '10:30', '14:00', '15:30', '16:00']
const COLORS = ['blue', 'green', 'purple', 'teal', 'orange']

// [application index (1-based), days from today, status, title]
const FOLLOW_UPS = [
  [1, 2, 'PENDING', 'Send a thank-you email'],
  [2, 4, 'PENDING', 'Ask the recruiter about the timeline'],
  [4, 1, 'PENDING', 'Prepare questions for round 2'],
  [6, 5, 'PENDING', 'Check the take-home deadline'],
  [7, 7, 'PENDING', 'Confirm the HR screening slot'],
  // Past due and still pending: this is what Overdue counts.
  [9, -3, 'PENDING', 'Follow up on the application'],
  [10, -6, 'PENDING', 'Ask why the interview was cancelled'],
  [17, -12, 'PENDING', 'Send a second follow-up'],
  [11, -5, 'COMPLETED', 'Reply to the offer email'],
  [13, -9, 'COMPLETED', 'Ask about the start date'],
  [15, -14, 'COMPLETED', 'Send the portfolio link'],
  [16, -22, 'COMPLETED', 'Ask for interview feedback'],
  [19, -26, 'COMPLETED', 'Send the updated CV'],
  // Cancelled, so it is left out of the follow-up completion rate.
  [12, -16, 'CANCELLED', 'Call the recruiter back'],
]

export function buildSampleWorkspace(now = Date.now()) {
  const day = today(now)

  const applications = APPLICATIONS.map(
    ([ago, status, platform, otherName, jobTitle, companyName, movedAgo], index) => {
      const appliedDate = shift(day, -ago)
      return {
        id: index + 1,
        companyName,
        jobTitle,
        platform,
        platformOtherName: otherName,
        jobUrl: null,
        appliedDate,
        status,
        location: null,
        salary: null,
        salaryCurrency: null,
        notes: null,
        // Null until the status moves, which is how the contract reads it:
        // "when it is null, count from appliedDate".
        statusUpdatedAt: movedAgo === null ? null : at(shift(day, -movedAgo)),
        createdAt: at(appliedDate),
        updatedAt: at(movedAgo === null ? appliedDate : shift(day, -movedAgo)),
      }
    },
  )

  const interviews = INTERVIEWS.map(([application, days, status, round, type], index) => {
    const interviewDate = shift(day, days)
    return {
      id: `sample-interview-${index + 1}`,
      applicationId: application,
      round,
      type,
      interviewDate,
      interviewTime: TIMES[index % TIMES.length],
      timeFormat: '24h',
      durationMinutes: 60,
      reminderMinutes: 1440,
      color: COLORS[index % COLORS.length],
      meetingLink: type === 'ONLINE' ? 'https://example.com/meet/sample' : '',
      skills: [],
      notes: '',
      lessons: '',
      status,
      createdAt: at(shift(interviewDate, -3)),
      updatedAt: at(shift(interviewDate, -3)),
    }
  })

  const followUps = FOLLOW_UPS.map(([application, days, status, title], index) => {
    const dueDate = shift(day, days)
    return {
      id: `sample-follow-up-${index + 1}`,
      applicationId: application,
      title,
      description: '',
      dueDate,
      status,
      reminderMinutes: 1440,
      createdAt: at(shift(dueDate, -4)),
      updatedAt: at(shift(dueDate, -4)),
    }
  })

  return { applications, interviews, followUps }
}

// Replaces whatever is in the mock stores. The caller asks first: this throws
// away records the user typed in.
export function loadSampleWorkspace(user, now = Date.now()) {
  if (!SAMPLE_WORKSPACE_ENABLED || !INTERVIEW_MOCK_MODE || !FOLLOW_UP_MOCK_MODE) {
    throw new Error('The sample workspace is only available in mock mode.')
  }
  const { applications, interviews, followUps } = buildSampleWorkspace(now)

  replaceMockApplications(applications)
  replaceMockInterviews(getInterviewScope(user), interviews)
  replaceMockFollowUps(getFollowUpScope(user), followUps)

  return { applications: applications.length, interviews: interviews.length, followUps: followUps.length }
}
