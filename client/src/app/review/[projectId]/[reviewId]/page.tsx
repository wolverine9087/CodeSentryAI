import ProjectReview from '../../../../features/ProjectReview';

export default async function SingleReviewPage({
  params
}: {
  params: Promise<{ projectId: string; reviewId: string }>;
}) {
  const { projectId, reviewId } = await params;
  return <ProjectReview projectId={projectId} reviewId={reviewId} />;
}
