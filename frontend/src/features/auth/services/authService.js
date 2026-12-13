
import { request } from '../../../shared/api/client';
import { mockAuthRequest } from './mockAuthServer';

const send =
  import.meta.env.VITE_USE_MOCK === 'false'
    ? request
    : mockAuthRequest;

export function register(values) {
  return send('POST', '/auth/register', values);
}

export function login(values) {
  return send('POST', '/auth/login', values);
}

export function getCurrentUser() {
  return send('GET', '/auth/me');
}
