import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
import { getCoordinatorDashboard } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireAssignedCoordinator);

router.get('/dashboard', getCoordinatorDashboard);

export default router;