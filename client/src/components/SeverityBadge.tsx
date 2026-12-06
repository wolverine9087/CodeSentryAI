import type { ReviewIssue } from '../types';

export default function SeverityBadge({
  severity = 'low'
}: {
  severity?: ReviewIssue['severity'];
}) {
  return <span className={`severity ${severity}`}>{severity.toUpperCase()}</span>;
}
