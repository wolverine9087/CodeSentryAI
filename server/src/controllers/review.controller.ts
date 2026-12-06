import type { Request, Response } from 'express';
import { query } from '../config/db.ts';
import { createReview } from '../services/review.service.ts';
import { normalizeSource } from '../services/file.service.ts';
import { getPublicRepositoryFiles } from '../services/github.service.ts';
import type { AuthenticatedRequest, Review, ReviewInput } from '../types.ts';
import { isUuid } from '../utils/validation.ts';

const reviewFields = `id, project_id AS "projectId", owner_id AS "ownerId", filename, source,
  fixed_source AS "fixedSource", summary, score, issues, duration_ms AS "durationMs", created_at AS "createdAt"`;

function reviewResponse(review: Review, includeSource = false) {
  const { source, ...rest } = review;
  return includeSource ? review : rest;
}

export async function listReviews(req: AuthenticatedRequest, res: Response) {
  const result = await query<Review & { projectName: string }>(
    `SELECT r.id, r.project_id AS "projectId", r.owner_id AS "ownerId", p.name AS "projectName", r.filename,
      r.summary, r.score, r.issues, r.duration_ms AS "durationMs", r.created_at AS "createdAt"
     FROM reviews r JOIN projects p ON p.id = r.project_id
     WHERE r.owner_id = $1 ORDER BY r.created_at DESC LIMIT 100`,
    [req.user.id]
  );
  return res.json({
    reviews: result.rows.map((review) => ({
      ...review,
      project: { id: review.projectId, name: review.projectName }
    }))
  });
}

export async function runReview(
  req: AuthenticatedRequest & Request<{ projectId: string }>,
  res: Response
) {
  const { projectId } = req.params;
  if (!isUuid(projectId)) return res.status(400).json({ message: 'Invalid project ID.' });
  const project = await query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [
    projectId,
    req.user.id
  ]);
  if (!project.rowCount) return res.status(404).json({ message: 'Project not found.' });

  let filePaths: string[] = [];
  if (typeof req.body?.filePaths === 'string') {
    try {
      filePaths = JSON.parse(req.body.filePaths) as string[];
    } catch {
      return res.status(400).json({ message: 'Invalid uploaded file path metadata.' });
    }
    if (!Array.isArray(filePaths) || filePaths.some((path) => typeof path !== 'string'))
      return res.status(400).json({ message: 'Invalid uploaded file path metadata.' });
  }
  const files = (req.files as Express.Multer.File[] | undefined) || [];
  const inputs: ReviewInput[] = files.length
    ? files.map((file, index) => ({
        source: file.buffer.toString('utf8'),
        filename: filePaths[index] || file.originalname
      }))
    : [
        {
          source: typeof req.body?.source === 'string' ? req.body.source : '',
          filename: typeof req.body?.filename === 'string' ? req.body.filename : 'snippet.js'
        }
      ];

  const reviews: Review[] = [];
  const failedFiles: { filename: string; message: string }[] = [];
  for (const input of inputs) {
    let filename = input.filename;
    try {
      const normalized = normalizeSource(input);
      filename = normalized.filename;
      reviews.push(await createReview(req.user, projectId, normalized));
    } catch (error) {
      const failure = error as Error & { statusCode?: number };
      failedFiles.push({
        filename,
        message:
          failure.statusCode && failure.statusCode < 500
            ? failure.message
            : 'Review failed for this file.'
      });
    }
  }
  if (!reviews.length)
    return res.status(422).json({ message: 'No files could be reviewed.', failedFiles });
  const payload = reviews.map((review) => reviewResponse(review, true));
  return res.status(201).json({ review: payload[0], reviews: payload, failedFiles });
}

export async function runGithubReview(
  req: AuthenticatedRequest & Request<{ projectId: string }>,
  res: Response
) {
  const { projectId } = req.params;
  if (!isUuid(projectId)) return res.status(400).json({ message: 'Invalid project ID.' });
  const project = await query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [
    projectId,
    req.user.id
  ]);
  if (!project.rowCount) return res.status(404).json({ message: 'Project not found.' });
  const { files, repository, branch, skippedFiles } = await getPublicRepositoryFiles(
    req.body?.repositoryUrl
  );
  const reviews: Review[] = [];
  const reviewedFiles: typeof files = [];
  const failedFiles: { filename: string; message: string }[] = [];
  for (const file of files) {
    try {
      reviews.push(
        await createReview(req.user, projectId, {
          source: file.source,
          filename: file.filename
        })
      );
      reviewedFiles.push(file);
    } catch {
      failedFiles.push({
        filename: file.filename,
        message: 'Review failed for this file.'
      });
    }
  }
  if (!reviews.length)
    return res.status(502).json({ message: 'No repository files could be reviewed.', failedFiles });
  const payload = reviews.map((review) => reviewResponse(review, true));
  return res.status(201).json({
    repository,
    branch,
    skippedFiles,
    failedFiles,
    files: reviewedFiles,
    review: payload[0],
    reviews: payload
  });
}

export async function getReview(
  req: Request<{ id: string }> & { user: AuthenticatedRequest['user'] },
  res: Response
) {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(400).json({ message: 'Invalid review ID.' });
  const result = await query<Review & { projectName: string }>(
    `SELECT ${reviewFields}, p.name AS "projectName" FROM reviews r
     JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND r.owner_id = $2`,
    [id, req.user.id]
  );
  const review = result.rows[0];
  if (!review) return res.status(404).json({ message: 'Review not found.' });
  return res.json({
    review: {
      ...review,
      project: { id: review.projectId, name: review.projectName }
    }
  });
}
