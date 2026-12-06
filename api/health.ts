import { createPublicVercelHandler } from '../server/vercelPublic.ts';
import { getHealthStatus } from '../server/handlers/health.ts';

export default createPublicVercelHandler(
  (_req, res) => {
    res.json(getHealthStatus());
  },
  { method: 'GET' }
);
