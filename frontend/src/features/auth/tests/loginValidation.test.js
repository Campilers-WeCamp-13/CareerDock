import { describe, it, expect } from 'vitest';

import {
  normalizeLoginInput,
  validateLogin,
} from '../utils/loginValidation';

const validInput = {
  username: 'ngocminh',
  password: 'CareerDock#26',
};

describe('Login validation', () => {
  it('accepts valid login input', () => {
    expect(validateLogin(validInput)).toEqual({});
  });

  it.each([
    ['username', ''],
    ['username', '   '],
    ['password', ''],
  ])('rejects blank %s: "%s"', (field, value) => {
    const errors = validateLogin({
      ...validInput,
      [field]: value,
    });

    expect(errors[field]).toContain('required');
  });

  it('returns errors for both empty fields', () => {
    expect(
      validateLogin({
        username: '',
        password: '',
      })
    ).toEqual({
      username: 'Username is required.',
      password: 'Password is required.',
    });
  });

  it('does not apply registration password length rules', () => {
    expect(
      validateLogin({
        ...validInput,
        password: 'abc',
      })
    ).toEqual({});
  });
});

describe('Login normalization', () => {
  it('normalizes username without changing password', () => {
    expect(
      normalizeLoginInput({
        username: '  NGOCMINH  ',
        password: '  abc12345  ',
      })
    ).toEqual({
      username: 'ngocminh',
      password: '  abc12345  ',
    });
  });

  it('does not mutate the original input', () => {
    const input = {
      username: '  NGOCMINH  ',
      password: '  abc12345  ',
    };

    const original = { ...input };

    normalizeLoginInput(input);

    expect(input).toEqual(original);
  });
});