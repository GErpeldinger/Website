import { expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { visitorPresence } from '../../../../assets/game/ports/visitor';

it('says the visitor is idle from the moment it is told until he touches something', () => {
    const events = new EventBus<GameEvents>();
    const { source, touch, stop } = visitorPresence(events);
    expect(source()).toStrictEqual({ visitorIdle: false });

    events.emit('visitor.idle', undefined);
    expect(source()).toStrictEqual({ visitorIdle: true });
    touch();
    expect(source()).toStrictEqual({ visitorIdle: false });

    stop();
    events.emit('visitor.idle', undefined);
    expect(source()).toStrictEqual({ visitorIdle: false });
});
