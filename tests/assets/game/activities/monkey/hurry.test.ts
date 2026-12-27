import { describe, expect, it } from 'vitest';
import flee from '../../../../../assets/game/activities/monkey/flee';
import hurry from '../../../../../assets/game/activities/monkey/hurry';
import lazyRebuild from '../../../../../assets/game/activities/monkey/lazy_rebuild';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import type { Context } from '../../../../../assets/game/brain/behaviour';
import { knowing } from './acting';
import { piece, pieces, stage, type LiveContext } from './stage';

const LAZY = 'monkey/lazy_rebuild';
// The stage names a behaviour by its key, as the registry does by its file.
const lazy = { lazy_rebuild: lazyRebuild };

describe('the monkey hurrying', () => {
    it('is hurried by a pressed Rebuild, which says so and goes on at a run', () => {
        const context: LiveContext = {
            visitorIdle: true,
            monkeyX: 0,
            loosePieces: pieces(100, 200),
        };
        const { events, motor, log } = stage(
            { ...lazy, hurry, rebuild },
            { context },
        );
        events.emit('visitor.idle', undefined);
        context.running = [LAZY];

        events.emit('rebuild.requested', undefined);

        expect(log).toEqual([
            '+monkey/lazy_rebuild',
            'lazyBack',
            '-monkey/lazy_rebuild:interrupted',
            '+monkey/hurry',
            'hurry',
        ]);
        expect(motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 0,
            pace: 'run',
        });
        // Pressed again while he hurries: nothing more, nothing queued.
        context.running = ['monkey/hurry'];
        events.emit('rebuild.requested', undefined);
        expect(motor.requests).toHaveLength(2);
        expect(log).not.toContain('back');
        motor.finish();
        context.loosePieces = [];
        motor.finish();
        expect(log.slice(-2)).toEqual(['done', '-monkey/hurry:done']);
    });

    it('makes him stomp, which he does not bother to do on his own', () => {
        const context: LiveContext = {
            visitorIdle: true,
            monkeyX: 100,
            grounded: true,
            reducedMotion: false,
            loosePieces: [0, 1, 2, 3].map((id) =>
                piece(id, 100 + id, { light: true }),
            ),
        };
        const { events, motor } = stage({ ...lazy, hurry }, { context });
        events.emit('visitor.idle', undefined);
        expect(motor.requests).toEqual([
            { type: 'carry', piece: 0, pace: 'walk' },
        ]);

        context.running = [LAZY];
        events.emit('rebuild.requested', { opener: 'stomp' });

        expect(motor.requests.at(-1)).toEqual({ type: 'jump', vx: 0, vy: -6 });
    });

    it('has a style too, for a job of some size', () => {
        const context: LiveContext = {
            reducedMotion: false,
            monkeyX: 0,
            loosePieces: pieces(1, 2, 3, 4, 5, 6),
            running: [LAZY],
            wreckedAgain: true,
        };
        const { events, motor, log, advance } = stage({ hurry }, { context });
        events.emit('rebuild.requested', undefined);
        expect(motor.requests).toEqual([{ type: 'mood', mood: 'cross' }]);

        motor.finish();
        advance(2000);
        motor.finish();
        motor.finish();

        expect(log).toEqual(['+monkey/hurry', 'hurry', 'styleGrump']);
    });

    it('leaves the first word to a whistle that comes at once', () => {
        const { events, log } = stage(
            { hurry },
            {
                context: {
                    reducedMotion: false,
                    grounded: true,
                    monkeyX: 0,
                    loosePieces: [1, 2, 3, 4, 5, 6, 7, 8].map((id) =>
                        piece(id, id, { letter: true, light: true }),
                    ),
                    running: [LAZY],
                },
            },
        );

        events.emit('rebuild.requested', {
            surprise: 'whistle',
            finale: 'frame',
        });

        expect(log).toEqual(['+monkey/hurry']);
    });

    it('goes on after a bomb', () => {
        const context: LiveContext = {
            visitorIdle: true,
            pageWidth: 1000,
            monkeyX: 0,
            loosePieces: pieces(100),
            running: [LAZY],
        };
        const { events, motor, log } = stage(
            { ...lazy, hurry, flee },
            { context },
        );
        events.emit('rebuild.requested', undefined);
        expect(log).toEqual(['+monkey/hurry', 'hurry']);

        events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
        motor.finish();

        expect(log.at(-1)).toBe('+monkey/hurry');
        expect(motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 0,
            pace: 'run',
        });
    });

    it('has no running list to read in a bare world: the rebuild takes the press', () => {
        const { events, motor } = stage(
            { hurry, rebuild },
            { context: { monkeyX: 0, loosePieces: pieces(100) } },
        );

        events.emit('rebuild.requested', undefined);

        expect(motor.requests).toEqual([
            { type: 'carry', piece: 0, pace: 'run' },
        ]);
    });
});

describe('the lazy rebuild and the rebuild', () => {
    it('does not take a press when he is tidying slowly: the hurry does', () => {
        const running = (...ids: string[]): Context =>
            knowing({ running: ids, loosePieces: pieces(1) });

        expect(rebuild.canStart(running(LAZY))).toBe(false);
        expect(rebuild.canStart(running('monkey/hurry'))).toBe(false);
        expect(rebuild.canStart(running())).toBe(true);
        expect(hurry.canStart(running(LAZY))).toBe(true);
        expect(hurry.canStart(running())).toBe(false);
    });
});
