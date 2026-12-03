import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { currentUser, login, logout, register, submitMentorResume } from '../controllers/authController.js';
import authenticate from '../middleware/authenticate.js';
import resumeUpload from '../middleware/resumeUpload.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
<<<<<<< HEAD
  limit: 10,
=======
  limit: 50,
>>>>>>> origin/main
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

router.post('/register', authLimiter, resumeUpload, register);
router.post('/mentor-resume', authLimiter, resumeUpload, submitMentorResume);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', authenticate, currentUser);

<<<<<<< HEAD
export default router;
=======
export default router;
>>>>>>> origin/main
