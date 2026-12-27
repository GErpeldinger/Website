import { describe, expect, it } from 'vitest';
import comments from '../../../../../assets/game/activities/monkey/comments';
import finale from '../../../../../assets/game/activities/monkey/finale';
import flee from '../../../../../assets/game/activities/monkey/flee';
import hurry from '../../../../../assets/game/activities/monkey/hurry';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import type {
    Finale,
    RebuildNumber,
    RebuildWish,
    Surprise,
} from '../../../../../assets/game/events/game_events';
import type { MonkeyRequest } from '../../../../../assets/game/ports/monkey';
import type { LoosePiece } from '../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../assets/game/ports/motor';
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

    it('asks for the only broken piece, in the visitor’s hand', () => {
        const { events, motor, log } = stage(
            { rebuild },
            { context: { loosePieces: [], pieceHeld: true } },
        );

        events.emit('rebuild.requested', undefined);

        expect(log).toEqual(['+monkey/rebuild', 'rebuildOne', 'give']);
        expect(motor.requests).toEqual([
            { type: 'pose', pose: 'impatient', ms: 100 },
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
            carrying: [7],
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
        context.carrying = [0];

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
        const letters = [0, 1, 2, 3, 4, 5].map((id) =>
            piece(id, 100 + id, { light: true }),
        );
        // His face for the show comes first, where there is one.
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
            if (!reducedMotion) {
                motor.finish();
            }
            return motor.requests.at(-1);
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

    it.each([
        ['but for a whistle, which comes at once', 'whistle', {}, []],
        [
            'when the whistle has to wait for his feet',
            'whistle',
            { grounded: false },
            ['rebuildBomb'],
        ],
        [
            'when motion is reduced, for want of a whistle',
            'whistle',
            { reducedMotion: true },
            ['rebuildBomb'],
        ],
        ['when something will go wrong later', 'topple', {}, ['rebuildBomb']],
        [
            'when a letter left for the end makes them too few for a whistle',
            'whistle',
            {},
            ['rebuildBomb'],
            'letter',
        ],
    ] as const)(
        'has a word about what broke the page, %s',
        (_when, surprise, over, said, finale: Finale = 'frame') => {
            const { events, log } = stage(
                { rebuild },
                {
                    context: {
                        wreckedBy: 'bomb',
                        monkeyX: 100,
                        grounded: true,
                        reducedMotion: false,
                        ...over,
                        loosePieces: Array.from({ length: 8 }, (_, id) =>
                            piece(id, 100 + id, { letter: true, light: true }),
                        ),
                    },
                },
            );

            events.emit('rebuild.requested', { surprise, finale });

            expect(log).toEqual(['+monkey/rebuild', ...said]);
        },
    );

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

describe('a bomb in the middle of a number', () => {
    // A world as simple as can be: what he is asked, he does at once, on the pieces that are still
    // there; the blast spills what he holds and breaks one more piece.
    const interrupted = (
        wish: RebuildWish,
        cut: MonkeyRequest['type'],
        loosePieces: LoosePiece[],
    ): { log: string[]; left: LiveContext; stale: MonkeyRequest[] } => {
        const context = {
            reducedMotion: false,
            pageWidth: 1000,
            monkeyX: 400,
            grounded: true,
            loosePieces,
            carrying: [] as number[],
        };
        const { events, motor, log, advance } = stage(
            { rebuild, flee },
            { context },
        );
        const stale: MonkeyRequest[] = [];
        const away = new Map(loosePieces.map((each) => [each.id, each]));
        // Out of place, on their way home.
        let astray: readonly number[] = [];
        const has = (id: number): boolean =>
            astray.includes(id) ||
            context.carrying.includes(id) ||
            context.loosePieces.some((each) => each.id === id);
        const leave = (ids: readonly number[]): Outcome => {
            const there = ids.filter(has);
            context.carrying = context.carrying.filter(
                (id) => !ids.includes(id),
            );
            context.loosePieces = context.loosePieces.filter(
                ({ id }) => !ids.includes(id),
            );
            return there.length > 0 ? 'done' : 'failed';
        };
        // Everything he holds, and what is out of place, falls where it was.
        const spill = (): void => {
            context.loosePieces = [
                ...context.loosePieces,
                ...[...context.carrying, ...astray].flatMap(
                    (id) => away.get(id) ?? [],
                ),
            ];
            context.carrying = [];
            astray = [];
        };
        const carryOut = (request: MonkeyRequest): Outcome => {
            switch (request.type) {
                case 'walk':
                    context.monkeyX = request.x;
                    return 'done';
                case 'scoop': {
                    const outcome = leave(request.pieces);
                    context.carrying = [...request.pieces];
                    return outcome;
                }
                case 'misplace': {
                    const outcome = leave(request.pieces);
                    astray = request.pieces;
                    return outcome;
                }
                case 'topple':
                    spill();
                    return 'done';
                case 'send':
                case 'kick':
                    if (!request.pieces.every(has)) {
                        stale.push(request);
                    }
                    astray = [];
                    return leave(request.pieces);
                case 'carry': {
                    const outcome = leave([request.piece]);
                    context.carrying = [request.piece];
                    return outcome;
                }
                case 'place':
                    return leave([request.piece]);
                default:
                    return 'done';
            }
        };
        const blast = (): void => {
            events.emit('bomb.placed', { id: 1, at: { x: 500, y: 700 } });
            const another = piece(9, 700, { light: true });
            away.set(9, another);
            spill();
            context.loosePieces = [...context.loosePieces, another].map(
                (each) => ({ ...each, x: each.x + 150 }),
            );
        };
        events.emit('rebuild.requested', wish);
        let bombed = false;
        for (let turn = 0; turn < 200 && log.at(-1) !== OVER; turn++) {
            const [request] = motor.pending as MonkeyRequest[];
            if (!request) {
                advance(100);
            } else if (request.type === cut && !bombed) {
                bombed = true;
                blast();
            } else {
                motor.finish(carryOut(request));
            }
        }
        expect(bombed).toBe(true);
        return { log, left: context, stale };
    };
    const OVER = '-monkey/rebuild:done';
    const letters = [420, 440, 460, 480].map((x, id) =>
        piece(id, x, { homeX: 100, light: true, onFloor: true }),
    );
    // Between him and its home: he runs round it first.
    const photo = piece(4, 300, { homeX: 600, round: true, onFloor: true });

    it.each<[RebuildNumber, MonkeyRequest['type'], LoosePiece[]]>([
        ['armful', 'scoop', letters],
        ['armful', 'send', letters],
        ['kick', 'kick', letters],
        ['roll', 'walk', [photo]],
        ['roll', 'kick', [photo]],
    ])(
        'has every piece home in the end, a %s cut as he is told to %s',
        (opener, cut, loosePieces) => {
            const { log, left, stale } = interrupted(
                { opener },
                cut,
                loosePieces,
            );

            expect(log.slice(-2)).toEqual(['done', OVER]);
            expect(left).toMatchObject({ loosePieces: [], carrying: [] });
            expect(stale).toEqual([]);
        },
    );

    // They hop home, or five of them leave with the opener and something goes wrong with the others.
    const name = Array.from({ length: 8 }, (_, id) =>
        piece(id, 420 + id * 20, {
            homeX: 100,
            area: 100 + id * 10,
            letter: true,
            light: true,
        }),
    );

    it.each<[Surprise, MonkeyRequest['type']]>([
        ['typo', 'misplace'],
        ['typo', 'walk'],
        ['crooked', 'jump'],
        ['topple', 'topple'],
        ['whistle', 'pose'],
        ['whistle', 'send'],
    ])(
        'has every piece home in the end, a %s cut as he is told to %s',
        (surprise, cut) => {
            const { log, left, stale } = interrupted(
                { opener: 'armful', surprise },
                cut,
                name,
            );

            expect(log.at(-1)).toBe(OVER);
            expect(left).toMatchObject({ loosePieces: [], carrying: [] });
            expect(stale).toEqual([]);
        },
    );
});
