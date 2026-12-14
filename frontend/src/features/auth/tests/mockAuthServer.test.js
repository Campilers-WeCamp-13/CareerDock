import { describe, it, expect } from 'vitest';
import { mockAuthRequest } from '../services/mockAuthServer';

describe('Mock Authentication Server', () => {
  it('rejects duplicate usernames', async () => {
    const payload = {
      fullName: 'Ngoc Minh Test',
      username: 'duplicate_test',
      password: 'CareerDock123',
    };

    // First registration
    await mockAuthRequest(
      'POST',
      '/auth/register',
      payload
    );

    // Second registration with the same username
    await expect(
      mockAuthRequest(
        'POST',
        '/auth/register',
        payload
      )
    ).rejects.toMatchObject({
      status: 409,
      code: 'USERNAME_TAKEN',
    });
  });
});