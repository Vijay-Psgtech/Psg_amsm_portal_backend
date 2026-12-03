import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import {
  getConversation,
  getNotifications,
  markNotificationRead,
  sendMessage,
} from '../controllers/communicationController.js';

const router = Router();

router.use(authenticate, (req, res, next) => {
  if (!['mentor', 'mentee'].includes(req.auth.role)) {
    return res.status(403).json({ message: 'A mentor or student account is required.' });
  }
  return next();
});

router.get('/notifications', getNotifications);
router.patch('/notifications/:notificationId/read', markNotificationRead);
router.get('/requests/:requestId/messages', getConversation);
router.post('/requests/:requestId/messages', sendMessage);

export default router;
