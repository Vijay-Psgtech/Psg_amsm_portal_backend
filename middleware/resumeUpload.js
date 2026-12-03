import multer from 'multer';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (file.mimetype !== 'application/pdf' || !/\.pdf$/i.test(file.originalname)) {
      const error = new Error('Upload the mentor resume as a PDF file.');
      error.status = 400;
      callback(error);
      return;
    }
    callback(null, true);
  },
});

export default function resumeUpload(req, res, next) {
  upload.single('resume')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      if (error.code === 'LIMIT_FILE_SIZE') error.message = 'Resume files must be 5 MB or smaller.';
    }
    return next(error);
  });
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
