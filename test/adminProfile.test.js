import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAdminPasswordInput, validateAdminProfileInput } from '../utils/adminProfile.js';

test('normalizes and validates admin name and email', () => {
  assert.deepEqual(
    validateAdminProfileInput({ name: '  Portal Admin  ', email: ' ADMIN@EXAMPLE.COM ' }),
    { value: { name: 'Portal Admin', email: 'admin@example.com' } }
  );
  assert.match(validateAdminProfileInput({ name: '', email: 'invalid' }).error, /name/);
});

test('accepts a new admin password only when it matches and meets length limits', () => {
  assert.deepEqual(
    validateAdminPasswordInput({
      currentPassword: 'current-password',
      newPassword: 'new-password-123',
      confirmPassword: 'new-password-123',
    }),
    { value: { currentPassword: 'current-password', newPassword: 'new-password-123' } }
  );
  assert.match(validateAdminPasswordInput({
    currentPassword: 'current-password',
    newPassword: 'short',
    confirmPassword: 'short',
  }).error, /12 bytes/);
  assert.match(validateAdminPasswordInput({
    currentPassword: 'current-password',
    newPassword: 'different-password',
    confirmPassword: 'not-matching',
  }).error, /do not match/);
});
