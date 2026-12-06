import { createVercelHandler } from '../server/vercelAdapter.ts';
import { handleAssistantRequest } from '../server/handlers/assistant.ts';

export default createVercelHandler(handleAssistantRequest, {
  method: 'POST',
  auth: true,
  maxRequests: 25,
});
