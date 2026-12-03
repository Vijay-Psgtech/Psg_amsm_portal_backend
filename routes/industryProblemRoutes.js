import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import { createIndustryProblem } from '../controllers/industryProblemController.js';

const router = Router();

router.post('/', authenticate, createIndustryProblem);

export default router;
