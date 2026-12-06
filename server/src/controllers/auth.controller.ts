import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.ts';
import type { AuthenticatedRequest } from '../types.ts';

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash?: string;
};
const userColumns = 'id, name, email';

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is missing from server/.env');
  return secret;
}

function sessionToken(user: UserRow): string {
  return jwt.sign({ sub: user.id }, jwtSecret(), { expiresIn: '7d' });
}

function cookieOptions() {
  const secure = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? ('none' as const) : ('lax' as const),
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

export async function register(req: Request, res: Response) {
  const { name, email, password } = req.body as Record<string, unknown>;
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedName || !normalizedEmail || typeof password !== 'string')
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  if (normalizedName.length < 2 || normalizedName.length > 80)
    return res.status(400).json({ message: 'Name must be between 2 and 80 characters.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
    return res.status(400).json({ message: 'Enter a valid email address.' });
  if (password.length < 8)
    return res.status(400).json({ message: 'Password must be at least 8 characters.' });

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const result = await query<UserRow>(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       RETURNING ${userColumns}`,
      [normalizedName, normalizedEmail, passwordHash]
    );
    const user = result.rows[0];
    res.cookie('token', sessionToken(user), cookieOptions());
    return res.status(201).json({ user });
  } catch (error) {
    if ((error as { code?: string }).code === '23505')
      return res.status(409).json({ message: 'An account with that email already exists.' });
    throw error;
  }
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as Record<string, unknown>;
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const result = await query<UserRow>(
    `SELECT ${userColumns}, password_hash FROM users WHERE email = $1`,
    [normalizedEmail]
  );
  const user = result.rows[0];
  if (
    !user ||
    typeof password !== 'string' ||
    !(await bcrypt.compare(password, user.password_hash || ''))
  ) {
    return res.status(401).json({ message: 'Email or password is incorrect.' });
  }
  res.cookie('token', sessionToken(user), cookieOptions());
  return res.json({
    user: { id: user.id, name: user.name, email: user.email }
  });
}

export function logout(_req: Request, res: Response) {
  const { maxAge: _maxAge, ...clearOptions } = cookieOptions();
  res.clearCookie('token', clearOptions);
  return res.json({ message: 'Signed out.' });
}

export function me(req: AuthenticatedRequest, res: Response) {
  return res.json({ user: req.user });
}
