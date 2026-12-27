import { expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { mischief } from '../../../../assets/game/ports/mischief';

const block = { id: 0, kind: 'block' } as const;
const at = { x: 0, y: 0 };

// The source, on a clock of its own.
const watch = (): {
    events: EventBus<GameEvents>;
    after: (ms: number) => boolean | undefined;
    stop: () => void;
} => {
    const events = new EventBus<GameEvents>();
    let now = 0;
    const { source, stop } = mischief(events, () => now);
    return {
        events,
        after: (ms): boolean | undefined => {
            now += ms;
            return source().visitorBreaking;
        },
        stop,
    };
};

it('blames nobody on a page nobody touched', () => {
    expect(watch().after(0)).toBe(false);
});

it.each<[string, (events: EventBus<GameEvents>) => void]>([
    [
        'a blast',
        (events): void => {
            events.emit('bomb.exploded', { id: 1, at, radius: 1, freed: [] });
        },
    ],
    [
        'gravity',
        (events): void => {
            events.emit('gravity.changed', { zero: false });
        },
    ],
])('blames the visitor for 3 s after %s', (_what, act) => {
    const { events, after } = watch();
    after(500);
    act(events);

    expect(after(0)).toBe(true);
    expect(after(3000)).toBe(true);
    expect(after(1)).toBe(false);
});

it.each<
    [
        string,
        (events: EventBus<GameEvents>) => void,
        (events: EventBus<GameEvents>) => void,
    ]
>([
    [
        'he holds a piece, and once he drops it',
        (events): void => {
            events.emit('item.grabbed', { ...block, at });
        },
        (events): void => {
            events.emit('item.dropped', block);
        },
    ],
    [
        'he holds a piece, and once he throws it',
        (events): void => {
            events.emit('item.grabbed', { ...block, at });
        },
        (events): void => {
            events.emit('item.thrown', { ...block, speed: 20 });
        },
    ],
    [
        'he holds the monkey, and once he drops him',
        (events): void => {
            events.emit('monkey.grabbed', { at });
        },
        (events): void => {
            events.emit('monkey.dropped', undefined);
        },
    ],
    [
        'he holds the monkey, and once he throws him',
        (events): void => {
            events.emit('monkey.grabbed', { at });
        },
        (events): void => {
            events.emit('monkey.thrown', { speed: 20 });
        },
    ],
    [
        'his tornado blows, and once it is over',
        (events): void => {
            events.emit('tornado.started', { x: 0 });
        },
        (events): void => {
            events.emit('tornado.ended', undefined);
        },
    ],
])('blames the visitor as long as %s', (_when, begin, end) => {
    const { events, after } = watch();
    begin(events);
    expect(after(60_000)).toBe(true);

    end(events);
    expect(after(3000)).toBe(true);
    expect(after(1)).toBe(false);
});

it('blames him for the tornado while his hand comes and goes', () => {
    const { events, after } = watch();
    events.emit('tornado.started', { x: 0 });
    events.emit('item.grabbed', { ...block, at });
    events.emit('item.dropped', block);

    expect(after(60_000)).toBe(true);
});

it('hears nothing once it is stopped', () => {
    const { events, after, stop } = watch();
    stop();
    events.emit('item.grabbed', { ...block, at });
    events.emit('gravity.changed', { zero: true });

    expect(after(0)).toBe(false);
});
