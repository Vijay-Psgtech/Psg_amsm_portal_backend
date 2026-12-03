import { canonicalRole } from '../utils/roles.js';

export default function requireRole(role, message = 'You do not have permission to access this resource.') {
  const allowedRoles = Array.isArray(role) ? role : [role];

  return function roleGuard(req, res, next) {
    if (!req.auth) {
      return res.status(401).json({ message: 'Please sign in to continue.' });
    }
    if (!allowedRoles.some((allowedRole) => canonicalRole(allowedRole) === canonicalRole(req.auth.role))) {
      return res.status(403).json({ message });
    }
    return next();
  };
}
