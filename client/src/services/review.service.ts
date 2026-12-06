import { api } from './api';
import type { Project, Review } from '../types';

export const reviewService = {
  projects: () => api<{ projects: Project[] }>('/projects'),
  techStacks: () => api<{ stacks: { name: string; count: number }[] }>('/projects/tech-stacks'),
  createProject: (body: { name: string }) =>
    api<{ project: Project }>('/projects', { method: 'POST', body }),
  getProject: (id: string) =>
    api<{ project: Project; latestReview: Review | null }>(`/projects/${id}`),
  deleteProject: (id: string) => api<{ message: string }>(`/projects/${id}`, { method: 'DELETE' }),
  history: () => api<{ reviews: Review[] }>('/reviews'),
  run: (id: string, body: FormData | { source: string; filename: string }) =>
    api<{
      review: Review;
      reviews: Review[];
      failedFiles?: { filename: string; message: string }[];
    }>(`/reviews/${id}`, { method: 'POST', body }),
  runGithub: (id: string, repositoryUrl: string) =>
    api<{
      repository: string;
      branch: string;
      skippedFiles: number;
      failedFiles?: { filename: string }[];
      files: { filename: string; source: string; mode?: string }[];
      reviews: Review[];
    }>(`/reviews/${id}/github`, { method: 'POST', body: { repositoryUrl } }),
  githubStatus: () =>
    api<{
      connected: boolean;
      login: string | null;
      configured: boolean;
      missingSettings: string[];
    }>('/github/status'),
  disconnectGithub: () => api<{ connected: boolean }>('/github/disconnect', { method: 'POST' }),
  commitGithub: (body: {
    repository: string;
    branch: string;
    message: string;
    files: { path: string; source: string; mode?: string }[];
  }) => api<{ commitUrl: string }>('/github/commit', { method: 'POST', body }),
  get: (id: string) => api<{ review: Review }>(`/reviews/${id}`)
};
