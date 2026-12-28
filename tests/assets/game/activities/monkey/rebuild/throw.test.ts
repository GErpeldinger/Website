import { describe, expect, it } from 'vitest';
import {
    flightHome,
    homeward,
    throwHome,
} from '../../../../../../assets/game/activities/monkey/rebuild/throw';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { knowing, play } from '../acting';
import { piece } from '../stage';

const at = (monkeyX: number, over: Partial<Context> = {}): Context =>
    knowing({ monkeyX, zeroGravity: false, ...over });
const letter = piece(3, 50, { homeX: 500, light: true });

describe('how a piece in his hands flies home', () => {
    it('is like a frisbee from 180 px away, on either side', () => {
        expect(flightHome(letter, at(320))).toBe('disc');
        expect(flightHome(letter, at(680))).toBe('disc');
        expect(flightHome(letter, at(321))).toBeUndefined();
        expect(flightHome(letter, at(679))).toBeUndefined();
    });

    it('is not at all when it is no light piece: he walks it home', () => {
        expect(flightHome(piece(3, 50, { homeX: 500 }), at(0))).toBeUndefined();
    });

    it('is straight in zero gravity, whatever the piece and the distance', () => {
        const heavy = piece(3, 50, { homeX: 500 });

        expect(flightHome(heavy, at(500, { zeroGravity: true }))).toBe(
            'straight',
        );
    });

    it('is measured from the origin when it does not know where he stands', () => {
        expect(flightHome({ ...letter, homeX: 180 }, knowing())).toBe('disc');
        expect(
            flightHome({ ...letter, homeX: 179 }, knowing()),
        ).toBeUndefined();
    });
});

it('flies home high, or straight where nothing weighs and under reduced motion', () => {
    const still = { reducedMotion: false, zeroGravity: false };

    expect(homeward(at(0, still))).toBe('arc');
    expect(homeward(at(0, { ...still, reducedMotion: true }))).toBe('straight');
    expect(homeward(at(0, { ...still, zeroGravity: true }))).toBe('straight');
});

describe('throwing a piece home', () => {
    it('turns him to its home, lets it go, and leaves him so for a moment', () => {
        expect(play(throwHome(letter, 'disc', at(320)))).toEqual({
            asked: [
                { type: 'face', direction: 'right' },
                { type: 'send', pieces: [3], path: 'disc', gap: 0 },
                { type: 'wait', ms: 100 },
            ],
            end: 'done',
        });
    });

    it('turns him left when home is there, right when it is straight above', () => {
        expect(throwHome(letter, 'disc', at(501)).next().value).toEqual({
            type: 'face',
            direction: 'left',
        });
        expect(throwHome(letter, 'disc', at(500)).next().value).toEqual({
            type: 'face',
            direction: 'right',
        });
        expect(
            throwHome({ ...letter, homeX: -1 }, 'disc', knowing()).next().value,
        ).toEqual({ type: 'face', direction: 'left' });
    });

    it('says when it could not leave his hands', () => {
        const steps = throwHome(letter, 'disc', at(320));

        expect(play(steps, 'done', 'failed').end).toBe('failed');
    });
});
