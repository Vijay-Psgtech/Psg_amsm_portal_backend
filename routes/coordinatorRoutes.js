import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import { getCoordinatorDashboard } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'coordinator') {
    return res.status(403).json({ message: 'A program coordinator account is required.' });
  }
  return next();
});

router.get('/dashboard', getCoordinatorDashboard);

export default router;
