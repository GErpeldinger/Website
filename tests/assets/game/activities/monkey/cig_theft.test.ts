import { describe, expect, it } from 'vitest';
import cigFace from '../../../../../assets/game/activities/monkey/cig_face';
import cigTheft from '../../../../../assets/game/activities/monkey/cig_theft';
import flinch from '../../../../../assets/game/activities/monkey/flinch';
import { knowing } from './acting';
import { stage } from './stage';

const grabbed = { at: { x: 300, y: 690 } };

describe('the face of the visitor taking the cigarette', () => {
    it('is cross for 2.5 s on the overlay, and says he was robbed, forced', () => {
        const { events, motor, log } = stage({ cig_theft: cigTheft, flinch });
        // The flinch said "Ouch!" an instant ago: an ordinary line would be held back.
        events.emit('monkey.hit', { speed: 9, against: 'piece' });

        events.emit('cig.grabbed', grabbed);

        expect(log).toContain('stolen');
        expect(motor.requests).toContainEqual({
            type: 'mood',
            mood: 'cross',
            ms: 2500,
        });
        expect(motor.layers.at(-1)).toBe('overlay');
    });

    it('is shown when the visitor takes it while the fall’s face is still on', () => {
        const { events, motor, log } = stage({
            cig_face: cigFace,
            cig_theft: cigTheft,
        });
        events.emit('cig.lost', { cause: 'hit', at: { x: 300, y: 690 } });

        events.emit('cig.grabbed', grabbed);

        expect(log).toEqual([
            '+monkey/cig_face',
            'lostCig',
            '+monkey/cig_theft',
            'stolen',
        ]);
        expect(motor.requests.map((request) => request.type)).toEqual([
            'mood',
            'mood',
        ]);
    });
});

describe('the face of having it taken right from him', () => {
    it('is as cross, with words of its own, forced', () => {
        const { events, motor, log } = stage({
            cig_face: cigFace,
            cig_theft: cigTheft,
        });

        events.emit('cig.lost', { cause: 'taken', at: { x: 316, y: 660 } });

        expect(log).toEqual(['+monkey/cig_theft', 'robbed']);
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'cross', ms: 2500 },
        ]);
    });

    it('is said right after another line', () => {
        const { events, log } = stage({ cig_theft: cigTheft, flinch });
        events.emit('monkey.hit', { speed: 9, against: 'piece' });

        events.emit('cig.lost', { cause: 'taken', at: { x: 316, y: 660 } });

        expect(log).toContain('robbed');
    });
});

describe('the face of snatching the cigarette back', () => {
    it('is proud for 1.8 s on the overlay, and says so, forced', () => {
        const { events, motor, log } = stage({ cig_theft: cigTheft });

        events.emit('cig.snatched', undefined);

        expect(log).toEqual(['+monkey/cig_theft', 'snatched']);
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'proud', ms: 1800 },
        ]);
        expect(motor.layers).toEqual(['overlay']);
    });

    it('takes the cross face off, which would come back once the proud one ends', () => {
        const { events, log } = stage({ cig_theft: cigTheft });
        events.emit('cig.grabbed', grabbed);

        events.emit('cig.snatched', undefined);

        expect(log).toEqual([
            '+monkey/cig_theft',
            'stolen',
            '-monkey/cig_theft:interrupted',
            '+monkey/cig_theft',
            'snatched',
        ]);
    });
});

describe('the theft and the snatch', () => {
    it('are no occasion for anything else, and a theft when started on their own', () => {
        const { events, brain, motor } = stage({ cig_theft: cigTheft });

        events.emit('cig.lost', { cause: 'hit', at: { x: 300, y: 690 } });
        events.emit('cig.lit', undefined);
        expect(motor.requests).toEqual([]);
        expect(cigTheft.canStart(knowing())).toBe(false);

        brain.start('monkey/cig_theft');
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'cross', ms: 2500 },
        ]);
    });
});

describe('the face of having had enough', () => {
    const fedUp = {
        robbedAgain: true,
        reducedMotion: false,
        zeroGravity: false,
        perches: [{ x: 100, y: 200 }],
    };

    it('is cross as he snatches it back, and says that he leaves, forced, in place of the usual', () => {
        const { events, motor, log } = stage(
            { cig_theft: cigTheft },
            { context: fedUp },
        );
        events.emit('cig.grabbed', grabbed);
        events.emit('cig.snatched', undefined);

        expect(log.at(-1)).toBe('fedUp');
        expect(log).not.toContain('snatched');
        expect(motor.requests.at(-1)).toEqual({
            type: 'mood',
            mood: 'cross',
            ms: 2500,
        });
    });

    it('is the usual one with nowhere to go', () => {
        const { events, log } = stage(
            { cig_theft: cigTheft },
            { context: { ...fedUp, perches: [] } },
        );
        events.emit('cig.snatched', undefined);
        expect(log.at(-1)).toBe('snatched');
    });
});
