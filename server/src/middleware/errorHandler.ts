import type { ErrorRequestHandler } from 'express';
import multer from 'multer';

const errorHandler: ErrorRequestHandler = (
  err: Error & {
    status?: number;
    statusCode?: number;
    code?: string;
    expose?: boolean;
  },
  _req,
  res,
  _next
) => {
  if (err instanceof multer.MulterError) {
    const tooManyFiles = ['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(err.code);
    return res.status(err.code === 'LIMIT_FILE_SIZE' || tooManyFiles ? 413 : 400).json({
      success: false,
      message:
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Uploaded file exceeds the 1 MB limit.'
          : tooManyFiles
            ? 'A review can contain no more than 100 files.'
            : 'Invalid upload.'
    });
  }
  if (err.code === '23505')
    return res.status(409).json({
      success: false,
      message: 'An account with that email already exists.'
    });
  const status = err.statusCode || err.status || 500;
  if (status >= 500) console.error(err);
  return res.status(status).json({
    success: false,
    message:
      err.expose && err.message
        ? err.message
        : status >= 500
          ? 'Server error. Please try again.'
          : err.message || 'Request failed.'
  });
};

export default errorHandler;
