import { Router } from 'express';
import {
  createProject,
  deleteProject,
  getProject,
  getTechStacks,
  listProjects
} from '../controllers/project.controller.ts';
import protect from '../middleware/protect.ts';
import asyncHandler from '../utils/asyncHandler.ts';

const router = Router();
router.use(protect);
router.get('/', asyncHandler(listProjects));
router.post('/', asyncHandler(createProject));
router.get('/tech-stacks', asyncHandler(getTechStacks));
router.get('/:id', asyncHandler(getProject));
router.delete('/:id', asyncHandler(deleteProject));
export default router;
