import { createVercelHandler } from '../../server/vercelAdapter.ts';
import { handleAccountExport } from '../../server/handlers/account.ts';

export default createVercelHandler(handleAccountExport, {
  method: 'POST',
  auth: true,
});
