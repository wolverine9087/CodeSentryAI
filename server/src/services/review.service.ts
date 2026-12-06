import type { PoolClient } from 'pg';
import { db, withTransaction } from '../config/db.ts';
import type { ReviewInput, User } from '../types.ts';
import { analyzeCode } from './analysis.service.ts';

export async function createReview(user: User, projectId: string, input: ReviewInput) {
  const project = await db.query<{ id: string }>(
    'SELECT id FROM projects WHERE id = $1 AND owner_id = $2',
    [projectId, user.id]
  );
  if (!project.rowCount) throw Object.assign(new Error('Project not found.'), { statusCode: 404 });

  const startedAt = Date.now();
  const result = await analyzeCode(input.source, input.filename);
  return withTransaction(async (client: PoolClient) => {
    const inserted = await client.query(
      `INSERT INTO reviews (project_id, owner_id, filename, source, fixed_source, summary, score, issues, duration_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING id, project_id AS "projectId", owner_id AS "ownerId", filename, source,
         fixed_source AS "fixedSource", summary, score, issues, duration_ms AS "durationMs", created_at AS "createdAt"`,
      [
        projectId,
        user.id,
        input.filename,
        input.source,
        result.fixedSource,
        result.summary,
        result.score,
        JSON.stringify(result.issues),
        Date.now() - startedAt
      ]
    );
    await client.query(
      `UPDATE projects SET review_count = review_count + 1, issue_count = issue_count + $1, updated_at = NOW()
       WHERE id = $2 AND owner_id = $3`,
      [result.issues.length, projectId, user.id]
    );
    return inserted.rows[0];
  });
}
