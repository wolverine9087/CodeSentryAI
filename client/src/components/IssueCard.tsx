import type { ReviewIssue } from '../types';
import SeverityBadge from './SeverityBadge';

export default function IssueCard({ issue }: { issue: ReviewIssue }) {
  return (
    <article className="issue">
      <div className="issue-title">
        <SeverityBadge severity={issue.severity} />
        {issue.title}
      </div>
      <div className="issue-desc">{issue.description}</div>
      {issue.suggestion && (
        <div className="issue-desc mt-2 text-green">Suggestion: {issue.suggestion}</div>
      )}
      <div className="issue-loc">
        {issue.file || 'source'}
        {issue.line ? ` · line ${issue.line}` : ''}
        {issue.category ? ` · ${issue.category}` : ''}
      </div>
    </article>
  );
}
