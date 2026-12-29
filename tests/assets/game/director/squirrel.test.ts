import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type Mock,
} from 'vitest';
import type { ScenarioGame } from '../../../../assets/game/director/scenarios';
import { squirrel } from '../../../../assets/game/director/squirrel';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { cleanUpAfterEach, framesEvery } from './hand_fixture';

cleanUpAfterEach();
let events: EventBus<GameEvents>;
let wished: Mock;
let bomb: Mock;
let inBackground: boolean;

beforeEach(() => {
    events = new EventBus();
    wished = vi.fn();
    events.onAny(wished);
    bomb = vi.fn();
    inBackground = false;
    document.body.innerHTML = '<canvas class="hologram"></canvas>';
});
afterEach(() => {
    delete document.documentElement.dataset.timeOfDay;
    vi.unstubAllGlobals();
});

const run = (name: string): unknown =>
    squirrel
        .find(({ label }) => label === name)
        ?.run({ events, bomb, inBackground } as unknown as ScenarioGame);
const call = ['squirrel.wished', {}, 'director'];

describe.each(squirrel)('$label', ({ label, note }) => {
    it('calls the squirrel, and says what to look at', () => {
        framesEvery(100);
        expect(run(label)).toBeUndefined();
        expect(wished.mock.calls).toEqual([call]);
        expect(note?.length).toBeGreaterThan(40);
    });

    it('says why it does not come', () => {
        const frames = framesEvery(100);
        inBackground = true;
        expect(run(label)).toBe('The monkey is in its garden.');
        document.documentElement.dataset.timeOfDay = 'night';
        expect(run(label)).toBe('It sleeps at night.');
        vi.stubGlobal('matchMedia', () => ({ matches: true }));
        expect(run(label)).toBe('It stays away under reduced motion.');
        document.body.innerHTML = '';
        expect(run(label)).toBe('There is no hologram for it to live in.');
        expect(wished).not.toHaveBeenCalled();
        expect(frames.pending()).toBe(0);
    });
});

describe('the bomb that scares it off', () => {
    it('blows where it is, once it has sat up', () => {
        const frames = framesEvery(100);
        run('A squirrel is scared off');
        const it = document.createElement('canvas');
        it.className = 'squirrel';
        vi.spyOn(it, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(100, 200, 40, 60),
        );
        document.body.append(it);
        vi.stubGlobal('scrollX', 5);
        vi.stubGlobal('scrollY', 7);
        frames.step(25);
        expect(bomb).not.toHaveBeenCalled();
        frames.step(2);
        expect(bomb).toHaveBeenCalledExactlyOnceWith({ x: 125, y: 237 });
    });

    it('does not blow if it is gone', () => {
        const frames = framesEvery(100);
        run('A squirrel is scared off');
        frames.step(30);
        expect(bomb).not.toHaveBeenCalled();
    });
});
