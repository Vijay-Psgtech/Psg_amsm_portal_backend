const isValidEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export function validateAdminProfileInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!name || name.length > 120) return { error: 'Enter a name of 1 to 120 characters.' };
  if (!isValidEmail(email)) return { error: 'Enter a valid email address.' };
  return { value: { name, email } };
}

export function validateAdminPasswordInput(body) {
  const { currentPassword, newPassword, confirmPassword } = body || {};
  if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72) {
    return { error: 'Enter your current password.' };
  }
  if (
    typeof newPassword !== 'string'
    || Buffer.byteLength(newPassword, 'utf8') < 12
    || Buffer.byteLength(newPassword, 'utf8') > 72
  ) {
    return { error: 'New password must be at least 12 bytes and no more than 72 bytes.' };
  }
  if (typeof confirmPassword !== 'string' || newPassword !== confirmPassword) {
    return { error: 'The new passwords do not match.' };
  }
  if (newPassword === currentPassword) {
    return { error: 'Choose a password different from your current password.' };
  }
  return { value: { currentPassword, newPassword } };
}
