import { router, json } from '@appdeploy/sdk';
import { learnRoutes } from './routes-learn';
import { orgRoutes } from './routes-org';
import { moreRoutes } from './routes-more';
import { assistRoutes } from './assist';
import { communityRoutes } from './community';
import { motionRoutes } from './motion';
import { signSpeakRoutes } from './signspeak';

// Routes live in themed modules so each file stays small and readable.
export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],
  ...learnRoutes,
  ...orgRoutes,
  ...moreRoutes,
  ...assistRoutes,
  ...communityRoutes,
  ...motionRoutes,
  ...signSpeakRoutes
});
