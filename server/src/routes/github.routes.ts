import { Router, json } from 'express';
import rateLimit from 'express-rate-limit';
import {
  githubStatus,
  connectGithub,
  githubCallback,
  disconnectGithub,
  commitGithub
} from '../controllers/github.controller.ts';
import protect from '../middleware/protect.ts';
import asyncHandler from '../utils/asyncHandler.ts';

const router = Router();
router.use(protect);
router.get('/status', githubStatus);
router.get('/connect', asyncHandler(connectGithub));
router.get('/callback', asyncHandler(githubCallback));
router.post('/disconnect', asyncHandler(disconnectGithub));
router.post(
  '/commit',
  rateLimit({
    windowMs: 60_000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false
  }),
  json({ limit: '25mb' }),
  asyncHandler(commitGithub)
);
export default router;
