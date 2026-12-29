import { expect, it } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { visitorPresence } from '../../../../assets/game/ports/visitor';

it('says the visitor is idle from the moment it is told until he touches something', () => {
    const clock = new Clock({ maxStep: 60_000 });
    clock.tick(1000);
    const events = new EventBus<GameEvents>();
    const { source, touch, stop } = visitorPresence(events, clock);
    expect(source()).toStrictEqual({ visitorIdle: false, quietFor: 0 });

    clock.tick(15_000);
    events.emit('visitor.idle', undefined);
    expect(source()).toStrictEqual({ visitorIdle: true, quietFor: 15_000 });
    touch();
    expect(source()).toStrictEqual({ visitorIdle: false, quietFor: 0 });

    stop();
    events.emit('visitor.idle', undefined);
    expect(source()).toStrictEqual({ visitorIdle: false, quietFor: 0 });
});
