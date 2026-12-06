import { createVercelHandler } from '../../server/vercelAdapter.ts';
import { handleCreateFamilyInvite } from '../../server/handlers/familyInvite.ts';

export default createVercelHandler(handleCreateFamilyInvite, {
  method: 'POST',
  auth: true,
});
