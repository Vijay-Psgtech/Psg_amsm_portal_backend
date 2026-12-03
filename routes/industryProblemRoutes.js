import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
<<<<<<< HEAD
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main
import { createIndustryProblem } from '../controllers/industryProblemController.js';

const router = Router();

<<<<<<< HEAD
router.post(
  '/',
  authenticate,
  requireRole(USER_ROLES.COORDINATOR, 'Only program coordinators can add industry problems.'),
  createIndustryProblem
);
=======
router.post('/', authenticate, createIndustryProblem);
>>>>>>> origin/main

export default router;
