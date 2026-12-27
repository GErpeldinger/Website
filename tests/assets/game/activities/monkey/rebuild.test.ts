import { describe, expect, it } from 'vitest';
import type { RebuildWish } from '../../../../../assets/game/events/game_events';
import type { LoosePiece } from '../../../../../assets/game/ports/monkey_pieces';
import comments from '../../../../../assets/game/activities/monkey/comments';
import finale from '../../../../../assets/game/activities/monkey/finale';
import flee from '../../../../../assets/game/activities/monkey/flee';
import hurry from '../../../../../assets/game/activities/monkey/hurry';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import { piece, pieces, stage, type LiveContext } from './stage';

describe('the monkey rebuilding', () => {
    it('says he is back, carries the nearest piece home first, and says he is done', () => {
        const { events, motor, log } = stage(
            { rebuild },
            {
                context: {
                    monkeyX: 450,
                    loosePieces: pieces(100, 500, 900),
                },
            },
        );

        events.emit('rebuild.requested', undefined);

        expect(log).toEqual(['+monkey/rebuild', 'back']);
        expect(motor.requests).toEqual([
            { type: 'carry', piece: 1, pace: 'run' },
        ]);
        expect(motor.layers).toEqual(['body']);
    });

    it('says he is back even right after another line', () => {
        const { events, log } = stage(
            { rebuild, comments },
            { context: { loosePieces: pieces(100, 200) } },
        );
        events.emit('item.grabbed', {
            id: 0,
            kind: 'block',
            at: { x: 0, y: 0 },
        });

        events.emit('rebuild.requested', undefined);

        expect(log).toContain('back');
    });

    it('goes on to the next nearest piece once one is home, reading the pieces again', () => {
        const context: LiveContext = {
            monkeyX: 450,
            loosePieces: pieces(100, 500, 900),
        };
        const { events, motor, log } = stage({ rebuild }, { context });
        events.emit('rebuild.requested', undefined);

        motor.finish();
        expect(motor.requests.at(-1)).toEqual({
            type: 'place',
            piece: 1,
            pace: 'run',
        });
        // The piece is home, he stands by its home, and the visitor broke another meanwhile.
        context.monkeyX = 500;
        context.loosePieces = [piece(0, 100), piece(2, 900), piece(3, 520)];
        motor.finish();

        expect(motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 3,
            pace: 'run',
        });
        motor.finish();
        expect(motor.requests.at(-1)).toEqual({
            type: 'place',
            piece: 3,
            pace: 'run',
        });
        expect(log).toEqual(['+monkey/rebuild', 'back']);
    });

    it('ends saying he is done when nothing is left', () => {
        const context: LiveContext = {
            monkeyX: 0,
            loosePieces: pieces(100),
        };
        const { events, motor, log } = stage({ rebuild }, { context });
        events.emit('rebuild.requested', undefined);
        motor.finish();
        context.loosePieces = [];

        motor.finish();

        expect(log).toEqual([
            '+monkey/rebuild',
            'rebuildOne',
            'done',
            '-monkey/rebuild:done',
        ]);
    });

    it('does not start when nothing is away from home', () => {
        const { events, log } = stage(
            { rebuild },
            { context: { loosePieces: [] } },
        );

        events.emit('rebuild.requested', undefined);

        expect(log).toEqual([]);
    });

    it('puts the piece in his hands home first, then goes on', () => {
        const context: LiveContext = {
            monkeyX: 0,
            loosePieces: pieces(100),
            carrying: 7,
        };
        const { events, motor } = stage({ rebuild }, { context });

        events.emit('rebuild.requested', undefined);

        expect(motor.requests).toEqual([
            { type: 'place', piece: 7, pace: 'run' },
        ]);
        delete context.carrying;
        motor.finish();
        expect(motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 0,
            pace: 'run',
        });
    });

    it('does not wait or speak after the last piece', () => {
        const context: LiveContext = { monkeyX: 0, loosePieces: pieces(100) };
        const { events, motor, log } = stage({ rebuild }, { context });
        events.emit('rebuild.requested', undefined);
        motor.finish();
        context.loosePieces = [];

        motor.finish();

        expect(log.slice(-2)).toEqual(['done', '-monkey/rebuild:done']);
    });

    it('says something about the work on the third piece, then every seventh', () => {
        const context: LiveContext = {
            monkeyX: 0,
            loosePieces: pieces(...Array.from({ length: 12 }, (_, i) => i)),
        };
        const { events, motor, log, advance } = stage({ rebuild }, { context });
        events.emit('rebuild.requested', undefined);
        // The style on his face first.
        motor.finish();
        const said: number[] = [];
        for (let placed = 1; placed <= 12; placed++) {
            const before = log.length;
            advance(2000);
            motor.finish();
            context.loosePieces = (context.loosePieces ?? []).slice(1);
            motor.finish();
            if (log.slice(before).includes('build')) {
                said.push(placed);
            }
        }

        expect(log.filter((entry) => entry === 'build')).toHaveLength(2);
        expect(said).toEqual([3, 10]);
    });

    it('tries a piece he cannot carry again after the others, then sends them from where they lie', () => {
        const context: LiveContext = {
            monkeyX: 0,
            loosePieces: pieces(100, 900),
        };
        const { events, motor, log } = stage({ rebuild }, { context });
        events.emit('rebuild.requested', undefined);

        for (let attempt = 0; attempt < 6; attempt++) {
            motor.finish('failed');
        }

        const sent = {
            type: 'send',
            pieces: [0, 1],
            path: 'straight',
            gap: 60,
        };
        expect(motor.requests).toEqual([
            ...[0, 1, 0, 1, 0, 1].map((piece) => ({
                type: 'carry',
                piece,
                pace: 'run',
            })),
            sent,
        ]);
        context.loosePieces = [];
        motor.finish();
        expect(log.slice(-2)).toEqual(['done', '-monkey/rebuild:done']);
    });

    it('lets a piece he cannot place fall, and goes on with the others first', () => {
        const { events, motor } = stage(
            { rebuild },
            { context: { monkeyX: 0, loosePieces: pieces(100, 900) } },
        );
        events.emit('rebuild.requested', undefined);
        motor.finish();

        motor.finish('failed');

        expect(motor.requests.slice(1)).toEqual([
            { type: 'place', piece: 0, pace: 'run' },
            { type: 'drop' },
        ]);
        motor.finish();
        expect(motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 1,
            pace: 'run',
        });
    });

    it('is interrupted by a bomb, and goes on with the piece in his hands afterwards', () => {
        const context: LiveContext = {
            pageWidth: 1000,
            monkeyX: 0,
            loosePieces: pieces(100, 900),
        };
        const { events, motor, log } = stage({ rebuild, flee }, { context });
        events.emit('rebuild.requested', undefined);
        motor.finish();
        context.carrying = 0;

        events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });

        expect(log.slice(-3)).toEqual([
            '-monkey/rebuild:interrupted',
            '+monkey/flee',
            'run',
        ]);
        motor.finish();
        expect(log.at(-2)).toBe('-monkey/flee:done');
        expect(log.at(-1)).toBe('+monkey/rebuild');
        expect(motor.requests.at(-1)).toEqual({
            type: 'place',
            piece: 0,
            pace: 'run',
        });
    });

    // The rebuild alone and hurried from a lazy one: both choose again.
    it.each([
        ['rebuild', { rebuild, flee }, []],
        ['hurry', { hurry, flee }, ['monkey/lazy_rebuild']],
    ])(
        'does not play a struggle again that a bomb cut short: what it broke goes first (%s)',
        (_name, modules, running) => {
            const board = piece(9, 0, { heavy: true, area: 60_000 });
            const context: LiveContext = {
                pageWidth: 1000,
                monkeyX: 0,
                reducedMotion: false,
                running,
                loosePieces: [board, ...pieces(1, 2, 3, 4, 5)],
            };
            const { events, motor, log } = stage(modules, { context });
            events.emit('rebuild.requested', { gag: 'count' });
            // His face for the show, then the pieces.
            motor.finish();
            motor.finish();
            context.loosePieces = [board];
            motor.finish();
            expect(motor.requests.at(-1)).toMatchObject({ type: 'strain' });

            events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
            context.loosePieces = [board, piece(3, 900)];
            motor.finish();

            expect(motor.requests.at(-1)).toMatchObject({
                type: 'carry',
                piece: 3,
            });
            motor.finish();
            context.loosePieces = [board];
            motor.finish();
            expect(motor.requests.at(-1)).toMatchObject({
                type: 'carry',
                piece: 9,
            });
            expect(log.filter((line) => line === 'onThree')).toHaveLength(1);
        },
    );

    it.each<[string, LoosePiece[], RebuildWish]>([
        ['the site', pieces(1, 2, 3, 4, 5, 6), { style: 'foreman' }],
        ['a single piece', pieces(1), {}],
    ])(
        'goes on to the pieces when a bomb cuts his look at %s short',
        (_what, loosePieces, wish) => {
            const context: LiveContext = {
                pageWidth: 1000,
                monkeyX: 0,
                reducedMotion: false,
                loosePieces,
            };
            const { events, motor, log } = stage(
                { rebuild, flee },
                { context },
            );
            events.emit('rebuild.requested', wish);
            while (motor.requests.at(-1)?.type === 'mood') {
                motor.finish();
            }
            expect(motor.requests.at(-1)).toMatchObject({ type: 'face' });

            events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });
            motor.finish();

            expect(log.at(-1)).toBe('+monkey/rebuild');
            expect(motor.requests.at(-1)).toEqual({
                type: 'carry',
                piece: 0,
                pace: 'run',
            });
        },
    );

    it('opens with a stomp when light pieces lie around him, except under reduced motion', () => {
        const letters = [0, 1, 2, 3].map((id) =>
            piece(id, 100 + id, { light: true }),
        );
        const first = (reducedMotion: boolean): unknown => {
            const { events, motor } = stage(
                { rebuild },
                {
                    context: {
                        monkeyX: 100,
                        grounded: true,
                        reducedMotion,
                        loosePieces: letters,
                    },
                },
            );
            events.emit('rebuild.requested', undefined);
            return motor.requests[0];
        };

        expect(first(false)).toEqual({ type: 'jump', vx: 0, vy: -6 });
        expect(first(true)).toMatchObject({ type: 'carry', piece: 0 });
    });

    it('has a word about what broke the page', () => {
        const { events, log } = stage(
            { rebuild },
            { context: { wreckedBy: 'bomb', loosePieces: pieces(100, 200) } },
        );

        events.emit('rebuild.requested', undefined);

        expect(log).toEqual(['+monkey/rebuild', 'rebuildBomb']);
    });

    it('is played in the style and with the opener that were ordered', () => {
        const { events, motor } = stage(
            { rebuild },
            {
                context: {
                    monkeyX: 100,
                    grounded: true,
                    zeroGravity: false,
                    reducedMotion: false,
                    loosePieces: [0, 1, 2, 3, 4, 5].map((id) =>
                        piece(id, 100 + id, { light: true, homeX: 900 }),
                    ),
                },
            },
        );

        events.emit('rebuild.requested', { style: 'grump', opener: 'throw' });
        motor.finish();

        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'cross' },
            { type: 'carry', piece: 0, pace: 'run' },
        ]);
    });

    it('is not started twice by a second press', () => {
        const { events, motor } = stage(
            { rebuild },
            { context: { monkeyX: 0, loosePieces: pieces(100) } },
        );
        events.emit('rebuild.requested', undefined);

        events.emit('rebuild.requested', undefined);

        expect(motor.requests).toHaveLength(1);
    });

    it('leaves the end of a big one to the finale, which starts as he is done', () => {
        const context: LiveContext = { loosePieces: pieces(1, 2, 3, 4, 5, 6) };
        const { events, motor, log } = stage({ rebuild, finale }, { context });
        events.emit('rebuild.requested', { finale: 'bow' });
        motor.finish();
        context.loosePieces = [];

        motor.finish();

        expect(log).toEqual([
            '+monkey/rebuild',
            'back',
            '-monkey/rebuild:done',
            '+monkey/finale',
            'doneBow',
        ]);
    });
});
