import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import { getPrincipalDashboard, reviewMentor, viewMentorResume } from '../controllers/principalController.js';

const router = Router();

router.use(authenticate, requireRole(USER_ROLES.PRINCIPAL, 'A principal account is required.'));

router.get('/dashboard', getPrincipalDashboard);
router.patch('/mentors/:mentorId/review', reviewMentor);
router.get('/mentors/:mentorId/resume', viewMentorResume);

export default router;
