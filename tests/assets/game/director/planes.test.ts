import { expect, it, vi } from 'vitest';
import { planes } from '../../../../assets/game/director/planes';
import type { ScenarioGame } from '../../../../assets/game/director/scenarios';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';

it('sends the next airliner of the page over', () => {
    const events = new EventBus<GameEvents>();
    const wished = vi.fn();
    events.onAny(wished);

    planes
        .find(({ label }) => label === 'An airliner passes')
        ?.run({ events } as ScenarioGame);

    expect(wished).toHaveBeenCalledExactlyOnceWith(
        'plane.wished',
        { kind: 'airliner' },
        'director',
    );
});
