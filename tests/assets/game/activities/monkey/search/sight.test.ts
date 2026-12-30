import { expect, it } from 'vitest';
import {
    isOnRoof,
    sight,
} from '../../../../../../assets/game/activities/monkey/search/sight';
import { knowing } from '../acting';

const world = {
    cigarette: { x: 600, y: 580 },
    monkeyX: 300,
    monkeyTop: 630,
    onFloor: true,
    pageWidth: 1000,
};

it('is how far the cigarette is from him, across and over his head', () => {
    expect(sight(knowing(world))).toMatchObject({ x: 600, dx: 300, above: 50 });
    expect(
        sight(knowing({ ...world, monkeyX: 700, monkeyTop: 500 })),
    ).toMatchObject({ x: 600, dx: -100, above: -80 });
});

it.each([
    { cigarette: 5, x: 20 },
    { cigarette: 997, x: 980 },
])(
    'stops where he can stand against a wall: at $x for $cigarette',
    ({ cigarette, x }) => {
        const seen = sight(
            knowing({ ...world, cigarette: { x: cigarette, y: 0 } }),
        );

        expect(seen).toMatchObject({ x, dx: x - 300 });
    },
);

it('is how far it is for him: in his own px, from his place on the page', () => {
    const big = { ...world, monkeyScale: 1.5 };

    expect(sight(knowing(big))).toMatchObject({
        x: 600,
        dx: 200,
        above: 50 / 1.5,
        monkeyX: 300,
        monkeyTop: 630,
        scale: 1.5,
    });
    expect(sight(knowing(world))?.scale).toBe(1);
    const against = (x: number): number | undefined =>
        sight(knowing({ ...big, cigarette: { x, y: 580 } }))?.x;
    expect(against(5)).toBe(30);
    expect(against(997)).toBe(970);
});

it.each(Object.keys(world))('is nothing without `%s`', (field) => {
    expect(sight(knowing({ ...world, [field]: undefined }))).toBeUndefined();
});

it('tells who has it, where, and whether super-monkey is to end that', () => {
    const inHand = { ...world, cigaretteHeld: true };
    const able = { reducedMotion: false, deviceTier: 'full' } as const;
    const tooHigh = {
        ...inHand,
        cigaretteOutOfReach: true,
        cigaretteUp: true,
        ...able,
    };
    const told = (held: boolean, up: boolean, withheld: boolean): object => ({
        held,
        up,
        withheld,
    });

    expect(sight(knowing({ ...world, ...able }))).toMatchObject(
        told(false, false, false),
    );
    expect(sight(knowing({ ...inHand, ...able }))).toMatchObject(
        told(true, false, false),
    );
    expect(sight(knowing(tooHigh))).toMatchObject(told(true, false, true));
    expect(sight(knowing({ ...tooHigh, deviceTier: 'lite' }))).toMatchObject(
        told(true, false, false),
    );
    expect(sight(knowing({ ...tooHigh, cigaretteHeld: false }))).toMatchObject(
        told(false, true, true),
    );
    expect(
        sight(
            knowing({ ...tooHigh, cigaretteHeld: false, reducedMotion: true }),
        ),
    ).toMatchObject(told(false, true, false));
});

it('tells one that lies on something from one at his feet, 55 px under the top of his head', () => {
    const at = (y: number): unknown =>
        sight(knowing({ ...world, cigarette: { x: 600, y } }));

    expect(at(684.9)).toMatchObject({ raised: true });
    expect(at(685)).toMatchObject({ raised: false });
});

it('tells the time, and how much of it the search was not suspended for', () => {
    const away = { 'monkey/search': 400, 'monkey/rebuild': 9000 };

    expect(sight(knowing({ ...world, now: 5000 }))).toMatchObject({
        now: 5000,
        searched: 5000,
    });
    expect(sight(knowing({ ...world, now: 5000, away }))).toMatchObject({
        now: 5000,
        searched: 4600,
    });
});

it('tells one that lies lower than his feet, 95 px under the top of his head', () => {
    const at = (y: number): unknown =>
        sight(knowing({ ...world, cigarette: { x: 600, y } }));

    expect(at(725)).toMatchObject({ below: false });
    expect(at(725.1)).toMatchObject({ below: true });
});

it.each([
    [{ grounded: true }, true],
    [{ hanging: true }, true],
    [{ grounded: false, hanging: false }, false],
    [{}, false],
    [{ grounded: true, onFloor: true }, false],
])('tells whether he is up on a piece: %o', (known, onPiece) => {
    expect(
        sight(knowing({ ...world, onFloor: false, ...known })),
    ).toMatchObject({ onPiece });
});

it('tells a roof from the armchair and from a piece', () => {
    const on = (over: Parameters<typeof knowing>[0]): boolean =>
        isOnRoof(knowing(over));

    expect(on({ inBackground: true, seats: [-1] })).toBe(true);
    expect(on({ inBackground: true, seats: [] })).toBe(false);
    expect(on({ inBackground: true })).toBe(false);
    expect(on({ inBackground: false, seats: [3] })).toBe(false);
});

it('tells the picture from the page', () => {
    expect(sight(knowing({ ...world, inBackground: true }))?.away).toBe(true);
    expect(sight(knowing({ ...world, inBackground: false }))?.away).toBe(false);
    expect(sight(knowing(world))?.away).toBe(false);
});
