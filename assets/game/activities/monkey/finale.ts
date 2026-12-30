import { defineBehaviour, type Context } from '../../brain/behaviour';
import type { Finale } from '../../events/game_events';
import type { ChosenPose, MonkeyRequest } from '../../ports/monkey';
import { hold } from './rebuild/hold';
import repertoire from './rebuild/repertoire.json';
import { piecesOut } from './rebuild/state';

const { frame, dust, light, bow } = repertoire.finale;

// What he says as each begins, and the poses he takes, for so long. The letter's is over once it has
// landed: only the word is left.
const ENDINGS: Record<
    Finale,
    { line: string; poses: readonly (readonly [ChosenPose, number])[] }
> = {
    frame: { line: 'doneFrame', poses: [['frame', frame]] },
    light: {
        line: 'done',
        poses: [
            ['dust', dust],
            ['light', light],
        ],
    },
    bow: { line: 'doneBow', poses: [['bow', bow]] },
    letter: { line: 'doneLetter', poses: [] },
};

const isWhole = (context: Context): boolean => piecesOut(context) === 0;

// Nobody has touched the page or him, and nothing has lifted him off his feet, which touch nothing
// where nothing weighs.
const undisturbed = (context: Context): boolean =>
    isWhole(context) &&
    context.free !== false &&
    (context.grounded !== false || context.zeroGravity === true);

// The visitor may take it from him meanwhile.
const canLight = (context: Context): boolean =>
    undisturbed(context) && context.hasCigarette !== false;

// The page is whole after a hurried rebuild: he says so and takes his pose, facing the page, until
// it is over or something happens. It does not resume, and a pressed Rebuild (62) cuts it: what
// breaks from here on is another rebuild. The search for his cigarette (60) comes after.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 61,
    triggers: ['rebuild.finished'],
    canStart: isWhole,
    lines: Object.values(ENDINGS).map(({ line }) => line),
    *run(
        {
            trigger,
            zeroGravity,
            deviceTier,
            hasCigarette,
            monkeyX = 0,
            pageWidth = 0,
        },
        act,
    ) {
        const asked =
            trigger?.name === 'rebuild.finished' && zeroGravity !== true
                ? trigger.payload.finale
                : 'frame';
        // The frame when the director starts it with no event, where nothing weighs, and when he has
        // no cigarette to light: he goes back to looking for it.
        const { line, poses } =
            ENDINGS[
                asked === 'light' && hasCigarette === false ? 'frame' : asked
            ];
        act.say(line, undefined, { force: true });
        for (const [pose, ms] of poses) {
            // Its puffs are particles, which the lite tier goes without.
            if (pose === 'dust' && deviceTier === 'lite') {
                continue;
            }
            yield {
                type: 'face',
                direction: monkeyX < pageWidth / 2 ? 'right' : 'left',
            };
            yield* hold(
                act,
                pose,
                ms,
                pose === 'light' ? canLight : undisturbed,
            );
        }
    },
});
