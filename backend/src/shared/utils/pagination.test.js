import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const {
  parsePositiveInt,
  parsePagination,
  formatPaginatedResponse,
} = require('./pagination');

describe('pagination utils', () => {
  it('returns default pagination values when query is empty', () => {
    expect(parsePagination({})).toEqual({
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
      errors: [],
    });
  });

  it('computes skip and take for custom page and pageSize', () => {
    expect(parsePagination({ page: '3', pageSize: '20' })).toEqual({
      page: 3,
      pageSize: 20,
      skip: 40,
      take: 20,
      errors: [],
    });
  });

  it('collects field errors when page or pageSize are invalid', () => {
    const result = parsePagination({ page: '0', pageSize: '100' }, { maxPageSize: 50 });

    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].field).toBe('page');
    expect(result.errors[1].field).toBe('pageSize');
  });

  it('parses required positive integer id without default', () => {
    expect(parsePositiveInt('7', 'id')).toEqual({ value: 7 });
    expect(parsePositiveInt('abc', 'id').error.field).toBe('id');
  });

  it('formats standard paginated response shape', () => {
    expect(formatPaginatedResponse([{ id: 1 }], { page: 2, pageSize: 10, total: 11 })).toEqual({
      items: [{ id: 1 }],
      page: 2,
      pageSize: 10,
      total: 11,
    });
  });
});
