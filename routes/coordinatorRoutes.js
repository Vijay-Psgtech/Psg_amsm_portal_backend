import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import { getCoordinatorDashboard } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireRole(USER_ROLES.COORDINATOR, 'A program coordinator account is required.'));

router.get('/dashboard', getCoordinatorDashboard);

export default router;
