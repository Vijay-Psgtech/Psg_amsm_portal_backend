import User from '../models/User.js';
import { canonicalRole } from '../utils/roles.js';
import { DEPARTMENTS } from '../utils/departments.js';

export default async function requireAssignedCoordinator(req, res, next) {
  if (canonicalRole(req.auth?.role) !== 'coordinator') {
    return res.status(403).json({ message: 'A program coordinator account is required.' });
  }

  try {
    const coordinator = await User.findById(req.auth.userId)
      .select('role profile.assignedDepartment profile.dept profile.programRole')
      .lean();
    if (!coordinator || canonicalRole(coordinator.role) !== 'coordinator') {
      return res.status(403).json({ message: 'A program coordinator account is required.' });
    }
    const department = coordinator?.profile?.assignedDepartment || coordinator?.profile?.dept;

    if (!DEPARTMENTS.includes(department)) {
      return res.status(403).json({
        message: 'Your coordinator profile must have a valid department before you can access this resource.',
      });
    }

    req.auth.assignedDepartment = department;
    req.auth.isHod = coordinator.role === 'hod'
      || (
        coordinator.role === 'coordinator'
        && coordinator.profile?.programRole === 'Head of Department (HOD)'
      );
    req.auth.programRole = coordinator.profile?.programRole || '';
    return next();
  } catch (error) {
    return next(error);
  }
}
