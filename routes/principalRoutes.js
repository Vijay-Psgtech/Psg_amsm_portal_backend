import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import { getPrincipalDashboard, reviewMentor, viewMentorResume } from '../controllers/principalController.js';
import { updateProfileValidationMode } from '../controllers/profileValidationModeController.js';

const router = Router();

router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'principal') {
    return res.status(403).json({ message: 'A principal account is required.' });
  }
  return next();
});

router.get('/dashboard', getPrincipalDashboard);
router.patch('/profile-validation-mode', updateProfileValidationMode);
router.patch('/mentors/:mentorId/review', reviewMentor);
router.get('/mentors/:mentorId/resume', viewMentorResume);

export default router;