import { Router } from 'express';
import Batch from '../models/Batch.js';
import Department from '../models/Department.js';

const router = Router();
const MODELS = { departments: Department, batches: Batch };

router.get('/:type', async (req, res, next) => {
  const Model = MODELS[req.params.type];
  if (!Model) return res.status(404).json({ message: 'Choose departments or batches.' });
  try {
    const [items, managed] = await Promise.all([
      Model.find({ status: 'active' }).select('name').sort({ name: 1 }).lean(),
      Model.exists({}),
    ]);
    return res.json({
      managed: Boolean(managed),
      items: items.map(({ _id, name }) => ({ id: _id.toString(), name })),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
