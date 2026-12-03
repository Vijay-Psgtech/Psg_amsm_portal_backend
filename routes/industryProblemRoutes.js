import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
import { createIndustryProblem } from '../controllers/industryProblemController.js';

const router = Router();

router.post(
  '/',
  authenticate,
  requireRole(USER_ROLES.COORDINATOR, 'Only program coordinators can add industry problems.'),
  createIndustryProblem
);

export default router;
