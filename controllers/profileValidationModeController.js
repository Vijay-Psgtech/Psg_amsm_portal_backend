import { getProfileValidationMode, setProfileValidationMode } from '../services/profileValidationMode.js';

export async function readProfileValidationMode(_req, res, next) {
  try {
    return res.json({ mode: await getProfileValidationMode() });
  } catch (error) {
    return next(error);
  }
}

export async function updateProfileValidationMode(req, res, next) {
  try {
    const { mode } = req.body || {};
    if (!['legacy', 'updated'].includes(mode)) {
      return res.status(400).json({ message: 'Choose the legacy or updated profile validation mode.' });
    }
    return res.json({ mode: await setProfileValidationMode(mode) });
  } catch (error) {
    return next(error);
  }
}
