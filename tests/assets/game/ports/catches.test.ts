import { expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { catches } from '../../../../assets/game/ports/catches';
import { started } from './behaviour_events';

const letter = { id: 0, kind: 'letter' } as const;

it('counts the catches since each of his behaviours started, not resumed, until it is stopped', () => {
    const events = new EventBus<GameEvents>();
    const { source, stop } = catches(events);
    events.emit('item.caught', letter);
    expect(source()).toStrictEqual({ caughtSince: {} });

    events.emit('behaviour.started', started('monkey/a'));
    events.emit('behaviour.started', started('drone/a', { actor: 'drone' }));
    expect(source()).toStrictEqual({ caughtSince: { 'monkey/a': 0 } });

    events.emit('item.caught', letter);
    events.emit('behaviour.started', started('monkey/b'));
    events.emit('behaviour.started', started('monkey/a', { resumed: true }));
    events.emit('item.caught', letter);
    expect(source().caughtSince).toEqual({ 'monkey/a': 2, 'monkey/b': 1 });

    events.emit('behaviour.started', started('monkey/a'));
    expect(source().caughtSince).toEqual({ 'monkey/a': 0, 'monkey/b': 1 });

    stop();
    events.emit('item.caught', letter);
    events.emit('behaviour.started', started('monkey/c'));
    expect(source().caughtSince).toEqual({ 'monkey/a': 0, 'monkey/b': 1 });
});
