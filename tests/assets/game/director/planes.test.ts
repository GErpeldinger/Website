import { describe, expect, it, vi, type Mock } from 'vitest';
import {
    planes,
    sendJetOnceCrooked,
} from '../../../../assets/game/director/planes';
import type { ScenarioGame } from '../../../../assets/game/director/scenarios';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { cleanUpAfterEach, framesEvery, place } from './hand_fixture';

cleanUpAfterEach();

const listening = (): { events: EventBus<GameEvents>; wished: Mock } => {
    const events = new EventBus<GameEvents>();
    const wished = vi.fn();
    events.onAny(wished);
    return { events, wished };
};
const jet = ['plane.wished', { kind: 'jet' }, 'director'];

it.each([
    ['An airliner passes', 'airliner'],
    ['A fighter jet passes', 'jet'],
])('%s: sends the next one of the page over', (name, kind) => {
    const { events, wished } = listening();

    planes.find(({ label }) => label === name)?.run({ events } as ScenarioGame);

    expect(wished).toHaveBeenCalledExactlyOnceWith(
        'plane.wished',
        { kind },
        'director',
    );
});

describe('a jet once a piece hangs badly', () => {
    it('waits for one, then for him to be done with it', () => {
        const frames = framesEvery(100);
        const { events, wished } = listening();
        sendJetOnceCrooked(events);
        const link = place({ physics: 'link' });
        link.style.transform = 'translate(3px, 0px) rotate(0.3rad)';
        frames.step(100);

        link.style.transform = 'translate(0px, 0px) rotate(0.3rad)';
        frames.step(40);
        expect(wished).not.toHaveBeenCalled();
        frames.step(1);

        expect(wished.mock.calls).toEqual([jet]);
        expect(frames.pending()).toBe(0);
    });

    it('gives up after a minute', () => {
        const frames = framesEvery(100);
        const { events, wished } = listening();
        sendJetOnceCrooked(events);

        frames.step(599);
        expect(frames.pending()).toBe(1);
        frames.step(1);

        expect(frames.pending()).toBe(0);
        expect(wished).not.toHaveBeenCalled();
    });
});
