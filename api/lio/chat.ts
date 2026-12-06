import { createVercelHandler } from '../../server/vercelAdapter.ts';
import { handleLioChatRequest } from '../../server/handlers/lio.ts';

export default createVercelHandler(handleLioChatRequest, {
  method: 'POST',
  auth: true,
  maxRequests: 60,
});
