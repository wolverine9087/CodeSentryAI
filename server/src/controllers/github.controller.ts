import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.ts';
import { commitPublicRepositoryChanges } from '../services/github-write.service.ts';
import { decryptGithubToken, encryptGithubToken } from '../services/github-token.service.ts';
import type { AuthenticatedRequest } from '../types.ts';

const stateCookie = 'github_oauth_state';
const secureCookies = () => process.env.NODE_ENV === 'production';
const clientOrigin = () =>
  (process.env.CLIENT_ORIGIN || 'http://localhost:3000').replace(/\/$/, '');

function githubCookieOptions() {
  return {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax' as const,
    maxAge: 10 * 60 * 1000,
    path: '/api/github'
  };
}

function returnPath(value: unknown): string {
  return typeof value === 'string' && /^\/review\/[a-f\d-]{36}$/i.test(value) ? value : '/';
}

function returnUrl(path: string, result: string) {
  const queryParams = new URLSearchParams({ github: result });
  return `${clientOrigin()}${path}${path.includes('?') ? '&' : '?'}${queryParams}`;
}

function githubAppConfig(): void {
  if (
    !process.env.GITHUB_CLIENT_ID ||
    !process.env.GITHUB_CLIENT_SECRET ||
    !process.env.GITHUB_CALLBACK_URL ||
    !process.env.GITHUB_TOKEN_ENCRYPTION_KEY
  ) {
    throw Object.assign(
      new Error(
        'GitHub write-back is not configured. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_CALLBACK_URL, and GITHUB_TOKEN_ENCRYPTION_KEY.'
      ),
      { statusCode: 503, expose: true }
    );
  }
}

export function githubStatus(req: AuthenticatedRequest, res: Response) {
  const required = [
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
    'GITHUB_CALLBACK_URL',
    'GITHUB_TOKEN_ENCRYPTION_KEY'
  ];
  const missingSettings = required.filter((setting) => !process.env[setting]);
  return res.json({
    connected: Boolean(req.user.githubLogin),
    login: req.user.githubLogin || null,
    configured: !missingSettings.length,
    missingSettings
  });
}

export async function connectGithub(req: AuthenticatedRequest, res: Response) {
  githubAppConfig();
  const state = randomBytes(24).toString('base64url');
  const stateToken = jwt.sign(
    { state, userId: req.user.id, returnTo: returnPath(req.query.returnTo) },
    process.env.JWT_SECRET!,
    { expiresIn: '10m' }
  );
  res.cookie(stateCookie, stateToken, githubCookieOptions());
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', process.env.GITHUB_CLIENT_ID!);
  authorize.searchParams.set('redirect_uri', process.env.GITHUB_CALLBACK_URL!);
  authorize.searchParams.set('scope', 'public_repo');
  authorize.searchParams.set('state', state);
  return res.redirect(authorize.toString());
}

export async function githubCallback(req: AuthenticatedRequest & Request, res: Response) {
  const stateToken = req.cookies?.[stateCookie];
  let payload: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(stateToken || '', process.env.JWT_SECRET!);
    if (typeof decoded === 'string') throw new Error('Invalid state.');
    payload = decoded;
  } catch {
    res.clearCookie(stateCookie, githubCookieOptions());
    return res.redirect(returnUrl('/', 'error'));
  }
  const path = returnPath(payload.returnTo);
  res.clearCookie(stateCookie, githubCookieOptions());
  if (
    payload.userId !== req.user.id ||
    payload.state !== req.query.state ||
    !req.query.code ||
    req.query.error
  )
    return res.redirect(returnUrl(path, 'error'));

  try {
    githubAppConfig();
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: req.query.code,
        redirect_uri: process.env.GITHUB_CALLBACK_URL
      })
    });
    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenResponse.ok || !tokenData.access_token)
      throw new Error('GitHub authorization could not be completed.');
    const profileResponse = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${tokenData.access_token}`,
        'User-Agent': 'CodeSentryAI'
      }
    });
    if (!profileResponse.ok) throw new Error('GitHub account could not be loaded.');
    const profile = (await profileResponse.json()) as { login: string };
    await query('UPDATE users SET github_login = $1, github_access_token = $2 WHERE id = $3', [
      profile.login,
      encryptGithubToken(tokenData.access_token),
      req.user.id
    ]);
    return res.redirect(returnUrl(path, 'connected'));
  } catch (error) {
    console.error('GitHub OAuth callback failed:', error);
    return res.redirect(returnUrl(path, 'error'));
  }
}

export async function disconnectGithub(req: AuthenticatedRequest, res: Response) {
  await query("UPDATE users SET github_login = '', github_access_token = '' WHERE id = $1", [
    req.user.id
  ]);
  return res.json({ connected: false });
}

export async function commitGithub(req: AuthenticatedRequest, res: Response) {
  const result = await query<{ github_access_token: string }>(
    'SELECT github_access_token FROM users WHERE id = $1',
    [req.user.id]
  );
  const encryptedToken = result.rows[0]?.github_access_token;
  if (!encryptedToken)
    return res.status(409).json({ message: 'Connect a GitHub account before committing changes.' });
  const token = decryptGithubToken(encryptedToken);
  return res.json(await commitPublicRepositoryChanges(token, req.body || {}));
}
