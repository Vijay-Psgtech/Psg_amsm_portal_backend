import path from 'node:path';

export function getResumeStorageDir() {
  return path.resolve(process.env.RESUME_STORAGE_DIR || path.join(process.cwd(), 'private_uploads', 'mentor-resumes'));
}

export function isValidResumeStorageName(name) {
  return typeof name === 'string' && /^[a-f0-9-]{36}\.pdf$/i.test(name);
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
