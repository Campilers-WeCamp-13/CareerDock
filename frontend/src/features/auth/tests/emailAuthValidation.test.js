import { describe, expect, it } from 'vitest';
import {
  normalizeEmail, normalizeEmailRegistration, validateEmail,
  validateEmailLogin, validateEmailRegistration, validateNewPassword,
  validateVerificationCode,
} from '../utils/emailAuthValidation';
import { getUserIdentity } from '../utils/userIdentity';
import { getInterviewScope } from '../../interviews/services/interviewService';

describe('Email auth foundation', () => {
  it('normalizes identity, not password', () => {
    expect(normalizeEmailRegistration({
      fullName: ' Test User ', email: ' USER@Example.com ', password: ' Test123! ',
    })).toEqual({ fullName: 'Test User', email: 'user@example.com', password: ' Test123! ' });
    expect(normalizeEmail(' TEST@Example.com ')).toBe('test@example.com');
  });

  it.each(['bad', 'a@b', 'a b@example.com', 'a@@example.com', 'a@.com',
    'a'.repeat(250) + '@example.com'])('rejects invalid email %s', email => {
    expect(validateEmail(email)).toBe('Enter a valid email address.');
  });
  it('requires email', () => expect(validateEmail(' ')).toBe('Please enter your email address.'));
  it.each(['a@example.com', 'a+b@sub.example.com'])('accepts email %s', email => {
    expect(validateEmail(email)).toBe('');
  });
  it.each(['abcdef12!', 'ABCDEF12!', 'Abcdefghi!', 'Abcdef12 ', 'Ab1!', 'A1!' + 'a'.repeat(70)])('rejects invalid password %s', password => expect(validateNewPassword(password)).not.toBe(''));
  it('accepts a compliant password', () => expect(validateNewPassword('CareerDock#26')).toBe(''));
  it.each(['', '12345', '1234567', '12a456', ' 123456'])('rejects invalid OTP %s', code => {
    expect(validateVerificationCode(code)).not.toBe('');
  });
  it('preserves leading zeros in OTP', () => expect(validateVerificationCode('001234')).toBe(''));
  it('validates registration and login independently', () => {
    expect(validateEmailRegistration({ fullName: 'Test User', email: 'a@example.com', password: 'CareerDock#26' })).toEqual({});
    expect(validateEmailRegistration({ fullName: '', email: '', password: '' })).toHaveProperty('fullName');
    expect(validateEmailLogin({ email: 'a@example.com', password: 'old' })).toEqual({});
    expect(validateEmailLogin({ email: '', password: '' })).toMatchObject({ email: expect.any(String), password: expect.any(String) });
  });
  it('scopes interview data for real email users and keeps legacy mock scope', () => {
    expect(getUserIdentity({ email: ' A@Example.com ', username: 'legacy' })).toBe('a@example.com');
    expect(getInterviewScope({ id: 1, email: 'a@example.com' })).toBe(encodeURIComponent(JSON.stringify(['1', 'a@example.com'])));
    expect(getInterviewScope({ id: 1, username: 'legacy' })).toBe(encodeURIComponent(JSON.stringify(['1', 'legacy'])));
    expect(getInterviewScope({ id: 2, email: 'a@example.com' })).not.toBe(getInterviewScope({ id: 1, email: 'a@example.com' }));
    expect(() => getInterviewScope({ id: 1 })).toThrow('Interview user is required.');
  });
});
