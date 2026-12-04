import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
import { getCoordinatorDashboard, reviewDepartmentMentor } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireAssignedCoordinator);

router.get('/dashboard', getCoordinatorDashboard);
router.patch('/mentors/:mentorId/recommendation', reviewDepartmentMentor);

export default router;