import { describe, expect, it } from 'vitest';
import { placesOn, type Place } from '../../../../assets/game/physics/places';
import type { Ledge } from '../../../../assets/game/physics/rails';
import type { Zone } from '../../../../assets/game/physics/bodies';
import { ledge } from './ledges_fixture';

const PAGE = { width: 1000 };
const zone = (
    left: number,
    top: number,
    right: number,
    bottom: number,
): Zone => ({ min: { x: left, y: top }, max: { x: right, y: bottom } });

const places = (ledges: Ledge[], solid: Zone[] = []): Place[] =>
    placesOn(ledges, solid, PAGE);
const spans = (ledges: Ledge[]): number[][] =>
    places(ledges).map(({ from, to }) => [from, to]);
const restsWith = (...solid: Zone[]): unknown =>
    places([ledge(1, [100, 300, 200])], solid)[0]?.rests;

describe('where he can stand', () => {
    it('is on a piece, his hips on it', () => {
        const [place] = places([ledge(1, [100, 300, 200])]);
        expect(place).toMatchObject({ from: 113, to: 287 });
        expect([...(place?.on ?? [])]).toEqual([1]);
        expect(place?.at(0)).toBe(300);
        expect(place?.rests).toEqual([{ from: 113, to: 287 }]);
    });

    it('is on a line of letters as on one piece, whatever their order', () => {
        const letters = [
            ledge(3, [202, 302, 50]),
            ledge(1, [100, 300, 50]),
            ledge(2, [150, 300, 50]),
        ];
        const [place, ...others] = places(letters);
        expect(others).toEqual([]);
        expect(place).toMatchObject({ from: 113, to: 239 });
        expect([...(place?.on ?? [])]).toEqual([1, 2, 3]);
    });

    it('is on each of two pieces that are apart, or not as high', () => {
        const one = ledge(1, [100, 300, 100]);
        expect(spans([one, ledge(2, [203, 300, 100])])).toHaveLength(2);
        expect(spans([one, ledge(2, [200, 303, 100])])).toHaveLength(2);
        expect(spans([one, ledge(2, [200, 297, 100])])).toHaveLength(2);
        expect(spans([one, ledge(2, [197, 300, 100])])).toHaveLength(2);
        expect(spans([one, ledge(2, [198, 298, 100])])).toHaveLength(1);
    });

    it('is not on what leans, nor on what is narrower than his hips', () => {
        expect(spans([ledge(1, [100, 300, 200], { angle: 0.03 })])).toEqual([]);
        const flat = Math.asin(0.02);
        expect(spans([ledge(1, [100, 300, 200], { angle: flat })])).toEqual([]);
        expect(
            spans([ledge(1, [100, 300, 200], { angle: 0.01 })]),
        ).toHaveLength(1);
        expect(spans([ledge(1, [100, 300, 25])])).toEqual([]);
        expect(spans([ledge(1, [100, 300, 26])])).toEqual([[113, 113]]);
    });

    it('is on the top of a disc, near its middle', () => {
        const disc = ledge(1, [100, 300, 200, 200], {
            traits: { round: true },
        });
        expect(spans([disc])).toEqual([[186, 214]]);
        expect(places([disc])[0]?.at(200)).toBe(300);
    });

    it('is in the page, his head too once he sits', () => {
        expect(spans([ledge(1, [-50, 300, 200])])).toEqual([[20, 137]]);
        expect(spans([ledge(1, [900, 300, 200])])).toEqual([[913, 980]]);
        expect(spans([ledge(1, [975, 300, 200])])).toEqual([]);
        expect(spans([ledge(1, [100, 45, 200])])).toEqual([]);
        expect(spans([ledge(1, [100, 46, 200])])).toHaveLength(1);
    });
});

describe('where he can stay', () => {
    it('has all of him in the page', () => {
        const rests = (top: number): unknown =>
            places([ledge(1, [100, top, 200])])[0]?.rests;
        expect(rests(75)).toEqual([]);
        expect(rests(76)).toHaveLength(1);
    });

    it('covers no piece: beside it, or on both sides of it', () => {
        expect(restsWith(zone(180, 250, 220, 290))).toEqual([
            { from: 113, to: 160 },
            { from: 240, to: 287 },
        ]);
        expect(restsWith(zone(90, 250, 150, 290))).toEqual([
            { from: 170, to: 287 },
        ]);
        expect(restsWith(zone(0, 250, 999, 290))).toEqual([]);
        expect(
            restsWith(zone(180, 250, 190, 290), zone(210, 250, 220, 290)),
        ).toEqual([
            { from: 113, to: 160 },
            { from: 240, to: 287 },
        ]);
    });

    it('may touch what is under his soles, or over his head', () => {
        const whole = [{ from: 113, to: 287 }];
        expect(restsWith(zone(180, 299, 220, 340))).toEqual(whole);
        expect(restsWith(zone(180, 298, 220, 340))).not.toEqual(whole);
        expect(restsWith(zone(180, 200, 220, 231))).toEqual(whole);
        expect(restsWith(zone(180, 200, 220, 232))).not.toEqual(whole);
    });

    it('may be a single point beside a piece', () => {
        expect(restsWith(zone(133, 250, 999, 290))).toEqual([
            { from: 113, to: 113 },
        ]);
    });
});
