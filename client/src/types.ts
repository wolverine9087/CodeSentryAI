export type User = { id: string; name: string; email: string };

export type Project = {
  id: string;
  name: string;
  description: string;
  reviewCount: number;
  issueCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ReviewIssue = {
  title: string;
  description: string;
  suggestion: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  file?: string;
  line: number | null;
};

export type Review = {
  id: string;
  projectId: string;
  project?: { id: string; name?: string };
  filename: string;
  source?: string;
  fixedSource?: string;
  summary: string;
  score: number;
  issues: ReviewIssue[];
  durationMs: number;
  createdAt: string;
};

export type CodeFile = {
  name: string;
  source: string;
  fixedSource?: string;
  editedSource?: string;
  mode?: string;
};
