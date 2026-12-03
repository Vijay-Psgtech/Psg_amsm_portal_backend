import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
<<<<<<< HEAD
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main
import { getCoordinatorDashboard } from '../controllers/coordinatorController.js';

const router = Router();

<<<<<<< HEAD
router.use(authenticate, requireRole(USER_ROLES.COORDINATOR, 'A program coordinator account is required.'));

router.get('/dashboard', getCoordinatorDashboard);

export default router;
=======
router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'coordinator') {
    return res.status(403).json({ message: 'A program coordinator account is required.' });
  }
  return next();
});

router.get('/dashboard', getCoordinatorDashboard);

export default router;
>>>>>>> origin/main
