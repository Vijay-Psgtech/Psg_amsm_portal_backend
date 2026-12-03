import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import { createMentorRequest, getStudentDashboard, withdrawMentorRequest } from '../controllers/studentController.js';

const router = Router();

router.use(authenticate, requireRole(USER_ROLES.MENTEE, 'A student account is required.'));

router.get('/dashboard', getStudentDashboard);
router.post('/requests', createMentorRequest);
router.patch('/requests/:requestId/withdraw', withdrawMentorRequest);

export default router;
