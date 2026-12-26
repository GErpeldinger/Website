import { wait, type Act, type Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';

// In zero gravity he never lands: he has this long, looking again this often, in ms.
const LANDING = 2000;
const LOOK = 100;

// Waits until he is on his feet: super-monkey may start in the middle of a jump, and ends high up.
export function* landed(act: Act): Run<MonkeyRequest> {
    for (
        let waited = 0;
        waited < LANDING && act.context().grounded !== true;
        waited += LOOK
    ) {
        yield wait(LOOK);
    }
}
