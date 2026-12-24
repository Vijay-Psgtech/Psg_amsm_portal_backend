import Department from '../models/Department.js';
import { DEPARTMENTS } from './departments.js';

export async function isDepartmentAvailable(name) {
  if (typeof name !== 'string' || !name.trim()) return false;
  const hasManagedDepartments = await Department.exists({});
  if (!hasManagedDepartments) return DEPARTMENTS.includes(name);
  return Boolean(await Department.exists({ name, status: 'active' }));
}
