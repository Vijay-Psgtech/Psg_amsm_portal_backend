import { Router } from 'express';
import {
  createMaster,
  createWebsiteContent,
  deleteMaster,
  deleteWebsiteContent,
  exportReport,
  getDashboardStats,
  getReportFilterOptions,
  getReportRecord,
  listMasters,
  listReport,
  listWebsiteContent,
  updateMaster,
  updateAdminPassword,
  updateAdminProfile,
  updateWebsiteContent,
} from '../controllers/adminController.js';
import authenticate from '../middleware/authenticate.js';
import requireRole from '../middleware/requireRole.js';

const router = Router();
router.use(authenticate, requireRole('admin', 'An administrator account is required.'));

router.put('/profile', updateAdminProfile);
router.put('/profile/password', updateAdminPassword);
router.get('/dashboard', getDashboardStats);
router.get('/report-filters', getReportFilterOptions);
router.get('/reports/:type/export', exportReport);
router.get('/reports/:type/:id', getReportRecord);
router.get('/reports/:type', listReport);
router.get('/masters/:type', listMasters);
router.post('/masters/:type', createMaster);
router.put('/masters/:type/:id', updateMaster);
router.delete('/masters/:type/:id', deleteMaster);
router.get('/content', listWebsiteContent);
router.post('/content', createWebsiteContent);
router.put('/content/:id', updateWebsiteContent);
router.delete('/content/:id', deleteWebsiteContent);

export default router;
