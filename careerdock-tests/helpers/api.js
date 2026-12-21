// Small helper functions that many tests use.
// Keep them here, so each test file stays short and easy to read.

// Make a unique text, so each test run uses new usernames.
// Example: uniqueName('jen') -> 'jen_1734162000123_42'
function uniqueName(prefix) {
  const random = Math.floor(Math.random() * 1000);
  return `${prefix}_${Date.now()}_${random}`;
}

// Today's date in Vietnam time, as 'YYYY-MM-DD'.
// offsetDays = -1 gives yesterday, 1 gives tomorrow.
function dateInVietnam(offsetDays = 0) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

// Register a new user, log in, and return the user with its token.
async function createUser(request) {
  const username = uniqueName('qa');
  const password = 'Passw0rd!';

  const registerResponse = await request.post('/api/auth/register', {
    data: { fullName: 'QA Tester', username, password },
  });
  if (registerResponse.status() !== 201) {
    throw new Error(`Register failed: ${registerResponse.status()} ${await registerResponse.text()}`);
  }

  const loginResponse = await request.post('/api/auth/login', {
    data: { username, password },
  });
  const { accessToken } = await loginResponse.json();

  return {
    username,
    password,
    token: accessToken,
    // Send these headers on every protected request.
    headers: { Authorization: `Bearer ${accessToken}` },
  };
}

// A valid application body. Pass `changes` to replace some fields.
function validApplication(changes = {}) {
  return {
    companyName: 'Google',
    jobTitle: 'Automation Tester',
    platform: 'LINKEDIN',
    appliedDate: dateInVietnam(),
    ...changes,
  };
}

// Create one application for `user` and return the saved record.
async function createApplication(request, user, changes = {}) {
  const response = await request.post('/api/applications', {
    headers: user.headers,
    data: validApplication(changes),
  });
  if (response.status() !== 201) {
    throw new Error(`Create failed: ${response.status()} ${await response.text()}`);
  }
  return response.json();
}

// Return the list of field names in a VALIDATION_ERROR body.
// Example: { errors: [{ field: 'jobUrl', ... }] } -> ['jobUrl']
function errorFields(body) {
  return (body.errors || []).map((error) => error.field);
}

module.exports = {
  uniqueName,
  dateInVietnam,
  createUser,
  validApplication,
  createApplication,
  errorFields,
};
