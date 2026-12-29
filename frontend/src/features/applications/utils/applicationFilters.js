import { PLATFORMS, STATUSES } from '../constants';

export const MAX_KEYWORD_LENGTH = 100;

export const APPLICATIONS_PER_PAGE = 5;

export const INITIAL_FILTERS = {
  keyword: '',
  status: '',
  platform: '',
  appliedFrom: '',
  appliedTo: '',
};

// The Insights page links here with the cohort it was counting
// (AC-INS-13): ?status=, ?platform= or ?keyword=. Every value is checked
// against the contract's own enum, so a hand-typed or stale URL opens the
// unfiltered list instead of a filter the API would reject. A keyword is free
// text, so it is only trimmed and capped.
const inEnum = (options, value) => options.some((option) => option.value === value);

export function filtersFromSearch(params) {
  if (!params?.get) return { ...INITIAL_FILTERS };

  const status = params.get('status') ?? '';
  const platform = params.get('platform') ?? '';
  const keyword = normalizeKeyword(params.get('keyword') ?? '');

  return {
    ...INITIAL_FILTERS,
    status: inEnum(STATUSES, status) ? status : '',
    platform: inEnum(PLATFORMS, platform) ? platform : '',
    keyword: keyword.slice(0, MAX_KEYWORD_LENGTH),
  };
}

// Normalize keyword before sending it to the API.
export function normalizeKeyword(keyword = '') {
  return keyword.trim();
}

// Check whether at least one filter is active.
export function hasActiveFilters(filters) {
  return Boolean(
    normalizeKeyword(filters.keyword) ||
    filters.status ||
    filters.platform ||
    filters.appliedFrom ||
    filters.appliedTo
  );
}

export function todayInVietnam() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function isValidDate(value, today) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= today;
}

export function validateFilters(filters) {
  const errors = {};
  if (normalizeKeyword(filters.keyword).length > MAX_KEYWORD_LENGTH) {
    errors.keyword = 'Search keyword must not exceed 100 characters.';
  }
  const today = todayInVietnam();
  const { appliedFrom = '', appliedTo = '' } = filters;
  if (appliedFrom !== '' && !isValidDate(appliedFrom, today)) {
    errors.appliedFrom = 'Applied From must be a valid YYYY-MM-DD date on or before today.';
  }
  if (appliedTo !== '' && !isValidDate(appliedTo, today)) {
    errors.appliedTo = 'Applied To must be a valid YYYY-MM-DD date on or before today.';
  }
  if (!errors.appliedFrom && !errors.appliedTo && appliedFrom && appliedTo && appliedFrom > appliedTo) {
    errors.appliedFrom = 'Applied From must be on or before Applied To.';
  }
  return errors;
}

// Paginate the filtered records for the table UI.
export function paginateApplications(
  applications,
  page = 1,
  pageSize = APPLICATIONS_PER_PAGE
) {
  const total = applications.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const currentPage = Math.min(
    Math.max(1, page),
    totalPages
  );

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, total);

  return {
    items: applications.slice(startIndex, endIndex),
    total,
    totalPages,
    currentPage,
    startRecord: total === 0 ? 0 : startIndex + 1,
    endRecord: endIndex,
  };
}
