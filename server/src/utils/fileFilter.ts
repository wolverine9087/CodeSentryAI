import path from 'node:path';
import type { FileFilterCallback } from 'multer';
import type { Request } from 'express';

const allowed = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.java',
  '.go',
  '.rb',
  '.php',
  '.cs',
  '.cpp',
  '.c',
  '.h',
  '.html',
  '.css',
  '.json',
  '.md',
  '.txt',
  '.sql',
  '.sh'
]);

export function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  callback: FileFilterCallback
): void {
  callback(null, allowed.has(path.extname(file.originalname).toLowerCase()));
}
