import { Router } from 'express';
import {
  listReviews,
  runGithubReview,
  runReview,
  getReview
} from '../controllers/review.controller.ts';
import protect from '../middleware/protect.ts';
import { upload } from '../middleware/upload.ts';
import asyncHandler from '../utils/asyncHandler.ts';

const router = Router();
router.use(protect);
router.get('/', asyncHandler(listReviews));
router.post('/:projectId', upload.array('files', 100), asyncHandler(runReview));
router.post('/:projectId/github', asyncHandler(runGithubReview));
router.get('/:id', asyncHandler(getReview));
export default router;
