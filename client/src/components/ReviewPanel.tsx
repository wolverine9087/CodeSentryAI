import type { Review } from '../types';
import IssueCard from './IssueCard';
import Loading from './Loading';

export default function ReviewPanel({
  review,
  loading,
  error
}: {
  review: Pick<Review, 'score' | 'summary' | 'issues'> | null;
  loading: boolean;
  error?: string;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Review findings</h2>
        {review && <span className="pill">Score {review.score}/100</span>}
      </div>
      <div className="review-findings-scroll">
        {loading ? (
          <Loading />
        ) : error ? (
          <p className="error">{error}</p>
        ) : !review ? (
          <div className="empty">Run a review to see findings here.</div>
        ) : (
          <>
            <p className="sub mb-4">{review.summary}</p>
            {review.issues.length ? (
              review.issues.map((issue, index) => (
                <IssueCard key={`${issue.title}-${index}`} issue={issue} />
              ))
            ) : (
              <div className="empty">No issues found. Nice work.</div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
