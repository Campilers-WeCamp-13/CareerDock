import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');
const prisma = require('../../shared/config/prisma');
const { signAccessToken } = require('../../shared/utils/jwt');
const { validateNotificationSettingsBody } = require('./settings.validation');

const USER_ID = 42;
const URL = '/api/settings/notifications';
const SELECT = { inactivityThresholdDays: true, interviewEmailEnabled: true };
const THRESHOLD_ERROR = {
  field: 'inactivityThresholdDays',
  message: 'Enter a whole number between 1 and 365 days.',
};
const EMAIL_ERROR = {
  field: 'interviewEmailEnabled',
  message: 'Interview email setting must be true or false.',
};

function authHeader(userId = USER_ID) {
  return `Bearer ${signAccessToken(userId)}`;
}

function patchSettings(body) {
  return request(app).patch(URL).set('Authorization', authHeader()).send(body);
}

describe('validateNotificationSettingsBody', () => {
  it.each([1, 14, 365])('accepts threshold %s', (inactivityThresholdDays) => {
    expect(validateNotificationSettingsBody({ inactivityThresholdDays })).toEqual({
      inactivityThresholdDays,
    });
  });

  it.each([true, false])('accepts interviewEmailEnabled %s', (interviewEmailEnabled) => {
    expect(validateNotificationSettingsBody({ interviewEmailEnabled })).toEqual({
      interviewEmailEnabled,
    });
  });

  it('drops unknown fields', () => {
    expect(
      validateNotificationSettingsBody({ interviewEmailEnabled: false, userId: 99, email: 'x' })
    ).toEqual({ interviewEmailEnabled: false });
  });

  it.each([undefined, null, [], 'text', 5])('rejects non-object body %j', (body) => {
    expect(() => validateNotificationSettingsBody(body)).toThrowError(
      expect.objectContaining({ status: 400, code: 'VALIDATION_ERROR' })
    );
  });
});

describe('settings routes', () => {
  let findUnique;
  let update;

  beforeEach(() => {
    findUnique = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
    update = vi.spyOn(prisma.user, 'update').mockResolvedValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /api/settings/notifications', () => {
    it('returns 401 without a token', async () => {
      const res = await request(app).get(URL);

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
      expect(findUnique).not.toHaveBeenCalled();
    });

    it('returns the settings of the logged-in user', async () => {
      const settings = { inactivityThresholdDays: 14, interviewEmailEnabled: true };
      findUnique.mockResolvedValue(settings);

      const res = await request(app).get(URL).set('Authorization', authHeader());

      expect(res.status).toBe(200);
      expect(res.body).toEqual(settings);
      expect(findUnique).toHaveBeenCalledWith({ where: { id: USER_ID }, select: SELECT });
    });

    it('returns 404 when the user no longer exists', async () => {
      const res = await request(app).get(URL).set('Authorization', authHeader());

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /api/settings/notifications', () => {
    it('returns 401 without a token', async () => {
      const res = await request(app).patch(URL).send({ interviewEmailEnabled: false });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
      expect(update).not.toHaveBeenCalled();
    });

    it.each([
      [{ inactivityThresholdDays: 30 }],
      [{ interviewEmailEnabled: false }],
      [{ inactivityThresholdDays: 7, interviewEmailEnabled: false }],
    ])('updates only the sent fields %j and returns both settings', async (body) => {
      const saved = { inactivityThresholdDays: 14, interviewEmailEnabled: true, ...body };
      update.mockResolvedValue(saved);

      const res = await patchSettings(body);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(saved);
      expect(update).toHaveBeenCalledWith({ where: { id: USER_ID }, data: body, select: SELECT });
    });

    it('ignores a userId in the body and updates the token user', async () => {
      update.mockResolvedValue({ inactivityThresholdDays: 30, interviewEmailEnabled: true });

      const res = await patchSettings({ userId: 99, id: 99, inactivityThresholdDays: 30 });

      expect(res.status).toBe(200);
      expect(update).toHaveBeenCalledWith({
        where: { id: USER_ID },
        data: { inactivityThresholdDays: 30 },
        select: SELECT,
      });
    });

    it.each([0, -5, 14.5, 366, '', '14', null, true])(
      'returns 400 for threshold %j',
      async (inactivityThresholdDays) => {
        const res = await patchSettings({ inactivityThresholdDays });

        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(res.body.errors).toEqual([THRESHOLD_ERROR]);
        expect(update).not.toHaveBeenCalled();
      }
    );

    it.each(['true', 1, 0, null])(
      'returns 400 for interviewEmailEnabled %j',
      async (interviewEmailEnabled) => {
        const res = await patchSettings({ interviewEmailEnabled });

        expect(res.status).toBe(400);
        expect(res.body.errors).toEqual([EMAIL_ERROR]);
        expect(update).not.toHaveBeenCalled();
      }
    );

    it('saves nothing when one of the two fields is invalid', async () => {
      const res = await patchSettings({ inactivityThresholdDays: 366, interviewEmailEnabled: false });

      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual([THRESHOLD_ERROR]);
      expect(update).not.toHaveBeenCalled();
    });

    it.each([[{}], [{ userId: 99 }], [undefined]])(
      'returns 400 when no setting is sent (%j)',
      async (body) => {
        const res = await patchSettings(body);

        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
        expect(update).not.toHaveBeenCalled();
      }
    );

    it('returns 404 when the user no longer exists', async () => {
      update.mockRejectedValue({ code: 'P2025' });

      const res = await patchSettings({ interviewEmailEnabled: false });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('returns 500 on an unexpected database error', async () => {
      update.mockRejectedValue(new Error('connection lost'));

      const res = await patchSettings({ interviewEmailEnabled: false });

      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL_ERROR');
    });
  });
});
