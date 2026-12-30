import { describe, expect, it } from 'vitest';
import finale from '../../../../../assets/game/activities/monkey/finale';
import flee from '../../../../../assets/game/activities/monkey/flee';
import lazyRebuild from '../../../../../assets/game/activities/monkey/lazy_rebuild';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import type { Finale } from '../../../../../assets/game/events/game_events';
import type { MonkeyRequest } from '../../../../../assets/game/ports/monkey';
import { pieces, stage, type LiveContext, type Stage } from './stage';

const whole: LiveContext = {
    monkeyX: 100,
    pageWidth: 1000,
    free: true,
    grounded: true,
    loosePieces: [],
};

// The end of a rebuild, on a world a test may change.
const set = (
    fields: LiveContext = {},
): Stage & { world: LiveContext; end: (finale: Finale) => void } => {
    const world: LiveContext = { ...whole, ...fields };
    const played = stage(
        { finale, rebuild, flee, lazy_rebuild: lazyRebuild },
        { context: world },
    );
    return {
        ...played,
        world,
        end: (name): void => {
            played.events.emit('rebuild.finished', { finale: name });
        },
    };
};

// Plays an ending, each request taking the time it asks for. `at` changes the world on the way.
const play = (
    name: Finale,
    fields: LiveContext = {},
    at: Record<number, LiveContext> = {},
): { poses: string[]; faced: string[]; time: number; log: string[] } => {
    const { brain, clock, motor, log, world, advance, end } = set(fields);
    end(name);
    const requests = (): MonkeyRequest[] => motor.requests as MonkeyRequest[];
    while (brain.snapshot().body !== undefined) {
        const request = requests().at(-1);
        advance(request?.type === 'pose' ? (request.ms ?? 0) : 0);
        Object.assign(world, at[clock.now()]);
        motor.finish();
    }
    return {
        poses: [
            ...new Set(
                requests().flatMap((request) =>
                    request.type === 'pose' ? [request.pose] : [],
                ),
            ),
        ],
        faced: requests().flatMap((request) =>
            request.type === 'face' ? [request.direction] : [],
        ),
        time: clock.now(),
        log,
    };
};

describe('the finale', () => {
    it.each<[Finale, string[], number, string]>([
        ['frame', ['frame'], 1800, 'doneFrame'],
        ['light', ['dust', 'light'], 1950, 'done'],
        ['bow', ['bow'], 1600, 'doneBow'],
        ['letter', [], 0, 'doneLetter'],
    ])('%s: says so and takes his poses, in 2 s at most', (name, ...rest) => {
        const [poses, time, line] = rest;

        expect(play(name)).toMatchObject({
            poses,
            time,
            log: ['+monkey/finale', line, '-monkey/finale:done'],
        });
        expect(time).toBeLessThanOrEqual(2000);
    });

    it('is the frame where nothing weighs, his feet on nothing', () => {
        expect(
            play('bow', { zeroGravity: true, grounded: false }),
        ).toMatchObject({ poses: ['frame'], time: 1800 });
    });

    it('is the frame rather than the lighter while his cigarette is not in his mouth, lit', () => {
        const without = { hasCigarette: false };

        expect(play('light', without)).toMatchObject({ poses: ['frame'] });
        expect(play('bow', without)).toMatchObject({ poses: ['bow'] });
        expect(play('light', { hasCigarette: true }).poses).toEqual([
            'dust',
            'light',
        ]);
    });

    it('leaves the lighter as soon as the visitor takes his cigarette from him, and only the lighter', () => {
        const taken = { hasCigarette: false };

        // The dust is over at 750 ms.
        expect(play('light', {}, { 950: taken })).toMatchObject({
            poses: ['dust', 'light'],
            time: 950,
        });
        expect(play('bow', {}, { 300: taken }).time).toBe(1600);
    });

    it('is the frame when the director starts it by itself', () => {
        const { brain, motor } = set();

        brain.start('monkey/finale');
        motor.finish();

        expect(motor.requests.at(-1)).toMatchObject({ pose: 'frame' });
    });

    it('goes without the dust on the lite tier', () => {
        expect(play('light', { deviceTier: 'lite' })).toMatchObject({
            poses: ['light'],
            time: 1400,
        });
        expect(play('bow', { deviceTier: 'lite' }).poses).toEqual(['bow']);
        expect(play('light', { deviceTier: 'full' }).time).toBe(1950);
    });

    it('faces the page', () => {
        expect(play('bow', { monkeyX: 499 }).faced).toEqual(['right']);
        expect(play('bow', { monkeyX: 500 }).faced).toEqual(['left']);
        const nowhere: LiveContext = {
            monkeyX: undefined,
            pageWidth: undefined,
        };
        expect(play('bow', nowhere).faced).toEqual(['left']);
    });

    it('says it right after another line', () => {
        const { brain, events, end, log, world } = set({
            loosePieces: pieces(1),
        });
        events.emit('rebuild.requested', undefined);
        world.loosePieces = [];

        end('bow');
        expect(log.at(-1)).toBe('rebuildOne');
        expect(brain.snapshot().waiting).toEqual(['monkey/finale']);
        events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
    });

    it.each<[string, LiveContext]>([
        ['the visitor takes him in hand', { free: false }],
        ['a tornado lifts him off his feet', { grounded: false }],
        ['a piece comes loose', { loosePieces: pieces(100) }],
        ['the visitor takes a piece', { pieceHeld: true }],
    ])('stops within 100 ms when %s', (_when, change) => {
        expect(play('light', {}, { 300: change })).toMatchObject({
            poses: ['dust'],
            time: 300,
        });
    });

    it('does not start on a page that was broken before its turn came', () => {
        const { end, log } = set({ loosePieces: pieces(100) });

        end('bow');

        expect(log).toEqual([]);
    });

    it('is cut for good by a bomb: a press while he flees starts a rebuild', () => {
        const { brain, events, motor, log, world, end } = set();
        end('bow');
        motor.finish();

        events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
        expect(log.slice(-3)).toEqual([
            '-monkey/finale:interrupted',
            '+monkey/flee',
            'run',
        ]);
        expect(brain.snapshot().suspended).toEqual([]);
        world.loosePieces = pieces(1, 2);
        events.emit('rebuild.requested', undefined);
        motor.finish();

        expect(log.slice(-3)).toEqual([
            '-monkey/flee:done',
            '+monkey/rebuild',
            'back',
        ]);
    });

    // Told of the visitor's silence while he rebuilds, he would tidy up on his own after the finale.
    const quietDuringRebuild = (): ReturnType<typeof set> => {
        const played = set({
            visitorIdle: true,
            loosePieces: pieces(1, 2, 3, 4, 5, 6),
        });
        const { brain, events, motor, world } = played;
        events.emit('rebuild.requested', { finale: 'bow' });
        events.emit('visitor.idle', undefined);
        motor.finish();
        world.loosePieces = [];
        motor.finish();
        expect(brain.snapshot()).toMatchObject({
            body: 'monkey/finale',
            waiting: ['monkey/lazy_rebuild'],
        });
        return played;
    };

    it.each([
        [
            'leaves alone what the visitor breaks during it, back from a silence',
            false,
            '-monkey/flee:done',
        ],
        [
            'is followed by a lazy rebuild while the visitor is still quiet',
            true,
            'lazyBack',
        ],
    ])('%s', (_what, visitorIdle, last) => {
        const { events, motor, log, world } = quietDuringRebuild();

        world.visitorIdle = visitorIdle;
        events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
        world.loosePieces = pieces(1, 2);
        motor.finish();

        expect(log.at(-1)).toBe(last);
    });

    it('gives way to a pressed Rebuild, and not to a lazy one', () => {
        const { events, motor, log, world, end } = set();
        end('bow');
        motor.finish();
        world.loosePieces = pieces(1);

        events.emit('visitor.idle', undefined);
        expect(log.at(-1)).toBe('doneBow');
        events.emit('rebuild.requested', undefined);

        expect(log.slice(-3)).toEqual([
            '-monkey/finale:interrupted',
            '+monkey/rebuild',
            'rebuildOne',
        ]);
    });
});
