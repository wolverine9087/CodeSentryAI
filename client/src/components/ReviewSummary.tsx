import type { Review, ReviewIssue } from '../types';

export default function ReviewSummary({
  review
}: {
  review: Pick<Review, 'score' | 'issues' | 'durationMs'> | null;
}) {
  if (!review) return null;
  const highSeverity = review.issues.filter((issue: ReviewIssue) =>
    ['critical', 'high'].includes(issue.severity)
  ).length;
  return (
    <div className="stats">
      <div className="stat">
        <div className="stat-label">QUALITY SCORE</div>
        <div className="stat-value">
          {review.score}
          <small className="text-sm text-muted">/100</small>
        </div>
      </div>
      <div className="stat">
        <div className="stat-label">TOTAL FINDINGS</div>
        <div className="stat-value">{review.issues.length}</div>
      </div>
      <div className="stat">
        <div className="stat-label">HIGH SEVERITY</div>
        <div className="stat-value text-red">{highSeverity}</div>
      </div>
      <div className="stat">
        <div className="stat-label">REVIEW TIME</div>
        <div className="stat-value">
          {review.durationMs ? `${(review.durationMs / 1000).toFixed(1)}s` : '—'}
        </div>
      </div>
    </div>
  );
}
