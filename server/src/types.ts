export type User = {
  id: string;
  name: string;
  email: string;
  githubLogin?: string;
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

export type AnalysisResult = {
  summary: string;
  score: number;
  issues: ReviewIssue[];
  fixedSource: string;
};

export type ReviewInput = { source: string; filename: string; mode?: string };

export type Project = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  reviewCount: number;
  issueCount: number;
  createdAt: string;
  updatedAt: string;
};

export type Review = {
  id: string;
  projectId: string;
  ownerId: string;
  project?: { id: string; name?: string };
  projectName?: string;
  filename: string;
  source: string;
  fixedSource: string;
  summary: string;
  score: number;
  issues: ReviewIssue[];
  durationMs: number;
  createdAt: string;
};

export type GitHubFile = {
  filename: string;
  source: string;
  mode: '100644' | '100755';
};

export type AuthenticatedRequest = import('express').Request & { user: User };
