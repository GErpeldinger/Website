import { expect, it } from 'vitest';
import { sight } from '../../../../../../assets/game/activities/monkey/search/sight';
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

it.each(Object.keys(world))('is nothing without `%s`', (field) => {
    expect(sight(knowing({ ...world, [field]: undefined }))).toBeUndefined();
});

it('tells who has it, and whether super-monkey is to end that', () => {
    const inHand = { ...world, cigaretteHeld: true };
    const tooHigh = {
        ...inHand,
        cigaretteOutOfReach: true,
        reducedMotion: false,
        deviceTier: 'full',
    } as const;

    expect(sight(knowing(world))?.hold).toBe('none');
    expect(sight(knowing(inHand))?.hold).toBe('visitor');
    expect(sight(knowing(tooHigh))?.hold).toBe('withheld');
    expect(sight(knowing({ ...tooHigh, deviceTier: 'lite' }))?.hold).toBe(
        'visitor',
    );
    expect(sight(knowing({ ...tooHigh, cigaretteHeld: false }))?.hold).toBe(
        'none',
    );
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
