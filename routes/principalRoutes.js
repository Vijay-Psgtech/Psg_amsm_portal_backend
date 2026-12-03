import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
<<<<<<< HEAD
import requireRole from '../middleware/requireRole.js';
import { USER_ROLES } from '../utils/roles.js';
=======
>>>>>>> origin/main
import { getPrincipalDashboard, reviewMentor, viewMentorResume } from '../controllers/principalController.js';

const router = Router();

<<<<<<< HEAD
router.use(authenticate, requireRole(USER_ROLES.PRINCIPAL, 'A principal account is required.'));
=======
router.use(authenticate, (req, res, next) => {
  if (req.auth.role !== 'principal') {
    return res.status(403).json({ message: 'A principal account is required.' });
  }
  return next();
});
>>>>>>> origin/main

router.get('/dashboard', getPrincipalDashboard);
router.patch('/mentors/:mentorId/review', reviewMentor);
router.get('/mentors/:mentorId/resume', viewMentorResume);

<<<<<<< HEAD
export default router;
=======
export default router;
>>>>>>> origin/main
