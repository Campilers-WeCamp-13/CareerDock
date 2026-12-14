import { describe, it, expect } from 'vitest';

import {
  normalizeRegistrationInput,
  validateRegistration,
} from '../utils/registrationValidation';

const validInput = {
  fullName: 'Ngoc Minh',
  username: 'ngocminh',
  password: 'CareerDock#26',
};

describe('Registration validation', () => {
  it('accepts valid registration input', () => {
    const errors = validateRegistration(validInput);

    expect(errors).toEqual({});
  });

  it('rejects an empty username', () => {
    const errors = validateRegistration({
      ...validInput,
      username: '',
    });

    expect(errors.username).toBe('Username is required.');
  });

  it('rejects an invalid username format', () => {
    const errors = validateRegistration({
      ...validInput,
      username: 'minh@123',
    });

    expect(errors.username).toBe(
      'Username can only contain letters, numbers and underscores.'
    );
  });
});

describe('Registration normalization', () => {
  it('normalizes name and username without changing password', () => {
    const result = normalizeRegistrationInput({
      fullName: '  Ngoc Minh  ',
      username: '  NGOCMINH  ',
      password: '  abc12345  ',
    });

    expect(result).toEqual({
      fullName: 'Ngoc Minh',
      username: 'ngocminh',
      password: '  abc12345  ',
    });
  });
});

describe('Registration boundary validation', () => {
  it.each([
    ['fullName', 1, false],
    ['fullName', 2, true],
    ['fullName', 100, true],
    ['fullName', 101, false],

    ['username', 2, false],
    ['username', 3, true],
    ['username', 30, true],
    ['username', 31, false],

    ['password', 7, false],
    ['password', 8, true],
    ['password', 72, true],
    ['password', 73, false],
  ])(
    '%s with %i characters should be valid: %s',
    (field, length, isValid) => {
      const input = {
        ...validInput,
        [field]: 'a'.repeat(length),
      };

      const errors = validateRegistration(input);

      expect(!errors[field]).toBe(isValid);
    }
  );
});
describe('Registration edge cases', () => {
  it.each([
    ['fullName', ''],
    ['fullName', '   '],
    ['username', '   '],
    ['password', ''],
  ])('rejects blank %s: "%s"', (field, value) => {
    const errors = validateRegistration({
      ...validInput,
      [field]: value,
    });

    expect(errors[field]).toContain('required');
  });

  it.each([
    'minh ngoc',
    'minh-ngoc',
    'minh.ngoc',
    'ngọcminh',
    'minh😊',
  ])('rejects invalid username "%s"', (username) => {
    const errors = validateRegistration({
      ...validInput,
      username,
    });

    expect(errors.username).toBe(
      'Username can only contain letters, numbers and underscores.'
    );
  });

  it.each([
    ['username', 'MINH_123'],
    ['username', '  minh123  '],
    ['fullName', 'Nguyễn Ngọc Minh'],
    ['password', '  abc12345  '],
  ])('accepts valid %s: "%s"', (field, value) => {
    const errors = validateRegistration({
      ...validInput,
      [field]: value,
    });

    expect(errors).toEqual({});
  });

  it('returns errors for all empty fields', () => {
    const errors = validateRegistration({
      fullName: '',
      username: '',
      password: '',
    });

    expect(errors).toEqual({
      fullName: 'Full name is required.',
      username: 'Username is required.',
      password: 'Password is required.',
    });
  });

  it('does not mutate the original input', () => {
    const input = {
      fullName: '  Ngoc Minh  ',
      username: '  MINH123  ',
      password: '  abc12345  ',
    };

    const original = { ...input };

    normalizeRegistrationInput(input);

    expect(input).toEqual(original);
  });
});