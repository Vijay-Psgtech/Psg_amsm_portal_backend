import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Batch from '../models/Batch.js';
import connectDB from '../config/db.js';
import Department from '../models/Department.js';
import { DEPARTMENTS } from '../utils/departments.js';

dotenv.config();

const batches = Array.from({ length: 15 }, (_, index) => {
  const start = 1992 + index;
  return start === 2002 ? '2002-2004' : `${start}-${start + 4}`;
});

async function seedMasters() {
  await connectDB();
  await Promise.all([
    ...DEPARTMENTS.map((name) => Department.updateOne(
      { normalizedName: name.toLocaleLowerCase() },
      { $setOnInsert: { name, normalizedName: name.toLocaleLowerCase(), status: 'active' } },
      { upsert: true }
    )),
    ...batches.map((name) => Batch.updateOne(
      { normalizedName: name.toLocaleLowerCase() },
      { $setOnInsert: { name, normalizedName: name.toLocaleLowerCase(), status: 'active' } },
      { upsert: true }
    )),
  ]);
  console.log('Default department and batch masters are available. Existing statuses were preserved.');
}

try {
  await seedMasters();
} catch (error) {
  console.error('Unable to seed department and batch masters:', error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
