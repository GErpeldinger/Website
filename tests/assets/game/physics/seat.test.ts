import { Bodies, Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Edge } from '../../../../assets/game/physics/holds';
import { seatsUnder } from '../../../../assets/game/physics/seat';

const TOP = 280;

interface Named extends Edge {
    id: string;
}

// A piece whose top is at 280.
const piece = (id: string, x: number, width: number, round = false): Named => {
    const height = round ? width : 40;
    const body = Bodies.rectangle(x, TOP + height / 2, width, height);
    return { id, body, traits: { round } };
};

const under = (pieces: Named[], x: number, y = TOP): string[] =>
    seatsUnder(pieces, { x, y });

describe('what he can sit on', () => {
    it('is the piece under both his hips', () => {
        const link = [piece('link', 500, 100)];
        expect(under(link, 500)).toEqual(['link', 'link']);
        expect(under(link, 541, TOP)).toEqual([]);
        expect(under(link, 539, TOP)).toEqual(['link', 'link']);
        expect(under(link, 459, TOP)).toEqual([]);
        expect(under(link, 461, TOP)).toEqual(['link', 'link']);
    });

    it('is as high as he stands, give or take 6 px', () => {
        const link = [piece('link', 500, 100)];
        expect(under(link, 500, TOP - 6)).toHaveLength(2);
        expect(under(link, 500, TOP + 6)).toHaveLength(2);
        expect(under(link, 500, TOP - 6.1)).toEqual([]);
        expect(under(link, 500, TOP + 6.1)).toEqual([]);
    });

    it('can be two letters side by side, but not one too narrow for him', () => {
        const letters = [piece('l', 490, 14), piece('i', 510, 14)];
        expect(under(letters, 500)).toEqual(['l', 'i']);
        expect(under([piece('l', 500, 14)], 500)).toEqual([]);
    });

    it('is near the top of a disc', () => {
        const photo = [piece('photo', 500, 120, true)];
        expect(under(photo, 500)).toHaveLength(2);
        expect(under(photo, 535)).toEqual([]);
        expect(under(photo, 600)).toEqual([]);
    });

    it('may lean a little', () => {
        const crooked = piece('crooked', 500, 100);
        Body.setAngle(crooked.body, 0.3);
        expect(
            under([crooked], 500, crooked.body.position.y - 20.9),
        ).toHaveLength(2);
        Body.setAngle(crooked.body, 0.7);
        expect(under([crooked], 500, crooked.body.position.y - 26)).toEqual([]);
    });
});
