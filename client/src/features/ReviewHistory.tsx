'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { reviewService } from '../services/review.service';
import type { Review } from '../types';

export default function ReviewHistory() {
  const router = useRouter();
  const [items, setItems] = useState<Review[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    reviewService
      .history()
      .then((data) => setItems(data.reviews))
      .catch((cause) => setError(cause.message));
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">ACTIVITY</div>
          <h1>Review history</h1>
          <p className="sub">Every review run across your projects.</p>
        </div>
        <button className="btn" onClick={() => router.push('/')}>
          ← Projects
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="panel">
        {!items.length ? (
          <div className="empty">No reviews yet. Open a project to run your first review.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>PROJECT</th>
                  <th>FILE</th>
                  <th>SUMMARY</th>
                  <th>ISSUES</th>
                  <th>SCORE</th>
                  <th>DATE</th>
                </tr>
              </thead>
              <tbody>
                {items.map((review) => (
                  <tr
                    key={review.id}
                    className="cursor-pointer hover:bg-panel-soft"
                    onClick={() =>
                      review.project && router.push(`/review/${review.project.id}/${review.id}`)
                    }
                  >
                    <td>{review.project?.name || 'Project'}</td>
                    <td>{review.filename}</td>
                    <td>{review.summary}</td>
                    <td>{review.issues?.length || 0}</td>
                    <td>{review.score}/100</td>
                    <td>{new Date(review.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
