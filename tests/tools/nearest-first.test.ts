import { describe, expect, it } from 'vitest';
import { nearestFirst, onlySource } from '../../config/tools/nearest-first.ts';

const files = (...paths: string[]): { moduleId: string }[] =>
    paths.map((path) => ({ moduleId: `/app/${path}` }));

describe('nearestFirst', () => {
    it('puts the mirrored test first, then its folder, then the others, each from the shortest', () => {
        const sorted = nearestFirst(
            files(
                'tests/assets/game/long.test.ts',
                'tests/assets/game/physics/world.test.ts',
                'tests/assets/game/physics/deep/a.test.ts',
                'tests/assets/game/physics/edge.test.ts',
                'tests/assets/game/short.test.ts',
            ),
            'assets/game/physics/edge.ts',
        );
        expect(sorted).toEqual(
            files(
                'tests/assets/game/physics/edge.test.ts',
                'tests/assets/game/physics/deep/a.test.ts',
                'tests/assets/game/physics/world.test.ts',
                'tests/assets/game/short.test.ts',
                'tests/assets/game/long.test.ts',
            ),
        );
    });

    it('keeps every file when none is near', () => {
        const others = files('tests/assets/b.test.ts', 'tests/tools/a.test.ts');
        expect(nearestFirst(others, 'assets/game/x/y.ts')).toEqual(
            others.toReversed(),
        );
    });
});

describe('onlySource', () => {
    it('is the mutated file, from the root', () => {
        expect(
            onlySource({
                root: '/app/.cache/stryker/tmp/sandbox-1',
                related: [
                    '/app/.cache/stryker/tmp/sandbox-1/assets/game/clock/clock.ts',
                ],
            }),
        ).toBe('assets/game/clock/clock.ts');
    });

    it('is nothing in a plain run, or for several files', () => {
        expect(onlySource({ root: '/app' })).toBeUndefined();
        expect(onlySource({ root: '/app', related: [] })).toBeUndefined();
        expect(
            onlySource({ root: '/app', related: ['/app/a.ts', '/app/b.ts'] }),
        ).toBeUndefined();
    });
});
