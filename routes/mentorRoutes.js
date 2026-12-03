import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
<<<<<<< HEAD
import requireApprovedMentor from '../middleware/requireApprovedMentor.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import {
  getMentorDashboard,
  recordMenteeSession,
  updateMenteeProgress,
  updateMentorRequest,
=======
import {
  getMentorDashboard,
  recordMentorSession,
  recordMenteeProgress,
  respondToMentorRequest,
  saveMentorFeedback,
  suggestIndustryProblem,
>>>>>>> origin/main
} from '../controllers/mentorController.js';

const router = Router();

<<<<<<< HEAD
router.use(
  authenticate,
  requireRole(USER_ROLES.MENTOR, 'A mentor account is required.'),
  requireApprovedMentor
);

router.get('/dashboard', getMentorDashboard);
router.patch('/requests/:requestId', updateMentorRequest);
router.patch('/mentees/:menteeId/progress', updateMenteeProgress);
router.patch('/mentees/:menteeId/session', recordMenteeSession);
=======
router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'mentor') {
    return res.status(403).json({ message: 'A mentor account is required.' });
  }
  return next();
});

router.get('/dashboard', getMentorDashboard);
router.patch('/requests/:requestId', respondToMentorRequest);
router.patch('/requests/:requestId/progress', recordMenteeProgress);
router.post('/sessions', recordMentorSession);
router.put('/sessions/feedback', saveMentorFeedback);
router.post('/problems', suggestIndustryProblem);
>>>>>>> origin/main

export default router;
