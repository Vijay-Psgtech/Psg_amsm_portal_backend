import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import User from '../models/User.js';
import {
  getMentorDashboard,
  recordMenteeSession,
  updateMenteeProgress,
  updateMentorRequest,
} from '../controllers/mentorController.js';

const router = Router();

async function requireApprovedMentor(req, res, next) {
  try {
    const mentor = await User.findOne({ _id: req.auth.userId, role: 'mentor' })
      .select('profile')
      .lean();
    if (mentor?.profile?.approvalStatus !== 'approved') {
      return res.status(403).json({ message: 'Your mentor profile is awaiting principal approval.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'mentor') {
    return res.status(403).json({ message: 'A mentor account is required.' });
  }
  return next();
}, requireApprovedMentor);

router.get('/dashboard', getMentorDashboard);
router.patch('/requests/:requestId', updateMentorRequest);
router.patch('/mentees/:menteeId/progress', updateMenteeProgress);
router.patch('/mentees/:menteeId/session', recordMenteeSession);

export default router;
