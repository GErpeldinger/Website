import { expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { aim } from '../../../../assets/game/ports/aim';

it('misses every throw from when the director wishes it until his cigarette is lit', () => {
    const events = new EventBus<GameEvents>();
    const { source, stop } = aim(events);
    expect(source()).toEqual({ missesAll: false });

    events.emit('misses.wished', undefined);
    expect(source()).toEqual({ missesAll: true });
    events.emit('cig.lit', undefined);
    expect(source()).toEqual({ missesAll: false });

    stop();
    events.emit('misses.wished', undefined);
    expect(source()).toEqual({ missesAll: false });
});
