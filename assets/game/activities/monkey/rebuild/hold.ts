import type { Act, Context, Step } from '../../../brain/behaviour';
import type { ChosenPose, MonkeyRequest } from '../../../ports/monkey';
import type { Outcome } from '../../../ports/motor';

// How often he looks whether the pose still makes sense.
const LOOK_MS = 100;

// Holds a pose for `ms`, or until `still` says no. The Motor is asked again for each look, which the
// picture does not see: the pose is the same before the next frame.
export function* hold(
    act: Act,
    pose: ChosenPose,
    ms: number,
    still: (context: Context) => boolean,
): Generator<Step<MonkeyRequest>, void, Outcome> {
    let context = act.context();
    const until = context.now + ms;
    while (context.now < until && still(context)) {
        yield {
            type: 'pose',
            pose,
            ms: Math.min(LOOK_MS, until - context.now),
        };
        context = act.context();
    }
}
