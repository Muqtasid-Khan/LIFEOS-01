import { createVercelHandler } from '../../server/vercelAdapter.ts';
import { getSessionStatus } from '../../server/handlers/session.ts';

export default createVercelHandler(
  (req, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    res.json(getSessionStatus(req.user));
  },
  { method: 'GET', auth: true }
);
