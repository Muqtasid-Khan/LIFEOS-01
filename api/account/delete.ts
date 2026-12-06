import { createVercelHandler } from '../../server/vercelAdapter.ts';
import { handleAccountDelete } from '../../server/handlers/account.ts';

export default createVercelHandler(handleAccountDelete, {
  method: 'POST',
  auth: true,
});
