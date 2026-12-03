import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { currentUser, login, logout, register, submitMentorResume, updateMentorProfile } from '../controllers/authController.js';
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

router.post('/register', authLimiter, resumeUpload, register);
router.post('/mentor-resume', authLimiter, resumeUpload, submitMentorResume);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', authenticate, currentUser);
router.put('/profile', authenticate, requireRole('mentor'), resumeUpload, updateMentorProfile);

export default router;