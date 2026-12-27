import type { Context } from '../../../brain/behaviour';
import type { DeliveryPath } from '../../../ports/monkey';

// How pieces sent now go home: the visitor may have switched gravity off since the number was chosen,
// and only a straight path makes sense then.
export const pathHome = (
    path: DeliveryPath,
    { zeroGravity }: Context,
): DeliveryPath => (zeroGravity === true ? 'straight' : path);
