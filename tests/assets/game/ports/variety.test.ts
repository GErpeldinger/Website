import { expect, it, vi } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { variety } from '../../../../assets/game/ports/variety';

const started = (
    id: string,
    over: Partial<GameEvents['behaviour.started']> = {},
): GameEvents['behaviour.started'] => ({
    actor: 'monkey',
    id,
    kind: 'activity',
    resumed: false,
    ...over,
});

it('draws the seed once, whatever happens on the page', () => {
    const random = vi.fn(() => 0.4);
    const { source } = variety(new EventBus<GameEvents>(), random);

    expect(source()).toStrictEqual({ seed: 0.4, starts: {} });
    expect(source().seed).toBe(0.4);
    expect(random).toHaveBeenCalledOnce();
});

it('counts how many times each of his behaviours started, not resumed, until it is stopped', () => {
    const events = new EventBus<GameEvents>();
    const { source, stop } = variety(events, () => 0);
    events.emit('behaviour.started', started('monkey/a'));
    const before = source();
    events.emit('behaviour.started', started('monkey/a'));
    events.emit('behaviour.started', started('monkey/b'));
    events.emit('behaviour.started', started('monkey/a', { resumed: true }));
    events.emit('behaviour.started', started('drone/a', { actor: 'drone' }));

    expect(source().starts).toEqual({ 'monkey/a': 2, 'monkey/b': 1 });
    expect(before.starts).toEqual({ 'monkey/a': 1 });
    stop();
    events.emit('behaviour.started', started('monkey/a'));
    expect(source().starts).toEqual({ 'monkey/a': 2, 'monkey/b': 1 });
});
