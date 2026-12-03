import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import {
  cancelMentorSession,
  getMentorDashboard,
  recordMentorSession,
  recordMenteeProgress,
  respondToMentorRequest,
  saveMenteeAssessment,
  saveMentorFeedback,
  scheduleMentorSession,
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
router.put('/requests/:requestId/assessment', saveMenteeAssessment);
router.post('/sessions', recordMentorSession);
router.post('/sessions/schedule', scheduleMentorSession);
router.patch('/sessions/:sessionNumber/cancel', cancelMentorSession);
router.put('/sessions/feedback', saveMentorFeedback);
router.post('/problems', suggestIndustryProblem);

export default router;
