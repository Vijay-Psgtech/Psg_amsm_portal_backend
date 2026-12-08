import ProfileValidationMode from '../models/ProfileValidationMode.js';

const SETTING_ID = 'profile-validation-mode';

export async function getProfileValidationMode() {
  const setting = await ProfileValidationMode.findById(SETTING_ID).lean();
  return setting?.mode || 'updated';
}

export async function setProfileValidationMode(mode) {
  const setting = await ProfileValidationMode.findByIdAndUpdate(
    SETTING_ID,
    { $set: { mode } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  return setting.mode;
}
