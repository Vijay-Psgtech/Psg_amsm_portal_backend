import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
<<<<<<< HEAD
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main
import { createMentorRequest, getStudentDashboard, withdrawMentorRequest } from '../controllers/studentController.js';

const router = Router();

<<<<<<< HEAD
router.use(authenticate, requireRole(USER_ROLES.MENTEE, 'A student account is required.'));
=======
router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'mentee') {
    return res.status(403).json({ message: 'A student account is required.' });
  }
  return next();
});
>>>>>>> origin/main

router.get('/dashboard', getStudentDashboard);
router.post('/requests', createMentorRequest);
router.patch('/requests/:requestId/withdraw', withdrawMentorRequest);

export default router;
