import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
import requireHod from '../middleware/requireHod.js';
import {
  getCoordinatorDashboard,
  getDepartmentConversation,
  reviewDepartmentMentor,
} from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireAssignedCoordinator);

router.get('/dashboard', getCoordinatorDashboard);
router.get('/requests/:requestId/messages', getDepartmentConversation);
router.patch('/mentors/:mentorId/review', requireHod, reviewDepartmentMentor);
router.patch('/mentors/:mentorId/recommendation', requireHod, reviewDepartmentMentor);

export default router;