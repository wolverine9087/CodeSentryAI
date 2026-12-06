import type { Response, NextFunction, RequestHandler } from 'express';

export default function asyncHandler(
  handler: (req: any, res: Response, next: NextFunction) => unknown | Promise<unknown>
): RequestHandler {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
