import { describe, expect, it, vi } from 'vitest';
import { Garden } from '../../../../assets/game/hologram/garden';
import { HOUSE } from '../../../../assets/game/projection/house';
import type { PageBox } from '../../../../assets/game/projection/meters';
import { placeIn } from '../../../../assets/game/projection/places';
import { roofsIn } from '../../../../assets/game/projection/roofs';
import { scaleOn } from '../../../../assets/game/projection/stature';
import { viewOf, type Page } from '../../../../assets/game/projection/view';

// The real ones: this counts their calls.
vi.mock('../../../../assets/game/projection/places', { spy: true });
vi.mock('../../../../assets/game/projection/roofs', { spy: true });

const DESKTOP = {
    page: { width: 1280, height: 800, ground: 696 },
    boxes: [
        { x: 1137.6, y: 618, width: 58, height: 56 },
        { x: 1204.6, y: 608, width: 60, height: 66 },
    ],
};
const PHONE = {
    page: { width: 375, height: 812, ground: 700 },
    boxes: [
        { x: 269, y: 636, width: 38, height: 42 },
        { x: 312, y: 624, width: 58, height: 54 },
    ],
};

const gardenOn = (
    at: { page: Page; boxes: PageBox[] } = DESKTOP,
): {
    at: { page: Page; boxes: PageBox[] };
    garden: Garden;
    page: ReturnType<typeof vi.fn<() => Page>>;
    boxes: ReturnType<typeof vi.fn<() => PageBox[]>>;
} => {
    const now = { ...at };
    const page = vi.fn(() => now.page);
    const boxes = vi.fn(() => now.boxes);
    const garden = new Garden({ scene: HOUSE, page, boxes });
    return { at: now, garden, page, boxes };
};

describe('the picture for who walks in it', () => {
    it('is in his own px', () => {
        const { at, garden } = gardenOn(PHONE);
        const { scenery } = garden;
        expect(scenery.scale).toBe(1);
        const { page } = DESKTOP;
        at.page = page;
        expect(scenery.scale).toBeCloseTo(scaleOn(page));
        expect(scenery.scale).toBeGreaterThan(1.2);
        expect(scenery.roofs?.eye.focal).toBeCloseTo(
            viewOf(page, HOUSE).focal / scenery.scale,
        );
    });

    it('has the places he can go to, for someone that high', () => {
        const { scenery } = gardenOn().garden;
        expect(scenery.names).toEqual(['armchair']);
        const seat = scenery.place('armchair', 70);
        expect(seat?.rest.size).toBeCloseTo(
            2 * (scenery.place('armchair', 140)?.rest.size ?? 0),
        );
        expect(scenery.place('moon', 70)).toBeUndefined();
    });

    it('has no place that a box stands before', () => {
        const { at, garden } = gardenOn(PHONE);
        expect(garden.scenery.names).toEqual([]);
        expect(garden.scenery.place('armchair', 70)).toBeUndefined();
        at.boxes = [];
        garden.moved();
        expect(garden.scenery.names).toEqual(['armchair']);
    });

    it('has the ways up, past the boxes', () => {
        const { scenery } = gardenOn(PHONE).garden;
        const { eye, all = [] } = scenery.roofs ?? {};
        expect(eye?.center).toBeGreaterThan(0);
        expect(eye?.focal).toBeGreaterThan(0);
        expect(eye?.horizon).toBeGreaterThan(0);
        const byPipe = all.find(({ by }) => by === 'wing 1');
        expect(byPipe?.turns.length).toBeGreaterThan(0);
        expect(all.find(({ by }) => by === 'gable 2')?.turns).toEqual([]);
    });

    it('has the boxes in front of who is behind them only', () => {
        const { scenery } = gardenOn().garden;
        const onPage = (values: number[] = []): number[] =>
            values.map((value) => value * scenery.scale);
        expect(scenery.hiddenAt(0)).toEqual([]);
        const [outline, ...others] = scenery.hiddenAt(400);
        expect(others).toEqual([]);
        const xs = onPage(outline?.map(({ x }) => x));
        const ys = onPage(outline?.map(({ y }) => y));
        // The lid goes 3 px further, and their sides show on the left.
        expect(Math.max(...xs)).toBeCloseTo(1267.6, 0);
        expect(Math.min(...xs)).toBeLessThan(1134);
        expect(Math.max(...ys)).toBeCloseTo(674, 0);
    });
});

describe('what it reads of the page', () => {
    it('is worked out ahead, with pauses, and once', () => {
        const { garden } = gardenOn();
        const roofs = vi.mocked(roofsIn);
        roofs.mockClear();
        expect([...garden.prepare()].length).toBeGreaterThan(5);
        expect(roofs).toHaveBeenCalledTimes(1);
        const { scenery } = garden;
        const ways = scenery.roofs?.all;
        expect(ways?.length).toBeGreaterThan(1);
        const places = vi.mocked(placeIn);
        places.mockClear();
        expect(scenery.names).toEqual(['armchair']);
        expect([...garden.prepare()]).toHaveLength(1);
        expect(scenery.roofs?.all).toBe(ways);
        expect(places).not.toHaveBeenCalled();
        expect(roofs).toHaveBeenCalledTimes(1);
    });

    it('is nothing before it is asked, and the boxes once for a size', () => {
        const { at, garden, page, boxes } = gardenOn();
        const { scenery } = garden;
        expect(page).not.toHaveBeenCalled();
        const { roofs } = scenery;
        expect(scenery.roofs).toBe(roofs);
        scenery.place('armchair', 70);
        expect(boxes).toHaveBeenCalledTimes(1);

        at.page = { ...at.page, height: 700, ground: 596 };
        expect(scenery.roofs).not.toBe(roofs);
        expect(scenery.roofs?.eye.horizon).not.toBe(roofs?.eye.horizon);
        expect(boxes).toHaveBeenCalledTimes(2);
    });

    it('makes a place once for someone that high, on the same page', () => {
        const { at, garden } = gardenOn();
        const { scenery } = garden;
        const seat = scenery.place('armchair', 70);
        expect(seat).toBeDefined();
        const { names } = scenery;
        expect(names).toEqual(['armchair']);
        expect(scenery.place('armchair', 70)).toBe(seat);
        expect(scenery.place('armchair', 140)).not.toBe(seat);
        expect(scenery.place('moon', 70)).toBeUndefined();

        garden.moved();
        const again = scenery.place('armchair', 70);
        expect(again).toBeDefined();
        expect(again).not.toBe(seat);
        at.page = { ...at.page, height: 700, ground: 596 };
        expect(scenery.place('armchair', 70)?.rest.y).not.toBe(again?.rest.y);
    });

    it('is nothing at each frame, for what is in front of him', () => {
        const { garden, page, boxes } = gardenOn();
        const { scenery } = garden;
        scenery.hiddenAt(400);
        const { names } = scenery;
        page.mockClear();
        boxes.mockClear();
        for (let frame = 0; frame < 5; frame++) {
            expect(scenery.hiddenAt(400)).toHaveLength(1);
            expect(scenery.names).toBe(names);
        }
        expect(page).not.toHaveBeenCalled();
        expect(boxes).not.toHaveBeenCalled();
    });

    it('is the boxes again once the page moved them', () => {
        const { at, garden, boxes } = gardenOn();
        const { scenery } = garden;
        const { roofs } = scenery;
        at.boxes = [];
        expect(scenery.hiddenAt(400)).toHaveLength(1);
        garden.moved();
        expect(scenery.hiddenAt(400)).toEqual([]);
        expect(boxes).toHaveBeenCalledTimes(2);
        expect(scenery.roofs).not.toBe(roofs);
    });
});
