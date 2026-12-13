
// Application endpoints from docs/openapi.yaml.
import { request } from '../../../shared/api/client';
import { mockRequest } from './mockServer';
import { normalizeKeyword } from '../utils/applicationFilters';

// The backend is not ready, so the mock is the default.
// Set VITE_USE_MOCK=false to call the real API.
const send =
  import.meta.env.VITE_USE_MOCK === 'false'
    ? request
    : mockRequest;

const PAGE_SIZE = 50;

// Retrieve all applications matching the search and status filters.
// Keep API pagination separate from table UI pagination.
export async function listApplications({
  keyword = '',
  status = '',
} = {}) {
  const all = [];
  const normalizedKeyword = normalizeKeyword(keyword);

  for (let page = 1; ; page += 1) {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });

    if (normalizedKeyword) {
      params.set('keyword', normalizedKeyword);
    }

    if (status) {
      params.set('status', status);
    }

    const { items, total } = await send(
      'GET',
      `/applications?${params.toString()}`
    );

    all.push(...items);

    if (items.length === 0 || all.length >= total) {
      return all;
    }
  }
}

export const getApplication = (id) =>
  send('GET', `/applications/${id}`);

export const createApplication = (payload) =>
  send('POST', '/applications', payload);

// Only the fields in changes are updated.
export const updateApplication = (id, changes) =>
  send('PATCH', `/applications/${id}`, changes);

export const deleteApplication = (id) =>
  send('DELETE', `/applications/${id}`);
