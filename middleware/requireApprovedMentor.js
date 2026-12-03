import User from '../models/User.js';
import { USER_ROLES } from '../utils/roles.js';

export default async function requireApprovedMentor(req, res, next) {
  try {
    const mentor = await User.findOne({ _id: req.auth.userId, role: USER_ROLES.MENTOR })
      .select('profile.approvalStatus')
      .lean();
    if (mentor?.profile?.approvalStatus !== 'approved') {
      return res.status(403).json({ message: 'Your mentor profile is awaiting principal approval.' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
