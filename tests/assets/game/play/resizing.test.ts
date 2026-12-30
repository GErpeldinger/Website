import { describe, expect, it } from 'vitest';
import type { GameTier } from '../../../../assets/game/tier/tier';
import { roofOf } from '../../../../assets/game/physics/roof_way';
import { layOn, pageOf, playOn, sizes, type Played } from './playing';

// Sixteen games a kind, each of some thirty seconds.
const LONG = { timeout: 60_000 };
const GAMES = 16;
const WINDOWS = ['1180x1080', '887x941', '1280x800', '1920x1080', '375x812'];
// Those with a way up without the hologram.
const LOW = ['320x568', '375x812', '480x667', '700x812', '844x390'];

interface Kind {
    calm: boolean;
    tier: GameTier;
    // The hologram is there.
    picture: boolean;
}

// He climbs to a place, and the window takes another size on the way or once he is there.
const resized = (seed: number, { calm, tier, picture }: Kind): Played => {
    const windows = picture ? WINDOWS : LOW;
    const size = windows[seed % windows.length] ?? '';
    const game = playOn(pageOf(size, picture), 11 + seed, calm, tier);
    const { perches } = game.world.climb;
    const to = perches[(seed * 7) % perches.length];
    game.events.emit('climb.wished', {
        to: to ? [{ x: to.x, y: to.y }] : [],
    });
    game.tick(20 + ((seed * 53) % 420));
    const next = sizes[(seed * 5 + 3) % sizes.length] ?? '';
    game.resize(pageOf(next, picture));
    return game;
};

describe('a window that takes another size as he climbs', LONG, () => {
    it.each<[string, Kind]>([
        ['full', { calm: false, tier: 'full', picture: true }],
        ['lite', { calm: false, tier: 'lite', picture: false }],
        ['reduced motion', { calm: true, tier: 'full', picture: true }],
    ])('leaves him in no move without an end (%s)', (_, kind) => {
        for (let seed = 0; seed < GAMES; seed++) {
            const game = resized(seed, kind);
            const { until, motor, errors } = game;
            const isStill = (): boolean =>
                !motor.busy &&
                game.world.climb.state !== 'climbing' &&
                game.world.resting;
            expect(until(isStill, 40), String(seed)).toBe(true);
            expect(errors, String(seed)).toEqual([]);
        }
    });

    it('leaves him on the roof he sits on, wherever that is in the new one', () => {
        for (const [from, to] of [
            ['1280x800', '1180x1080'],
            ['1180x1080', '887x941'],
            ['887x941', '1920x1080'],
        ] as const) {
            const game = playOn(pageOf(from), 5);
            const [roof] = game.world.climb.perches.filter(
                ({ far }) => far === true,
            );
            const { motor, events, until, tick } = game;
            const way = { onto: '' };
            game.world.climb.passed = ({ id }): void => {
                const { roofs } = game.page.backdrop;
                way.onto = (roofs && roofOf(roofs, id))?.onto ?? '';
            };
            events.emit('climb.wished', {
                to: roof ? [{ x: roof.x, y: roof.y }] : [],
            });
            expect(until(() => motor.onRoof, 30)).toBe(true);
            const page = pageOf(to);
            game.resize(page);
            tick(5);
            expect(motor.onRoof).toBe(true);
            // His soles are on the line of that same roof.
            const { eye, all } = page.backdrop.roofs ?? { all: [] };
            const line = all.find(({ onto }) => onto === way.onto)?.line ?? [];
            const seen = line.map(({ x, z }) =>
                eye
                    ? eye.center +
                      (x - eye.center) * (eye.focal / (eye.focal + z))
                    : 0,
            );
            const { x } = game.monkey.position;
            expect(x).toBeGreaterThan(Math.min(...seen));
            expect(x).toBeLessThan(Math.max(...seen));
        }
    });

    // The same size with no hologram: it went out.
    it.each([
        ['LinkedIn', '1280x800', true],
        ['GitHub', '1180x1080', true],
        ['LinkedIn', '887x941', false],
        ['GitHub', '887x941', false],
    ])(
        'has him back on the floor when he was leaping off a roof to %s (%s, picture: %s)',
        (text, to, picture) => {
            const id = pageOf('887x941').specs.findIndex(
                (spec) => spec.text === text,
            );
            const game = layOn('887x941', id);
            const { until, tick, pose, names } = game;
            const leaps = (): boolean => game.monkey.away && pose() === 'climb';
            expect(until(leaps, 20)).toBe(true);
            const before = names('cig.lost').length;
            game.resize(pageOf(to, picture));
            tick();
            expect(game.monkey.away).toBe(false);
            expect(game.monkey.onFloor).toBe(true);
            tick(120);
            expect(game.monkey.onFloor).toBe(true);
            expect(names('cig.lost')).toHaveLength(before);
        },
    );
});
