import type { ReviewInput } from '../types.ts';

export function normalizeSource(body: Partial<ReviewInput> & Record<string, unknown>): ReviewInput {
  const source = typeof body.source === 'string' ? body.source : '';
  if (!source.trim()) {
    const error = Object.assign(new Error('Source code is required'), {
      statusCode: 400
    });
    throw error;
  }
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) {
    throw Object.assign(new Error('Source is too large (1 MB maximum)'), {
      statusCode: 413
    });
  }
  const filename = String(body.filename || 'snippet.js')
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .join('/')
    .slice(0, 240);
  return { source, filename: filename || 'snippet.js' };
}
