import multer from 'multer';
import { fileFilter } from '../utils/fileFilter.ts';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files: 100 },
  fileFilter
});
