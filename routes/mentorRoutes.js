import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import {
  getMentorDashboard,
  recordMentorSession,
  recordMenteeProgress,
  respondToMentorRequest,
  saveMentorFeedback,
  suggestIndustryProblem,
} from '../controllers/mentorController.js';

const router = Router();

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

export default router;
