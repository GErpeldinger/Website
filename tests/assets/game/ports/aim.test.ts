import { expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { aim } from '../../../../assets/game/ports/aim';

it('has every throw go wrong as the director wishes, until his cigarette is lit', () => {
    const events = new EventBus<GameEvents>();
    const { source, stop } = aim(events);
    expect(source()).toStrictEqual({});

    events.emit('misses.wished', { how: 'planted' });
    expect(source()).toEqual({ wishedMiss: 'planted' });
    events.emit('misses.wished', { how: 'turned' });
    expect(source()).toEqual({ wishedMiss: 'turned' });
    events.emit('cig.lit', undefined);
    expect(source()).toStrictEqual({});

    stop();
    events.emit('misses.wished', { how: 'planted' });
    expect(source()).toStrictEqual({});
});
