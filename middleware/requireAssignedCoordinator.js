import User from '../models/User.js';
import { DEPARTMENTS } from '../utils/departments.js';

export default async function requireAssignedCoordinator(req, res, next) {
  if (req.auth?.role !== 'coordinator') {
    return res.status(403).json({ message: 'A program coordinator account is required.' });
  }

  try {
    const coordinator = await User.findOne({
      _id: req.auth.userId,
      role: 'coordinator',
    }).select('profile.assignedDepartment profile.dept profile.programRole').lean();
    const department = coordinator?.profile?.assignedDepartment || coordinator?.profile?.dept;

    if (!DEPARTMENTS.includes(department)) {
      return res.status(403).json({
        message: 'Your coordinator profile must have a valid department before you can access this resource.',
      });
    }

    req.auth.assignedDepartment = department;
    req.auth.programRole = coordinator.profile?.programRole || '';
    return next();
  } catch (error) {
    return next(error);
  }
}
