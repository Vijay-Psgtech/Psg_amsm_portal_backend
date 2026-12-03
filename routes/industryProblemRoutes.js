import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
import {
  createIndustryProblem,
  setIndustryProblemStatus,
  updateIndustryProblem,
} from '../controllers/industryProblemController.js';

const router = Router();

router.post('/', authenticate, requireAssignedCoordinator, createIndustryProblem);
router.patch('/:problemId', authenticate, requireAssignedCoordinator, updateIndustryProblem);
router.patch('/:problemId/status', authenticate, requireAssignedCoordinator, setIndustryProblemStatus);

export default router;
