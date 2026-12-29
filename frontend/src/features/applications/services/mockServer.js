import {
  MAX_KEYWORD_LENGTH,
  normalizeKeyword,
  validateFilters,
} from '../utils/applicationFilters';
// Temporary in-browser backend that answers like docs/openapi.yaml.
// Data is kept in localStorage so it survives a reload. Sample data: docs/mock-data.json.
import { PLATFORMS, STATUSES } from '../constants';
import { ApiError } from '../../../shared/api/client';

const KEY = 'careerdock.mock.applications';

const seed = [
  {
    id: 1,
    companyName: 'Acme Vietnam',
    jobTitle: 'Junior Business Analyst',
    platform: 'TOPCV',
    platformOtherName: null,
    jobUrl: 'https://example.com/jobs/123',
    appliedDate: '2026-12-09',
    status: 'APPLIED',
    location: 'Ho Chi Minh City',
    salary: 25000000,
    salaryCurrency: 'VND',
    notes: 'Recruiter contacted me through the careers page.',
    statusUpdatedAt: null,
    createdAt: '2026-12-09T09:00:00+07:00',
    updatedAt: '2026-12-09T09:00:00+07:00',
  },
  {
    id: 2,
    companyName: 'Nova Tech',
    jobTitle: 'Backend Intern',
    platform: 'LINKEDIN',
    platformOtherName: null,
    jobUrl: null,
    appliedDate: '2026-12-05',
    status: 'INTERVIEW',
    location: 'Ha Noi',
    salary: null,
    salaryCurrency: null,
    notes: 'Technical interview next week.',
    statusUpdatedAt: null,
    createdAt: '2026-12-05T09:00:00+07:00',
    updatedAt: '2026-12-05T09:00:00+07:00',
  },
  {
    id: 3,
    companyName: 'Acme Labs',
    jobTitle: 'Data Analyst',
    platform: 'OTHER',
    platformOtherName: 'Company site',
    jobUrl: null,
    appliedDate: '2026-11-28',
    status: 'REJECTED',
    location: 'Ho Chi Minh City',
    salary: null,
    salaryCurrency: null,
    notes: null,
    statusUpdatedAt: null,
    createdAt: '2026-11-28T09:00:00+07:00',
    updatedAt: '2026-11-28T09:00:00+07:00',
  },
  {
    id: 4,
    companyName: 'Orion Software',
    jobTitle: 'Junior Developer',
    platform: 'ITVIEC',
    platformOtherName: null,
    jobUrl: 'https://example.com/jobs/456',
    appliedDate: '2026-12-01',
    status: 'IN_PROGRESS',
    location: 'Da Nang',
    salary: 800,
    salaryCurrency: 'USD',
    notes: 'Waiting for the second round.',
    statusUpdatedAt: null,
    createdAt: '2026-12-01T09:00:00+07:00',
    updatedAt: '2026-12-01T09:00:00+07:00',
  },
  {
    id: 5,
    companyName: 'Bluewave',
    jobTitle: 'QA Intern',
    platform: 'LINKEDIN',
    platformOtherName: null,
    jobUrl: null,
    appliedDate: '2026-11-20',
    status: 'OFFER',
    location: 'Ho Chi Minh City',
    salary: 12000000,
    salaryCurrency: 'VND',
    notes: 'Offer received, reply by 15 Dec.',
    statusUpdatedAt: null,
    createdAt: '2026-11-20T09:00:00+07:00',
    updatedAt: '2026-11-20T09:00:00+07:00',
  },
];

const read = () => JSON.parse(localStorage.getItem(KEY)) ?? structuredClone(seed);
const write = (records) => localStorage.setItem(KEY, JSON.stringify(records));

// Used by the sample workspace (shared/dev/sampleWorkspace.js) to put a whole
// job search in the store at once.
export function replaceMockApplications(records) {
  write(records);
}

function findIndex(records, id) {
  const index = records.findIndex((record) => record.id === Number(id));
  if (index === -1) throw new ApiError(404, 'NOT_FOUND', { message: 'Application not found' });
  return index;
}

function checkOption(body, field, options) {
  if (!(field in body) || options.some(({ value }) => value === body[field])) return;
  throw new ApiError(400, 'VALIDATION_ERROR', {
    errors: [{ field, message: `Select a valid ${field}.` }],
  });
}


function list(query) {
  const keyword = normalizeKeyword(
    query.get('keyword') ?? ''
  );

  const status = query.get('status');
  const platform = query.get('platform');
  const appliedFrom = query.get('appliedFrom') ?? '';
  const appliedTo = query.get('appliedTo') ?? '';
  const page = Number(query.get('page') ?? 1);
  const pageSize = Number(query.get('pageSize') ?? 10);

  const errors = Object.entries(validateFilters({ appliedFrom, appliedTo }))
    .map(([field, message]) => ({ field, message }));

  // Validate query parameters.
  if (keyword.length > MAX_KEYWORD_LENGTH) {
    errors.push({
      field: 'keyword',
      message: 'Search keyword must not exceed 100 characters.',
    });
  }

  if (
    status !== null &&
    !STATUSES.some(({ value }) => value === status)
  ) {
    errors.push({
      field: 'status',
      message: 'Select a valid status.',
    });
  }

  // CDK-111. The API takes one of the four enum values; OTHER stands for every
  // custom platform, which is already how a record stores one.
  if (
    platform !== null &&
    !PLATFORMS.some(({ value }) => value === platform)
  ) {
    errors.push({
      field: 'platform',
      message: 'Select a valid platform.',
    });
  }

  if (!Number.isInteger(page) || page < 1) {
    errors.push({
      field: 'page',
      message: 'Page must be a positive integer.',
    });
  }

  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 50
  ) {
    errors.push({
      field: 'pageSize',
      message: 'Page size must be between 1 and 50.',
    });
  }

  if (errors.length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', {
      message: 'Some fields are invalid',
      errors,
    });
  }

  const searchTerm = keyword.toLowerCase();

  // Search and filter before pagination.
  const records = read()
    .filter((application) => {
      const matchesKeyword =
        !searchTerm ||
        application.companyName
          .toLowerCase()
          .includes(searchTerm) ||
        application.jobTitle
          .toLowerCase()
          .includes(searchTerm);

      const matchesStatus =
        !status || application.status === status;

      const matchesPlatform =
        !platform || application.platform === platform;

      return matchesKeyword && matchesStatus && matchesPlatform &&
        (!appliedFrom || application.appliedDate >= appliedFrom) &&
        (!appliedTo || application.appliedDate <= appliedTo);
    })
    .sort(
      (a, b) =>
        b.appliedDate.localeCompare(a.appliedDate) ||
        new Date(b.createdAt) - new Date(a.createdAt)
    );

  const start = (page - 1) * pageSize;

  return {
    items: records.slice(start, start + pageSize),
    page,
    pageSize,
    total: records.length,
  };
}

// Status timeline dates (contract: MilestoneDate).
// The real backend owns this rule; the mock copies it so local development
// behaves the same. Moving to a stage sets its date to today, replacing an
// older one. A date sent in the same request wins, and nothing is set for
// APPLIED or REJECTED.
const MILESTONE_OF_STATUS = {
  IN_PROGRESS: 'inProgressDate',
  INTERVIEW: 'interviewDate',
  OFFER: 'offerDate',
};

function withStageDate(previous, body, today) {
  const field = MILESTONE_OF_STATUS[body.status];
  if (!field || body.status === previous?.status) return body;
  if (body[field] != null) return body;
  return { ...body, [field]: today };
}

// Same arguments and result as `request` in client.js.
export async function mockRequest(method, path, body = {}) {
  await new Promise((resolve) => setTimeout(resolve, 150));
  const { pathname, searchParams } = new URL(path, 'http://mock');
  const id = pathname.split('/')[2];
  checkOption(body, 'platform', PLATFORMS);
  checkOption(body, 'status', STATUSES);

  if (method === 'GET' && !id) return list(searchParams);

  const records = read();
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  if (method === 'POST') {
    const filled = withStageDate(null, body, today);
    // Creating a record is not a status change: statusUpdatedAt stays null and
    // the inactivity clock counts from appliedDate (contract: Application).
    const record = { ...filled, id: Date.now(), statusUpdatedAt: null, createdAt: now, updatedAt: now };
    write([...records, record]);
    return record;
  }

  const index = findIndex(records, id);
  if (method === 'PATCH') {
    const filled = withStageDate(records[index], body, today);
    // statusUpdatedAt moves on a real status change only, never when another
    // field is edited: it is what inactivity warnings and the Awaiting filter
    // count from, so editing the notes must not reset the clock.
    const statusChanged = body.status !== undefined && body.status !== records[index].status;
    records[index] = {
      ...records[index],
      ...filled,
      ...(statusChanged && { statusUpdatedAt: now }),
      updatedAt: now,
    };
    write(records);
  }
  if (method === 'DELETE') {
    records.splice(index, 1);
    write(records);
    return null;
  }
  return records[index];
}
