import { Router } from 'express';
import { listPublicWebsiteContent } from '../controllers/adminController.js';

const router = Router();
router.get('/', listPublicWebsiteContent);

export default router;
