
export const MAX_KEYWORD_LENGTH = 100;

export const APPLICATIONS_PER_PAGE = 5;

export const INITIAL_FILTERS = {
  keyword: '',
  status: '',
  appliedFrom: '',
  appliedTo: '',
};

// Normalize keyword before sending it to the API.
export function normalizeKeyword(keyword = '') {
  return keyword.trim();
}

// Check whether at least one filter is active.
export function hasActiveFilters(filters) {
  return Boolean(
    normalizeKeyword(filters.keyword) ||
    filters.status ||
    filters.appliedFrom ||
    filters.appliedTo
  );
}

// Validate filter values.
export function validateFilters(filters) {
  const errors = {};

  if (normalizeKeyword(filters.keyword).length > MAX_KEYWORD_LENGTH) {
    errors.keyword = 'Search keyword must not exceed 100 characters.';
  }

  if (
    filters.appliedFrom &&
    filters.appliedTo &&
    filters.appliedFrom > filters.appliedTo
  ) {
    errors.appliedTo = 'Applied to must be on or after applied from.';
  }

  return errors;
}

// Temporary client-side date filtering.
// Date range parameters are not supported by the current API contract.
export function filterByDateRange(
  applications,
  appliedFrom = '',
  appliedTo = ''
) {
  return applications.filter((application) => {
    const date = application.appliedDate;

    if (appliedFrom && date < appliedFrom) {
      return false;
    }

    if (appliedTo && date > appliedTo) {
      return false;
    }

    return true;
  });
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
