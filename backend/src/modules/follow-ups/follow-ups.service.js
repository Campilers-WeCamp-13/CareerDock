const crypto = require('crypto');
const prisma = require('../../shared/config/prisma');
const AppError = require('../../shared/utils/AppError');
const {
  getTodayInVietnam,
  parseCalendarDate,
  formatDateOnly,
  isFollowUpOverdue,
} = require('../../shared/utils/date');

const APPLICATION_SUMMARY_SELECT = {
  id: true,
  companyName: true,
  jobTitle: true,
};

function formatTimeOnly(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(11, 16);
  }
  if (typeof value === 'string') {
    return value.slice(0, 5);
  }
  return null;
}

/**
 * Map a Prisma FollowUp row (with application summary) into the API contract JSON shape.
 */
function formatFollowUp(row) {
  const dueDate = formatDateOnly(row.dueDate);
  return {
    id: row.id,
    applicationId: row.applicationId,
    application: row.application
      ? {
          id: row.application.id,
          companyName: row.application.companyName,
          jobTitle: row.application.jobTitle,
        }
      : undefined,
    title: row.title,
    description: row.description,
    dueDate,
    dueTime: formatTimeOnly(row.dueTime),
    reminderMinutes: row.reminderMinutes ?? 1440,
    status: row.status,
    overdue: isFollowUpOverdue(row.status, dueDate),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Verify that an application exists and belongs to the authenticated user.
 */
async function ensureOwnedApplication(db, userId, applicationId) {
  const application = await db.application.findFirst({
    where: { id: applicationId, userId },
    select: APPLICATION_SUMMARY_SELECT,
  });

  if (!application) {
    throw new AppError(404, 'NOT_FOUND', 'Application not found');
  }

  return application;
}

function isUniqueViolation(err) {
  return Boolean(err && (err.code === 'P2002' || err.cause?.code === '23505'));
}

function hashCreateRequest(input) {
  const canonical = JSON.stringify({
    applicationId: input.applicationId,
    title: input.title,
    description: input.description ?? null,
    dueDate: formatDateOnly(input.dueDate),
    dueTime: formatTimeOnly(input.dueTime),
    reminderMinutes: input.reminderMinutes ?? 1440,
    status: input.status ?? 'PENDING',
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function resolveExistingIdempotencyRecord(userId, idempotencyKey, requestHash) {
  const existing = await prisma.followUpIdempotencyKey.findUnique({
    where: {
      userId_key: { userId, key: idempotencyKey },
    },
  });

  if (!existing) {
    return null;
  }

  if (existing.requestHash !== requestHash) {
    throw new AppError(
      409,
      'IDEMPOTENCY_CONFLICT',
      'Idempotency-Key was already used with a different request payload'
    );
  }

  if (existing.followUpId === null) {
    throw new AppError(
      404,
      'NOT_FOUND',
      'The follow-up created by this Idempotency-Key no longer exists'
    );
  }

  const followUp = await prisma.followUp.findFirst({
    where: { id: existing.followUpId, application: { userId } },
    include: {
      application: { select: APPLICATION_SUMMARY_SELECT },
    },
  });

  if (!followUp) {
    throw new AppError(
      404,
      'NOT_FOUND',
      'The follow-up created by this Idempotency-Key no longer exists'
    );
  }

  return formatFollowUp(followUp);
}

/**
 * Create a follow-up task linked to an application owned by userId.
 * When `idempotencyKey` is supplied, duplicate retries return the original record (BR-CF-21).
 */
async function createFollowUp(userId, input, idempotencyKey) {
  const data = {
    applicationId: input.applicationId,
    title: input.title,
    description: input.description ?? null,
    dueDate: input.dueDate,
    dueTime: input.dueTime ?? null,
    reminderMinutes: input.reminderMinutes ?? 1440,
    status: input.status,
  };

  if (!idempotencyKey) {
    await ensureOwnedApplication(prisma, userId, input.applicationId);

    const row = await prisma.followUp.create({
      data,
      include: {
        application: { select: APPLICATION_SUMMARY_SELECT },
      },
    });

    return formatFollowUp(row);
  }

  const requestHash = hashCreateRequest(data);
  const existing = await resolveExistingIdempotencyRecord(userId, idempotencyKey, requestHash);
  if (existing) {
    return existing;
  }

  try {
    const row = await prisma.$transaction(async (tx) => {
      await ensureOwnedApplication(tx, userId, input.applicationId);

      const created = await tx.followUp.create({
        data,
        include: {
          application: { select: APPLICATION_SUMMARY_SELECT },
        },
      });

      await tx.followUpIdempotencyKey.create({
        data: {
          userId,
          key: idempotencyKey,
          requestHash,
          followUpId: created.id,
        },
      });

      return created;
    });

    return formatFollowUp(row);
  } catch (err) {
    if (isUniqueViolation(err)) {
      const winner = await resolveExistingIdempotencyRecord(userId, idempotencyKey, requestHash);
      if (winner) {
        return winner;
      }
    }
    throw err;
  }
}

/**
 * List all follow-up tasks owned by userId with combined AND filters, sorted by dueDate asc, id asc.
 */
async function listFollowUps(userId, { keyword, status, applicationId, from, to, overdue }) {
  const andConditions = [{ application: { userId } }];

  if (status) {
    andConditions.push({ status });
  }

  if (applicationId) {
    andConditions.push({ applicationId });
  }

  if (from) {
    andConditions.push({ dueDate: { gte: from } });
  }

  if (to) {
    andConditions.push({ dueDate: { lte: to } });
  }

  if (overdue) {
    const todayDate = parseCalendarDate(getTodayInVietnam());
    andConditions.push({ status: 'PENDING', dueDate: { lt: todayDate } });
  }

  if (keyword) {
    andConditions.push({
      OR: [
        { title: { contains: keyword, mode: 'insensitive' } },
        { description: { contains: keyword, mode: 'insensitive' } },
        { application: { companyName: { contains: keyword, mode: 'insensitive' } } },
        { application: { jobTitle: { contains: keyword, mode: 'insensitive' } } },
      ],
    });
  }

  const rows = await prisma.followUp.findMany({
    where: { AND: andConditions },
    orderBy: [{ dueDate: 'asc' }, { dueTime: 'asc' }, { id: 'asc' }],
    include: {
      application: { select: APPLICATION_SUMMARY_SELECT },
    },
  });

  return {
    items: rows.map(formatFollowUp),
  };
}

/**
 * Compute follow-up summary counts (open, overdue, inPeriod, completed) for userId.
 */
async function getFollowUpSummary(userId, { from, to }) {
  const todayDate = parseCalendarDate(getTodayInVietnam());
  const baseWhere = { application: { userId } };

  const inPeriodWhere = { ...baseWhere };
  if (from || to) {
    inPeriodWhere.dueDate = {};
    if (from) inPeriodWhere.dueDate.gte = from;
    if (to) inPeriodWhere.dueDate.lte = to;
  }

  const [open, overdue, inPeriod, completed] = await Promise.all([
    prisma.followUp.count({
      where: { ...baseWhere, status: 'PENDING' },
    }),
    prisma.followUp.count({
      where: { ...baseWhere, status: 'PENDING', dueDate: { lt: todayDate } },
    }),
    prisma.followUp.count({
      where: inPeriodWhere,
    }),
    prisma.followUp.count({
      where: { ...baseWhere, status: 'COMPLETED' },
    }),
  ]);

  return {
    open,
    overdue,
    inPeriod,
    completed,
  };
}

/**
 * Retrieve a single follow-up owned by userId (via its application).
 */
async function getFollowUpById(userId, followUpId) {
  const row = await prisma.followUp.findFirst({
    where: { id: followUpId, application: { userId } },
    include: {
      application: { select: APPLICATION_SUMMARY_SELECT },
    },
  });

  if (!row) {
    throw new AppError(404, 'NOT_FOUND', 'Follow-up not found');
  }

  return formatFollowUp(row);
}

/**
 * Update a follow-up owned by userId, verifying new application ownership if applicationId changes.
 */
async function updateFollowUp(userId, followUpId, input) {
  const row = await prisma.$transaction(async (tx) => {
    const current = await tx.followUp.findFirst({
      where: { id: followUpId, application: { userId } },
    });

    if (!current) {
      throw new AppError(404, 'NOT_FOUND', 'Follow-up not found');
    }

    if (input.applicationId !== undefined && input.applicationId !== current.applicationId) {
      await ensureOwnedApplication(tx, userId, input.applicationId);
    }

    return tx.followUp.update({
      where: { id: followUpId },
      data: input,
      include: {
        application: { select: APPLICATION_SUMMARY_SELECT },
      },
    });
  });

  return formatFollowUp(row);
}

/**
 * Permanently delete a follow-up owned by userId (404 NOT_FOUND otherwise).
 */
async function deleteFollowUp(userId, followUpId) {
  const result = await prisma.followUp.deleteMany({
    where: { id: followUpId, application: { userId } },
  });

  if (result.count === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Follow-up not found');
  }
}

module.exports = {
  formatFollowUp,
  createFollowUp,
  listFollowUps,
  getFollowUpSummary,
  getFollowUpById,
  updateFollowUp,
  deleteFollowUp,
};
