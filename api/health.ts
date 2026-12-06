import { createVercelHandler } from '../server/vercelAdapter.ts';
import { getHealthStatus } from '../server/handlers/health.ts';

export default createVercelHandler(
  (_req, res) => {
    res.json(getHealthStatus());
  },
  { method: 'GET', auth: false }
);
