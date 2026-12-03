import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireApprovedMentor from '../middleware/requireApprovedMentor.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import {
  getMentorDashboard,
  recordMenteeSession,
  updateMenteeProgress,
  updateMentorRequest,
} from '../controllers/mentorController.js';

const router = Router();

router.use(
  authenticate,
  requireRole(USER_ROLES.MENTOR, 'A mentor account is required.'),
  requireApprovedMentor
);

router.get('/dashboard', getMentorDashboard);
router.patch('/requests/:requestId', updateMentorRequest);
router.patch('/mentees/:menteeId/progress', updateMenteeProgress);
router.patch('/mentees/:menteeId/session', recordMenteeSession);

export default router;
