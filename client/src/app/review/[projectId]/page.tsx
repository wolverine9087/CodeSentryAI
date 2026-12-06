import ProjectReview from '../../../features/ProjectReview';

export default async function ProjectReviewPage({
  params,
  searchParams
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ github?: string | string[] }>;
}) {
  const { projectId } = await params;
  const query = await searchParams;
  const githubResult = Array.isArray(query.github) ? query.github[0] : query.github;
  return <ProjectReview projectId={projectId} githubResult={githubResult} />;
}
