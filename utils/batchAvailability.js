import Batch from '../models/Batch.js';

export async function isBatchAvailable(name) {
  if (typeof name !== 'string' || !name.trim()) return false;
  const hasManagedBatches = await Batch.exists({});
  if (!hasManagedBatches) return true;
  return Boolean(await Batch.exists({ name, status: 'active' }));
}
