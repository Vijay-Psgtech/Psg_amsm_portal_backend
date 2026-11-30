import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import { createMentorRequest, getStudentDashboard, withdrawMentorRequest } from '../controllers/studentController.js';

const router = Router();

router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'mentee') {
    return res.status(403).json({ message: 'A student account is required.' });
  }
  return next();
});

router.get('/dashboard', getStudentDashboard);
router.post('/requests', createMentorRequest);
router.patch('/requests/:requestId/withdraw', withdrawMentorRequest);

export default router;
