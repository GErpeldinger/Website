import { describe, expect, it } from 'vitest';
import cigTheft from '../../../../../assets/game/activities/monkey/cig_theft';
import flee from '../../../../../assets/game/activities/monkey/flee';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import search from '../../../../../assets/game/activities/monkey/search';
import superMonkey from '../../../../../assets/game/activities/monkey/super';
import { knowing } from './acting';
import { pieces, stage, type LiveContext, type Stage } from './stage';

// The visitor holds his cigarette near the top of a 700 px high page.
const denied = (over: LiveContext = {}): LiveContext => ({
    cigarette: { x: 600, y: 40 },
    cigaretteHeld: true,
    cigaretteOutOfReach: true,
    hasCigarette: false,
    grounded: true,
    monkeyX: 300,
    monkeyTop: 630,
    onFloor: true,
    pageWidth: 1000,
    reducedMotion: false,
    deviceTier: 'full',
    ...over,
});

const withheld = (
    over: LiveContext = {},
    others: Record<string, unknown> = {},
): { s: Stage; context: LiveContext } => {
    const context = denied(over);
    const s = stage({ super: superMonkey, ...others }, { context });
    s.events.emit('cig.withheld', undefined);
    return { s, context };
};

const drop = { type: 'drop' };
const transform = { type: 'pose', pose: 'transform', ms: 1600 };

describe('when he turns super-monkey', () => {
    it('does so when his cigarette is kept out of his reach', () => {
        const { s } = withheld();

        expect(s.log).toEqual(['+monkey/super']);
        expect(s.motor.requests).toEqual([drop]);
        s.motor.finish();
        expect(s.log).toEqual(['+monkey/super', 'super']);
        expect(s.motor.requests).toEqual([drop, transform]);
    });

    it('does not when it is within his reach by then, or nobody says', () => {
        expect(withheld({ cigaretteOutOfReach: false }).s.log).toEqual([]);
        expect(withheld({ cigaretteOutOfReach: undefined }).s.log).toEqual([]);
    });

    it('does not under reduced motion or on a weak device', () => {
        expect(withheld({ reducedMotion: true }).s.log).toEqual([]);
        expect(withheld({ deviceTier: 'lite' }).s.log).toEqual([]);
    });

    it('cuts a rebuild for it, which goes on afterwards, before he lights it', () => {
        const context = denied({ loosePieces: pieces(100) });
        const s = stage({ super: superMonkey, search, rebuild }, { context });
        s.events.emit('cig.lost', { cause: 'hit', at: { x: 600, y: 40 } });
        s.events.emit('rebuild.requested', undefined);

        s.events.emit('cig.withheld', undefined);

        expect(s.motor.pending).toEqual([drop]);
        for (let request = 0; request < 3; request++) {
            s.motor.finish();
        }
        Object.assign(context, { cigarette: undefined, cigaretteHeld: false });
        s.motor.finish();
        expect(s.brain.snapshot()).toMatchObject({
            body: 'monkey/rebuild',
            suspended: ['monkey/search'],
        });
        s.motor.finish();
        context.loosePieces = [];
        s.motor.finish();
        expect(s.brain.snapshot().body).toBe('monkey/search');
    });

    it('waits for the end of a rebuild for one that only lies up there', () => {
        const lying = denied({
            cigaretteHeld: false,
            loosePieces: pieces(100),
        });
        const cutBy = (running: string[]): boolean =>
            superMonkey.canStart(knowing({ ...lying, running }));

        expect(cutBy(['monkey/rebuild'])).toBe(false);
        expect(cutBy(['monkey/hurry'])).toBe(false);
        expect(cutBy(['monkey/finale'])).toBe(false);
        expect(cutBy(['monkey/search'])).toBe(true);
        expect(
            superMonkey.canStart(
                knowing({
                    ...lying,
                    cigaretteHeld: true,
                    running: ['monkey/rebuild'],
                }),
            ),
        ).toBe(true);
    });

    it('is stronger than the search, weaker than the flee, and does not resume', () => {
        expect(superMonkey.priority).toBeGreaterThan(search.priority);
        expect(superMonkey.priority).toBeLessThan(flee.priority);
        expect(superMonkey.resumes).not.toBe(true);
    });
});

describe('what he does', () => {
    it('says so even though he has just spoken', () => {
        const s = stage(
            { super: superMonkey, cig_theft: cigTheft },
            { context: denied() },
        );
        s.events.emit('cig.grabbed', { at: { x: 600, y: 690 } });
        expect(s.log.at(-1)).toBe('stolen');

        s.events.emit('cig.withheld', undefined);
        // The theft's face first, then the drop.
        s.motor.finish();
        s.motor.finish();

        expect(s.log.at(-1)).toBe('super');
    });

    it('lands first when it comes in the middle of a jump, or after 2 s in zero gravity', () => {
        const { s } = withheld({ grounded: false });
        for (let look = 0; look < 19; look++) {
            s.advance(100);
        }
        expect(s.log).toEqual(['+monkey/super']);
        expect(s.motor.requests).toEqual([]);

        s.advance(100);
        expect(s.motor.requests).toEqual([drop]);

        const jumping = withheld({ grounded: false });
        jumping.s.advance(100);
        jumping.context.grounded = true;
        jumping.s.advance(100);
        jumping.s.motor.finish();
        expect(jumping.s.log).toEqual(['+monkey/super', 'super']);
        expect(jumping.s.motor.requests).toEqual([drop, transform]);
    });

    it('transforms, flies at it and takes it from the hand, which says its own line', () => {
        const { s } = withheld();
        s.motor.finish();

        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'fly' });
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
        s.motor.finish();

        expect(s.log).toEqual(['+monkey/super', 'super', '-monkey/super:done']);
    });

    it('says he found it, forced, when the visitor had let go of it', () => {
        const { s, context } = withheld();
        s.motor.finish();
        s.motor.finish();
        context.cigaretteHeld = false;
        s.motor.finish();
        s.motor.finish();

        expect(s.log.slice(-2)).toEqual(['found', '-monkey/super:done']);
    });

    it('says he leaves in place of that when it is too much', () => {
        const { s, context } = withheld({
            robbedAgain: true,
            zeroGravity: false,
            perches: [{ x: 100, y: 200 }],
        });
        s.motor.finish();
        s.motor.finish();
        context.cigaretteHeld = false;
        s.motor.finish();
        s.motor.finish();

        expect(s.log.slice(-2)).toEqual(['fedUp', '-monkey/super:done']);
    });

    it('takes nothing when the flight fails', () => {
        const { s } = withheld();
        s.motor.finish();
        s.motor.finish();

        s.motor.finish('failed');

        expect(s.log.at(-1)).toBe('-monkey/super:done');
        expect(s.motor.requests).toEqual([drop, transform, { type: 'fly' }]);
    });

    it('drops the form for a bomb, and does not take it up again', () => {
        const { s } = withheld({}, { flee });

        s.events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        s.motor.finish();

        expect(s.log).toContain('-monkey/super:interrupted');
        expect(s.log.filter((entry) => entry === '+monkey/super')).toHaveLength(
            1,
        );
    });
});

describe('with the search', () => {
    it('suspends it, and leaves it the lighting', () => {
        const context = denied();
        const s = stage({ super: superMonkey, search }, { context });
        s.events.emit('cig.lost', { cause: 'hit', at: { x: 600, y: 690 } });
        s.motor.finish();
        s.events.emit('cig.withheld', undefined);
        expect(s.log).toContain('-monkey/search:interrupted');
        s.motor.finish();
        s.motor.finish();
        s.motor.finish();

        delete context.cigarette;
        context.cigaretteHeld = false;
        context.cigaretteOutOfReach = false;
        s.motor.finish();
        // The walk it was in is asked again first.
        expect(s.log.at(-1)).toBe('+monkey/search');
        s.motor.finish();

        expect(s.motor.pending).toEqual([
            { type: 'pose', pose: 'light', ms: 1900 },
        ]);
    });
});
