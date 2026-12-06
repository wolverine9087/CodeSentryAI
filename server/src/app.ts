import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.routes.ts';
import projectRoutes from './routes/project.routes.ts';
import reviewRoutes from './routes/review.routes.ts';
import githubRoutes from './routes/github.routes.ts';
import errorHandler from './middleware/errorHandler.ts';

const app = express();
app.use(helmet());
const configuredClientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';
const allowedClientOrigins = new Set([
  configuredClientOrigin,
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:3000'] : [])
]);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedClientOrigins.has(origin)) return callback(null, true);
      return callback(new Error('This origin is not allowed by the API CORS policy.'));
    },
    credentials: true
  })
);

const standardJsonBody = express.json({ limit: '110kb' });
app.use((req, res, next) =>
  req.path === '/api/github/commit' ? next() : standardJsonBody(req, res, next)
);
app.use(express.urlencoded({ extended: false, limit: '110kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'code-review-api' }));
app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false
  }),
  authRoutes
);
app.use('/api/projects', projectRoutes);
app.use('/api/github', githubRoutes);
app.use(
  '/api/reviews',
  rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false
  }),
  reviewRoutes
);
app.get('/', (_req, res) => res.json({ status: 'ok', message: 'CodeSentryAI API is running.' }));
app.use((_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
app.use(errorHandler);

export default app;
