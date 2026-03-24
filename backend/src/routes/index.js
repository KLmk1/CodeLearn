import { Router } from 'express';

import { authRouter } from '../modules/auth/auth.routes.js';
import { contestsRouter } from '../modules/contests/contests.routes.js';
import { groupsRouter } from '../modules/groups/groups.routes.js';
import { problemsRouter } from '../modules/problems/problems.routes.js';
import { statsRouter } from '../modules/stats/stats.routes.js';
import { studentsRouter } from '../modules/students/students.routes.js';
import { submissionsRouter } from '../modules/submissions/submissions.routes.js';

const apiRouter = Router();

apiRouter.get('/', (req, res) => {
  res.status(200).json({
    service: 'codelearn-api',
    status: 'ok',
    modules: ['auth', 'problems', 'submissions', 'groups', 'contests', 'students', 'stats'],
  });
});

apiRouter.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    scope: 'api',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/problems', problemsRouter);
apiRouter.use('/submissions', submissionsRouter);
apiRouter.use('/groups', groupsRouter);
apiRouter.use('/contests', contestsRouter);
apiRouter.use('/students', studentsRouter);
apiRouter.use('/stats', statsRouter);

export { apiRouter };
