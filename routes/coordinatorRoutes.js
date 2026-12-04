import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import requireAssignedCoordinator from '../middleware/requireAssignedCoordinator.js';
<<<<<<< HEAD
=======
import requireHod from '../middleware/requireHod.js';
>>>>>>> origin/main
import { getCoordinatorDashboard, reviewDepartmentMentor } from '../controllers/coordinatorController.js';

const router = Router();

router.use(authenticate, requireAssignedCoordinator);

router.get('/dashboard', getCoordinatorDashboard);
<<<<<<< HEAD
router.patch('/mentors/:mentorId/recommendation', reviewDepartmentMentor);
=======
router.patch('/mentors/:mentorId/review', requireHod, reviewDepartmentMentor);
>>>>>>> origin/main

export default router;