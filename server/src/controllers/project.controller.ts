import type { Request, Response } from 'express';
import { query } from '../config/db.ts';
import type { AuthenticatedRequest, Project, Review } from '../types.ts';
import { isUuid } from '../utils/validation.ts';

const projectFields = `id, owner_id AS "ownerId", name, description, review_count AS "reviewCount",
  issue_count AS "issueCount", created_at AS "createdAt", updated_at AS "updatedAt"`;
const reviewFields = `id, project_id AS "projectId", owner_id AS "ownerId", filename, source,
  fixed_source AS "fixedSource", summary, score, issues, duration_ms AS "durationMs", created_at AS "createdAt"`;

export async function listProjects(req: AuthenticatedRequest, res: Response) {
  const result = await query<Project>(
    `SELECT ${projectFields} FROM projects WHERE owner_id = $1 ORDER BY updated_at DESC`,
    [req.user.id]
  );
  return res.json({ projects: result.rows });
}

const languageByExtension: Record<string, string> = {
  js: 'JavaScript',
  jsx: 'JavaScript',
  ts: 'TypeScript',
  tsx: 'TypeScript',
  py: 'Python',
  java: 'Java',
  go: 'Go',
  rb: 'Ruby',
  php: 'PHP',
  cs: 'C#',
  c: 'C / C++',
  h: 'C / C++',
  cpp: 'C / C++',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  sh: 'Shell'
};

export async function getTechStacks(req: AuthenticatedRequest, res: Response) {
  const result = await query<{ extension: string; count: string }>(
    `SELECT lower(regexp_replace(filename, '^.*\\.', '')) AS extension, COUNT(*)::text AS count
     FROM reviews WHERE owner_id = $1 GROUP BY extension`,
    [req.user.id]
  );
  const counts = new Map<string, number>();
  for (const row of result.rows) {
    const language = languageByExtension[row.extension];
    if (language) counts.set(language, (counts.get(language) || 0) + Number(row.count));
  }
  const stacks = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return res.json({
    stacks,
    totalFiles: stacks.reduce((total, item) => total + item.count, 0)
  });
}

export async function createProject(req: AuthenticatedRequest, res: Response) {
  const body = req.body as { name?: unknown; description?: unknown };
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description =
    typeof body.description === 'string' ? body.description.trim().slice(0, 300) : '';
  if (name.length < 2 || name.length > 80)
    return res.status(400).json({ message: 'Project name must be between 2 and 80 characters.' });
  const result = await query<Project>(
    `INSERT INTO projects (owner_id, name, description) VALUES ($1, $2, $3) RETURNING ${projectFields}`,
    [req.user.id, name, description]
  );
  return res.status(201).json({ project: result.rows[0] });
}

export async function getProject(
  req: Request<{ id: string }> & { user: AuthenticatedRequest['user'] },
  res: Response
) {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid project ID.' });
  const projectResult = await query<Project>(
    `SELECT ${projectFields} FROM projects WHERE id = $1 AND owner_id = $2`,
    [id, req.user.id]
  );
  const project = projectResult.rows[0];
  if (!project) return res.status(404).json({ message: 'Project not found.' });
  const reviewResult = await query<Review>(
    `SELECT ${reviewFields} FROM reviews WHERE project_id = $1 AND owner_id = $2 ORDER BY created_at DESC LIMIT 1`,
    [id, req.user.id]
  );
  return res.json({ project, latestReview: reviewResult.rows[0] || null });
}

export async function deleteProject(
  req: Request<{ id: string }> & { user: AuthenticatedRequest['user'] },
  res: Response
) {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid project ID.' });
  const result = await query('DELETE FROM projects WHERE id = $1 AND owner_id = $2 RETURNING id', [
    id,
    req.user.id
  ]);
  if (!result.rowCount) return res.status(404).json({ message: 'Project not found.' });
  return res.json({ message: 'Project deleted.' });
}
