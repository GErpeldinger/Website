import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { materials } from '../../../../assets/game/projection/materials';
import type { Scene, Shape } from '../../../../assets/game/projection/scene';

// A scene is a file, and its type is only claimed: this reads every value the shapes will use.
const scenes: [string, Scene][] = [['the house', HOUSE]];

// The numbers each list of points is made of.
const sizes: Partial<Record<string, number>> = {
    points: 3,
    corners: 3,
    center: 3,
    from: 3,
    to: 3,
    at: 3,
    foot: 3,
};

const required: Record<Shape['kind'], string[]> = {
    line: ['points', 'role'],
    face: ['corners', 'material'],
    opening: ['frame', 'z', 'panes', 'material', 'pane'],
    box: ['corners', 'role', 'material'],
    rake: ['from', 'to', 'count', 'height'],
    ring: ['center', 'radius', 'role'],
    pipe: ['points', 'radius'],
    pole: ['foot', 'height', 'radius'],
    wire: ['from', 'to', 'sag', 'role'],
    grille: ['rows', 'z'],
    text: ['text', 'at', 'height'],
    sign: ['text', 'box', 'z'],
    pine: ['places', 'light'],
    poplar: ['places', 'light'],
    bare: ['places', 'light'],
    ivy: ['places', 'leaf', 'light'],
    hedge: ['from', 'to', 'height', 'light'],
    ground: ['sides', 'drive'],
};

describe.each(scenes)('the scene of %s', (_name, scene) => {
    const shapes = scene.objects.flatMap((object) =>
        object.shapes.map(
            (shape) =>
                [object, shape as unknown as Record<string, unknown>] as const,
        ),
    );

    it('gives each shape what it needs', () => {
        for (const [, shape] of shapes) {
            const kind = shape.kind as Shape['kind'];
            expect(Object.keys(shape)).toEqual(
                expect.arrayContaining(required[kind]),
            );
        }
    });

    it('writes its points with three numbers', () => {
        for (const [, shape] of shapes) {
            // A hedge stands on the floor, and a box has its two corners in one list.
            const flat = ['hedge', 'box'].includes(String(shape.kind));
            for (const [key, value] of flat ? [] : Object.entries(shape)) {
                const size = sizes[key];
                const list = value as number[] | number[][];
                if (size !== undefined) {
                    const points = Array.isArray(list[0]) ? list : [list];
                    for (const point of points) {
                        expect(point).toHaveLength(size);
                    }
                }
            }
        }
    });

    it('only names colors it has, and materials there are', () => {
        for (const [object, shape] of shapes) {
            for (const key of ['color', 'leaf', 'pane', 'bars', 'drive']) {
                expect(Object.keys(scene.colors)).toContain(
                    shape[key] ?? object.color,
                );
            }
            expect(Object.keys(materials)).toContain(shape.material ?? 'none');
        }
        for (const { light, strength } of Object.values(scene.colors)) {
            expect(light).toMatch(/^#[0-9a-f]{6}$/);
            expect(strength).toBeGreaterThanOrEqual(0);
            expect(strength).toBeLessThanOrEqual(1);
        }
    });

    it('has the colors of its boxes and of its line, and a wire for the birds', () => {
        const { meters, line } = scene;
        expect(Object.keys(scene.colors)).toEqual(
            expect.arrayContaining([
                meters?.color,
                line?.glow,
                line?.core,
                ...Object.values(line?.birds ?? { missing: '' }),
            ]),
        );
        expect(Object.keys(materials)).toContain(meters?.material);
        const { shapes: parts = [] } =
            scene.objects.find(({ name }) => name === line?.object) ?? {};
        expect(parts.map(({ kind }) => kind)).toEqual(
            expect.arrayContaining(['pole', 'wire']),
        );
        const seats = line?.seats ?? [];
        expect(seats).toHaveLength(10);
        // Two birds don't touch.
        const inOrder = seats.toSorted((a, b) => a - b);
        for (const [i, seat] of inOrder.slice(1).entries()) {
            expect(seat - (inOrder[i] ?? NaN)).toBeGreaterThan(0.4);
        }
    });

    it('has places for the birds to go to, on what it shows and out of sight', () => {
        const { perches = [], beyond = [] } = scene.line ?? {};
        expect(perches.length).toBeGreaterThan(10);
        expect(new Set(perches.map(({ name }) => name)).size).toBe(
            perches.length,
        );
        for (const { at } of perches) {
            expect(at).toHaveLength(3);
            expect(at[1]).toBeGreaterThan(scene.floor);
        }
        expect(beyond.length).toBeGreaterThan(1);
        for (const [, , z] of beyond) {
            // A bird of 42 cm is 2 px long there on a large screen.
            expect(z).toBeGreaterThan(200);
        }
    });

    it('gives its squirrel a coat, and runs with places to stop at', () => {
        const squirrel = scene.life?.squirrel;
        const {
            coat = '',
            belly = '',
            runs = [],
            covers = [],
        } = squirrel ?? {};
        expect(Object.keys(scene.colors)).toEqual(
            expect.arrayContaining([coat, belly]),
        );
        expect(new Set(runs.map(({ name }) => name)).size).toBe(runs.length);
        for (const { path } of runs) {
            expect(path.length).toBeGreaterThan(1);
            for (const { at, stay = 'look' } of path) {
                expect(at).toHaveLength(3);
                // Never under the grass.
                expect(at[1]).toBeGreaterThanOrEqual(scene.floor);
                expect(['pause', 'look', 'nibble']).toContain(stay);
            }
            expect(
                path.some(({ stay }) => stay === 'look' || stay === 'nibble'),
            ).toBe(true);
        }
        for (const { box } of covers) {
            expect(box).toHaveLength(6);
        }
    });
});
