import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  completePasswordReset,
  requestPasswordReset,
  verifyPasswordResetOtp,
} from '../controllers/passwordResetController.js';
import { currentUser, login, logout, register, submitMentorResume, updateProfile } from '../controllers/authController.js';
import { readProfileValidationMode } from '../controllers/profileValidationModeController.js';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';
import resumeUpload from '../middleware/resumeUpload.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many password reset requests. Please wait and try again.' }),
});
const passwordResetVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many verification attempts. Please wait and try again.' }),
});

router.post('/register', authLimiter, resumeUpload, register);
router.post('/mentor-resume', authLimiter, resumeUpload, submitMentorResume);
router.post('/login', authLimiter, login);
router.get('/profile-validation-mode', readProfileValidationMode);
router.post('/password-reset/request', passwordResetRequestLimiter, requestPasswordReset);
router.post('/password-reset/verify', passwordResetVerificationLimiter, verifyPasswordResetOtp);
router.post('/password-reset/complete', passwordResetVerificationLimiter, completePasswordReset);
router.post('/logout', logout);
router.get('/me', authenticate, currentUser);
router.put('/profile', authenticate, requireRole(['mentor', 'mentee', 'coordinator']), resumeUpload, updateProfile);

export default router;