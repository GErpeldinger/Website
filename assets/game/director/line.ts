import { prefersReducedMotion } from '../page/page';
import { after } from './hand';
import type { Scenario, ScenarioGame } from './scenarios';

// As many as the wire has seats for: the visitors really online are often one.
const TEN = 10;
// By then the ten have come, and what comes next shows on a full wire.
const COME_MS = 5000;

// Has ten swallows on the wire for that long, then runs jolts along it, that far apart. One in five is his own.
const jolts =
    (count: number, apart: number, lasts: number) =>
    ({ events }: ScenarioGame): string | undefined => {
        if (!document.querySelector('.hologram')) {
            return 'There is no hologram, so no wire.';
        }
        if (prefersReducedMotion()) {
            return 'No jolt runs under reduced motion.';
        }
        events.emit('line.wished', { online: TEN }, 'director');
        for (let i = 0; i < count; i += 1) {
            after(COME_MS + i * apart, () => {
                const jolt = i % 5 === 0 ? 'box' : 'edge';
                events.emit('line.wished', { jolt }, 'director');
            });
        }
        after(lasts, () => {
            events.emit('line.wished', { online: null }, 'director');
        });
        return undefined;
    };

// It takes other visitors, and many: these stand in for them.
export const line: readonly Scenario[] = [
    {
        label: 'Jolts under ten swallows',
        note: 'Stand-in: ten swallows as if ten visitors were online, then a jolt every 3 s, six times. Each feels it in its own way.',
        run: jolts(6, 3000, 30_000),
    },
    {
        label: 'A storm on the wire',
        note: 'Stand-in: the same ten, then five jolts a second for 6 s. They leave for the roof, the bins, the trees or over the forest, one tries the wire after 6 s of quiet, the others follow. Fewer once 40 s have passed.',
        run: jolts(30, 200, 40_000),
    },
];
