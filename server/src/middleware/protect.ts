import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.ts';

export default async function protect(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.token || req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({ message: 'Sign in to continue.' });
    return;
  }
  let userId: string;
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is missing.');
    const payload = jwt.verify(token, secret);
    if (typeof payload === 'string' || typeof payload.sub !== 'string')
      throw new Error('Invalid session.');
    userId = payload.sub;
  } catch (error) {
    if (error instanceof Error && error.message === 'JWT_SECRET is missing.') return next(error);
    res.status(401).json({ message: 'Session expired. Please sign in again.' });
    return;
  }
  try {
    const result = await query<{
      id: string;
      name: string;
      email: string;
      github_login: string;
    }>('SELECT id, name, email, github_login FROM users WHERE id = $1', [userId]);
    if (!result.rows[0]) {
      res.status(401).json({ message: 'Account no longer exists.' });
      return;
    }
    req.user = {
      id: result.rows[0].id,
      name: result.rows[0].name,
      email: result.rows[0].email,
      githubLogin: result.rows[0].github_login
    };
    next();
  } catch (error) {
    next(error);
  }
}
