import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { line } from '../../../../assets/game/director/line';
import type { ScenarioGame } from '../../../../assets/game/director/scenarios';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { cleanUpAfterEach, framesEvery } from './hand_fixture';

cleanUpAfterEach();
type Wish = GameEvents['line.wished'];
let events: EventBus<GameEvents>;
let wished: Wish[];

beforeEach(() => {
    events = new EventBus();
    wished = [];
    events.on('line.wished', (wish) => {
        wished.push(wish);
    });
    document.body.innerHTML = '<canvas class="hologram"></canvas>';
});
afterEach(() => {
    vi.unstubAllGlobals();
});

const run = (name: string): unknown =>
    line
        .find(({ label }) => label === name)
        ?.run({ events } as unknown as ScenarioGame);

describe.each(line)('$label', ({ label, note }) => {
    it('says that it stands in for the visitors', () => {
        expect(note).toMatch(/^Stand-in: .{60,}/);
    });

    it('says why nothing comes', () => {
        const frames = framesEvery(100);
        vi.stubGlobal('matchMedia', () => ({ matches: true }));
        expect(run(label)).toBe('No jolt runs under reduced motion.');
        document.body.innerHTML = '';
        expect(run(label)).toBe('There is no hologram, so no wire.');
        expect(wished).toEqual([]);
        expect(frames.pending()).toBe(0);
    });
});

describe('the line of the director', () => {
    it('has ten swallows, a jolt every 3 s, then those who are there', () => {
        const frames = framesEvery(100);
        expect(run('Jolts under ten swallows')).toBeUndefined();
        expect(wished).toEqual([{ online: 10 }]);
        frames.step(49);
        expect(wished).toHaveLength(1);
        frames.step(1);
        expect(wished).toEqual([{ online: 10 }, { jolt: 'box' }]);
        frames.step(29);
        expect(wished).toHaveLength(2);
        frames.step(1);
        expect(wished[2]).toEqual({ jolt: 'edge' });
        frames.step(219);
        expect(wished).toHaveLength(7);
        frames.step(1);
        expect(wished.slice(-2)).toEqual([{ jolt: 'box' }, { online: null }]);
        expect(frames.pending()).toBe(0);
    });

    it('has five jolts a second for 6 s in a storm, one in five from here', () => {
        const frames = framesEvery(100);
        run('A storm on the wire');
        frames.step(50 + 57);
        expect(wished).toHaveLength(1 + 29);
        frames.step(1);
        const jolts = wished.slice(1).map(({ jolt }) => jolt);
        expect(jolts).toHaveLength(30);
        expect(jolts.filter((from) => from === 'box')).toHaveLength(6);
        expect(jolts.slice(0, 6)).toEqual([
            'box',
            'edge',
            'edge',
            'edge',
            'edge',
            'box',
        ]);
        frames.step(291);
        expect(wished).toHaveLength(31);
        frames.step(1);
        expect(wished.at(-1)).toEqual({ online: null });
    });
});
