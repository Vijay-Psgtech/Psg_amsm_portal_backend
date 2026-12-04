import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
import requireHod from '../middleware/requireHod.js';
import { getCoordinatorDashboard, reviewDepartmentMentor } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireAssignedCoordinator);

router.get('/dashboard', getCoordinatorDashboard);
router.patch('/mentors/:mentorId/review', requireHod, reviewDepartmentMentor);

export default router;