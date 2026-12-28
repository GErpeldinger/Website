import { describe, expect, it, vi } from 'vitest';
import type { Programme } from '../../../../../../assets/game/activities/monkey/rebuild/programme';
import {
    tidy,
    type Tidying,
} from '../../../../../../assets/game/activities/monkey/rebuild/tidy';
import type { Finale } from '../../../../../../assets/game/events/game_events';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { answering, type Changing } from '../acting';
import { piece } from '../stage';

type Script = ReturnType<typeof answering>;

const saying =
    (line: string): Tidying['done'] =>
    (act) => {
        act.say(line, undefined, { force: true });
    };

// A tidy, answered step by step: at a run, with nothing to say on the way, unless told otherwise.
const tidying = (world: Changing, options: Partial<Tidying> = {}): Script =>
    answering(
        (act) =>
            tidy(act, {
                pace: 'run',
                done: saying('done'),
                pause: () => undefined,
                ...options,
            }),
        world,
    );
const said = ({ say }: Script): string[] => say.mock.calls.map(([key]) => key);

const typeOf = (request: unknown): unknown =>
    typeof request === 'object' && request !== null && 'type' in request
        ? request.type
        : undefined;

// Waiting for the last piece, in the visitor's hand.
const ASKING = { type: 'pose', pose: 'impatient', ms: 100 };

describe('tidying the broken pieces', () => {
    it('ends at once when it does not know of any', () => {
        expect(tidying({}).next()).toBe('end');
    });

    it('takes the nearest to the origin when it does not know where he stands', () => {
        const run = tidying(
            { loosePieces: [piece(0, 300), piece(1, 100)] },
            { pace: 'walk' },
        );

        expect(run.next()).toEqual({ type: 'carry', piece: 1, pace: 'walk' });
    });

    it('keeps the first of two pieces at the same distance', () => {
        const run = tidying({
            monkeyX: 200,
            loosePieces: [piece(4, 100), piece(5, 300)],
        });

        expect(run.next()).toMatchObject({ piece: 4 });
    });

    it('says the pause’s line without resting when it has no duration, and rests without a line', () => {
        const run = tidying(
            { loosePieces: [piece(0, 10)] },
            {
                pause: (placed) =>
                    placed === 1 ? { line: 'build' } : { ms: 500 },
            },
        );
        run.next();
        run.next();

        expect(run.next()).toEqual({ type: 'carry', piece: 0, pace: 'run' });
        expect(run.say).toHaveBeenCalledWith('build');
    });

    it('rests for the pause’s duration', () => {
        const run = tidying(
            { loosePieces: [piece(0, 10)] },
            { pause: () => ({ ms: 500 }) },
        );
        run.next();
        run.next();

        expect(run.next()).toEqual({ type: 'wait', ms: 500 });
        expect(run.say).not.toHaveBeenCalled();
    });

    it('asks for the piece in the visitor’s hand for 6 s, then says who has it', () => {
        const run = tidying({ loosePieces: [], pieceHeld: true });

        for (let look = 0; look < 60; look++) {
            expect(run.next()).toEqual(ASKING);
        }
        expect(said(run)).toEqual(['give', 'giveAgain']);
        run.say.mockClear();
        expect(run.next()).toBe('end');
        expect(run.say.mock.calls).toEqual([
            ['oneMissing', undefined, { force: true }],
        ]);
    });

    it('takes the piece the visitor lets go of, and waits as long for the next', () => {
        const run = tidying({ loosePieces: [], pieceHeld: true });
        for (let look = 0; look < 60; look++) {
            run.next();
        }

        expect(
            run.next({ pieceHeld: false, loosePieces: [piece(3, 10)] }),
        ).toMatchObject({ type: 'carry', piece: 3 });

        // Taken again before he got to it.
        expect(
            run.next({ pieceHeld: true, loosePieces: [] }, 'failed'),
        ).toEqual(ASKING);
        expect(run.next({ pieceHeld: false })).toBe('end');
        // He asks as he did the first time.
        expect(said(run)).toEqual(['give', 'giveAgain', 'give', 'done']);
        expect(run.say).toHaveBeenLastCalledWith('done', undefined, {
            force: true,
        });
    });

    it('goes on with the other pieces while the visitor holds one', () => {
        const run = tidying({ loosePieces: [piece(0, 10)], pieceHeld: true });

        expect(run.next()).toMatchObject({ type: 'carry', piece: 0 });
    });
});

describe('the pieces he put back badly', () => {
    const turned = [{ id: 5, homeX: 40 }];
    const slaps = (run: Script, steps = 7): unknown[] => {
        const asked: unknown[] = [];
        for (let step = 0; step < steps; step++) {
            asked.push(run.next());
        }
        return asked;
    };

    it('are slapped straight once none is loose, and count as brought home', () => {
        const pause = vi.fn<Tidying['pause']>();
        const run = tidying(
            {
                monkeyX: 0,
                loosePieces: [piece(0, 10)],
                turnedPieces: turned,
                reducedMotion: false,
            },
            { pause },
        );
        expect(run.next()).toMatchObject({ type: 'carry', piece: 0 });
        run.next();
        expect(run.next({ loosePieces: [] })).toMatchObject({ type: 'face' });
        expect(pause).toHaveBeenLastCalledWith(1);
        expect(slaps(run, 6)).toContainEqual({
            type: 'send',
            pieces: [5],
            path: 'arc',
            gap: 0,
        });
        expect(run.next({ turnedPieces: [] })).toBe('end');
        expect(pause).toHaveBeenLastCalledWith(2);
        expect(said(run)).toEqual(['crooked', 'done']);
    });

    it('are sent straight from afar where nothing weighs, or after three tries', () => {
        const send = {
            type: 'send',
            pieces: [5],
            path: 'straight',
            gap: 60,
        };
        const floating = tidying({
            turnedPieces: turned,
            zeroGravity: true,
            reducedMotion: false,
        });
        expect(floating.next()).toEqual(send);

        const run = tidying({
            monkeyX: 0,
            turnedPieces: turned,
            reducedMotion: false,
        });
        const asked = [...slaps(run), ...slaps(run), ...slaps(run)];
        expect(asked.filter((each) => typeOf(each) === 'jump')).toHaveLength(3);
        expect(run.next()).toEqual({ ...send, path: 'arc' });
        // He gives up in the end.
        run.next();
        run.next();
        expect(run.next()).toBe('end');
        expect(said(run).at(-1)).toBe('oneMissing');
    });
});

// A show in which a crowd is stomped for first.
const programme: Programme = {
    key: '1/0',
    size: 'full',
    pieces: 27,
    style: 'showman',
    opener: 'stomp',
    surprise: undefined,
};

// The same as a show, by a monkey on his feet who may move.
const script = (fields: Changing, options: Partial<Tidying> = {}): Script =>
    tidying(
        {
            monkeyX: 0,
            grounded: true,
            reducedMotion: false,
            zeroGravity: false,
            loosePieces: [],
            flyingPieces: [],
            pieceHeld: false,
            ...fields,
        },
        { programme, ...options },
    );
// The finales he leaves the page to.
const finales = ({ emit }: Script): unknown[] => emit.mock.calls;
const finaleOf = (finale: Finale): unknown[] => [
    'rebuild.finished',
    { finale },
];
const light = (id: number, x: number, homeX = x): LoosePiece =>
    piece(id, x, { homeX, light: true });

describe('a hurried tidy', () => {
    it('stomps for a crowd of light pieces, and carries what is left', () => {
        const crowd = [1, 2, 3, 4].map((id) => light(id, id));
        const run = script({ loosePieces: [...crowd, piece(9, 0)] });

        expect(run.next()).toEqual({ type: 'jump', vx: 0, vy: -6 });
        expect(run.next()).toMatchObject({
            type: 'send',
            pieces: [1, 2, 3, 4],
        });
        expect(
            run.next({
                loosePieces: [piece(9, 0)],
                flyingPieces: [1, 2, 3, 4],
            }),
        ).toMatchObject({ type: 'carry', piece: 9 });
    });

    it('deals the stack in his hands, and puts home by hand the one piece left', () => {
        const run = script({ carrying: [1, 2, 3], loosePieces: [piece(9, 0)] });

        expect(run.next()).toEqual({
            type: 'send',
            pieces: [3, 2, 1],
            path: 'disc',
            gap: 100,
            held: true,
        });
        expect(run.next({ carrying: [1] })).toEqual({
            type: 'place',
            piece: 1,
            pace: 'run',
        });
    });

    it('deals the stack in his hands before he asks for the last piece', () => {
        const run = script({
            carrying: [1, 2],
            loosePieces: [],
            pieceHeld: true,
        });

        expect(run.next()).toMatchObject({ type: 'send', pieces: [2, 1] });
        expect(run.next({ carrying: [2] })).toMatchObject({ type: 'place' });
        expect(said(run)).toEqual([]);
        expect(run.next({ carrying: [] })).toEqual(ASKING);
        expect(said(run)).toEqual(['give']);
    });

    it.each<[string, Changing, Partial<Tidying>]>([
        ['under reduced motion', { reducedMotion: true }, {}],
        ['when he does it on his own', {}, { programme: undefined }],
    ])(
        'puts a stack home piece by piece, from the top, %s',
        (_when, fields, options) => {
            const run = script({ carrying: [1, 2], ...fields }, options);

            expect(run.next()).toMatchObject({ type: 'place', piece: 2 });
            expect(run.next({ carrying: [1] })).toMatchObject({
                type: 'place',
                piece: 1,
            });
        },
    );

    it('goes for the pieces a stomp failed to send after the others', () => {
        const crowd = [1, 2, 3, 4].map((id) => light(id, id));
        const run = script({ loosePieces: [...crowd, piece(9, 500)] });
        run.next();

        expect(run.next({}, 'failed')).toMatchObject({
            type: 'carry',
            piece: 9,
        });
    });

    it('throws a light piece home from where he picked it up', () => {
        const run = script({ loosePieces: [light(1, 20, 600)] });

        expect(run.next()).toMatchObject({ type: 'carry', piece: 1 });
        expect(run.next({ loosePieces: [], monkeyX: 30 })).toEqual({
            type: 'face',
            direction: 'right',
        });
        expect(run.next()).toEqual({
            type: 'send',
            pieces: [1],
            path: 'disc',
            gap: 0,
        });
        expect(run.next({ flyingPieces: [1] })).toEqual({
            type: 'wait',
            ms: 100,
        });
    });

    it('decides from where he stands with the piece, not from where he set out', () => {
        const run = script({ loosePieces: [light(1, 550, 600)] });
        run.next();

        expect(run.next({ loosePieces: [], monkeyX: 540 })).toEqual({
            type: 'place',
            piece: 1,
            pace: 'run',
        });
    });

    it('pushes every piece straight home in zero gravity, without a stomp', () => {
        const run = script({
            zeroGravity: true,
            loosePieces: [
                piece(9, 0),
                ...[1, 2, 3, 4].map((id) => light(id, id)),
            ],
        });

        expect(run.next()).toMatchObject({ type: 'carry', piece: 9 });
        run.next();
        expect(run.next()).toMatchObject({ path: 'straight', pieces: [9] });
    });

    it.each<[string, Changing, Partial<Tidying>]>([
        ['under reduced motion', { reducedMotion: true }, {}],
        ['when he does it on his own', {}, { programme: undefined }],
    ])('carries each piece all the way %s', (_when, fields, options) => {
        const run = script(
            {
                loosePieces: [1, 2, 3, 4].map((id) => light(id, id, 600)),
                ...fields,
            },
            options,
        );

        expect(run.next()).toMatchObject({ type: 'carry', piece: 1 });
        expect(run.next()).toMatchObject({ type: 'place', piece: 1 });
    });

    it('lets fall a piece he could not throw', () => {
        const run = script({ loosePieces: [light(1, 20, 600)] });
        run.next();
        run.next();
        run.next();
        run.next({}, 'failed');

        expect(run.next()).toEqual({ type: 'drop' });
    });

    it('counts each piece of a stomp for what he says and how long he rests', () => {
        const crowd = [1, 2, 3, 4].map((id) => light(id, id));
        const asked: number[] = [];
        const run = script(
            { loosePieces: [...crowd, piece(9, 0)] },
            {
                pause: (placed) => {
                    asked.push(placed);
                    return placed === 2 ? { line: 'build' } : undefined;
                },
            },
        );
        run.next();
        run.next();

        run.next({ loosePieces: [piece(9, 0)], flyingPieces: [1, 2, 3, 4] });

        expect(asked).toEqual([1, 2, 3, 4]);
        expect(said(run)).toEqual(['build']);
    });
});

describe('the end of a tidy', () => {
    it('is said once the last flight has landed, not before', () => {
        const run = script({ loosePieces: [], flyingPieces: [1] });

        for (let look = 0; look < 100; look++) {
            expect(run.next()).toEqual({ type: 'wait', ms: 100 });
        }
        expect(said(run)).toEqual([]);
        expect(run.next({ flyingPieces: [] })).toBe('end');
        expect(said(run)).toEqual(['done']);
    });

    it('comes after a flight broken in the air has gone home after all', () => {
        const run = script({ flyingPieces: [1] });
        run.next();

        expect(
            run.next({ flyingPieces: [], loosePieces: [piece(1, 50)] }),
        ).toMatchObject({ type: 'carry', piece: 1 });
    });

    // One piece lies about, and the visitor takes it each time he comes for it, then drops it.
    const takenThrice = (fields: Changing = {}): Script => {
        const run = script({ loosePieces: [piece(1, 50)], ...fields });
        run.next();
        for (let time = 1; time <= 3; time++) {
            expect(
                run.next({ loosePieces: [], pieceHeld: true }, 'failed'),
            ).toEqual(ASKING);
            const then = run.next({
                loosePieces: [piece(1, 50)],
                pieceHeld: false,
            });
            if (time < 3) {
                expect(then).toMatchObject({ type: 'carry', piece: 1 });
            } else {
                expect(then).toEqual({
                    type: 'send',
                    pieces: [1],
                    path:
                        fields.zeroGravity === true ||
                        fields.reducedMotion !== undefined
                            ? 'straight'
                            : 'arc',
                    gap: 60,
                });
            }
        }
        return run;
    };

    it('is not said over a piece taken from him three times: it is sent from the floor', () => {
        const run = takenThrice();
        expect(said(run)).toEqual(['give', 'give', 'give']);

        expect(run.next({ loosePieces: [], flyingPieces: [1] })).toEqual({
            type: 'wait',
            ms: 100,
        });
        expect(run.next({ flyingPieces: [] })).toBe('end');
        expect(said(run)).toEqual(['give', 'give', 'give', 'done']);
    });

    it.each<[string, Changing]>([
        ['reduced motion', { reducedMotion: true }],
        ['zero gravity', { zeroGravity: true }],
    ])('sends it without a spin under %s', (_when, fields) => {
        takenThrice(fields);
    });

    it('is worth a word when it left, not when the visitor had it', () => {
        const sending = (): {
            run: Script;
            asked: number[];
        } => {
            const asked: number[] = [];
            const run = script(
                { loosePieces: [piece(1, 50), piece(2, 60)] },
                {
                    pause: (placed) => {
                        asked.push(placed);
                        return undefined;
                    },
                },
            );
            run.next();
            for (let time = 1; time < 6; time++) {
                run.next({}, 'failed');
            }
            expect(run.next({}, 'failed')).toMatchObject({
                type: 'send',
                pieces: [1, 2],
            });
            return { run, asked };
        };

        const left = sending();
        left.run.next();
        expect(left.asked).toEqual([1, 2]);
        const refused = sending();
        refused.run.next({}, 'failed');
        expect(refused.asked).toEqual([]);
    });

    it('comes even if the visitor takes that piece every time, and says who has it', () => {
        const run = takenThrice();

        // Caught in the air and dropped, or in hand when he sends it.
        expect(run.next()).toMatchObject({ type: 'send', pieces: [1] });
        expect(run.next({}, 'failed')).toMatchObject({ type: 'send' });
        expect(run.next()).toBe('end');
        expect(said(run)).toEqual(['give', 'give', 'give', 'oneMissing']);
    });

    it('is not brought closer by pieces that did get home and were broken again', () => {
        const run = script({ loosePieces: [piece(1, 50)] });
        run.next();

        for (let time = 0; time < 10; time++) {
            expect(run.next()).toMatchObject({ type: 'place', piece: 1 });
            expect(
                run.next({ loosePieces: [], flyingPieces: [2] }),
            ).toMatchObject({ type: 'wait' });
            expect(run.next({ loosePieces: [piece(1, 50)] })).toMatchObject({
                type: 'carry',
                piece: 1,
            });
        }
    });
});

describe('the finale of a hurried tidy', () => {
    const ask = (finale: Finale): Pick<Changing, 'trigger' | 'now'> => ({
        now: 0,
        trigger: { name: 'rebuild.requested', payload: { finale } },
    });
    const six = [1, 2, 3, 4, 5, 6].map((id) => piece(id, id * 100));

    it('comes in place of the usual word once six pieces or more are home', () => {
        const run = script({ ...ask('bow'), loosePieces: six });
        run.next();

        expect(run.next({ loosePieces: [], flyingPieces: [6] })).toMatchObject({
            type: 'place',
        });
        expect(run.next()).toMatchObject({ type: 'wait' });
        expect(said(run)).toEqual([]);
        expect(finales(run)).toEqual([]);
        expect(run.next({ flyingPieces: [] })).toBe('end');
        expect(said(run)).toEqual([]);
        expect(finales(run)).toEqual([finaleOf('bow')]);
    });

    it('is worth it for the most pieces that were out at once', () => {
        const run = script({ ...ask('bow'), loosePieces: six.slice(1) });
        run.next();
        run.next({ loosePieces: six });
        run.next();
        run.next({ loosePieces: [] });
        run.next();

        expect(finales(run)).toEqual([finaleOf('bow')]);
    });

    it.each<[string, Changing, Partial<Tidying>, string]>([
        ['fewer pieces', { loosePieces: six.slice(1) }, {}, 'done'],
        [
            'a rebuild of his own accord',
            { loosePieces: six },
            { programme: undefined, done: saying('lazyDone') },
            'lazyDone',
        ],
    ])('is not for %s', (_what, fields, options, line) => {
        const run = script({ ...ask('bow'), ...fields }, options);
        run.next();
        run.next();

        expect(run.next({ loosePieces: [] })).toBe('end');
        expect(said(run)).toEqual([line]);
        expect(finales(run)).toEqual([]);
    });

    it('is not played over a missing piece', () => {
        const run = script({ ...ask('bow'), loosePieces: six });
        run.next();
        run.next();
        run.next({ loosePieces: [], pieceHeld: true });
        for (let look = 1; look < 60; look++) {
            run.next();
        }

        expect(run.next()).toBe('end');
        expect(said(run)).toEqual(['give', 'giveAgain', 'oneMissing']);
        expect(finales(run)).toEqual([]);
    });

    describe('the forgotten letter', () => {
        const letters = [1, 2, 3, 4, 5].map((id) => light(id, id));
        const kept = light(6, 200, 600);

        it('is left out of the stomp, and flicked in after everything else', () => {
            const run = script({
                ...ask('letter'),
                loosePieces: [...letters, kept, piece(9, 900)],
            });

            expect(run.next()).toMatchObject({ type: 'jump' });
            expect(run.next()).toMatchObject({ pieces: [1, 2, 3, 4, 5] });
            expect(
                run.next({ loosePieces: [kept, piece(9, 900)] }),
            ).toMatchObject({ type: 'carry', piece: 9 });
            run.next({ loosePieces: [kept] });
            expect(run.next()).toMatchObject({ type: 'carry', piece: 6 });
            run.next({ loosePieces: [] });
            expect(run.next()).toMatchObject({ pose: 'flick' });
            expect(run.next()).toMatchObject({ type: 'send', pieces: [6] });
            expect(run.next({ flyingPieces: [6] })).toMatchObject({
                pose: 'flick',
            });
            expect(said(run)).toEqual([]);
            expect(run.next({ flyingPieces: [] })).toBe('end');
            expect(finales(run)).toEqual([finaleOf('letter')]);
        });

        // The letter was flicked in, then piece 9 broke, or came back from the visitor's hand.
        it.each<[string, Changing]>([
            ['lying about', { loosePieces: [piece(9, 900)] }],
            ['left in his hands', { carrying: [9] }],
        ])(
            'gives way to the frame when another piece came last, %s',
            (_where, broken) => {
                const run = script({ ...ask('letter'), loosePieces: six });
                run.next();
                run.next();
                run.next({ loosePieces: [kept] });
                run.next();
                run.next();
                expect(run.next()).toMatchObject({ type: 'send', pieces: [6] });

                run.next({ loosePieces: [], ...broken });
                run.next();
                run.next({ loosePieces: [], carrying: undefined });

                expect(finales(run)).toEqual([finaleOf('frame')]);
            },
        );

        it('makes no word about the work wait: it is the last piece', () => {
            const run = script(
                { ...ask('letter'), loosePieces: [...six.slice(1), kept] },
                { pause: () => ({ line: 'build', ms: 500 }) },
            );
            run.next();
            run.next();

            expect(run.next({ loosePieces: [kept] })).toMatchObject({
                type: 'carry',
                piece: 6,
            });
            expect(said(run)).toEqual([]);
        });

        it('is sent from where it lies after three failures, and he then frames the page', () => {
            const run = script({ ...ask('letter'), loosePieces: six });
            run.next();
            run.next({ loosePieces: [kept] });
            run.next();
            for (let time = 1; time < 3; time++) {
                expect(run.next({}, 'failed')).toMatchObject({ type: 'carry' });
            }

            expect(run.next({}, 'failed')).toEqual({
                type: 'send',
                pieces: [6],
                path: 'arc',
                gap: 60,
            });
            expect(run.next({ loosePieces: [] })).toBe('end');
            expect(finales(run)).toEqual([finaleOf('frame')]);
        });

        it('gives way to the frame when no piece was light enough to forget', () => {
            const run = script({ ...ask('letter'), loosePieces: six });
            run.next();
            run.next();

            expect(run.next({ loosePieces: [] })).toBe('end');
            expect(finales(run)).toEqual([finaleOf('frame')]);
        });

        it('gives way to the frame when it got home without him', () => {
            const run = script({ ...ask('letter'), loosePieces: six });
            run.next();
            run.next();
            run.next({ loosePieces: [kept] });

            expect(run.next({ loosePieces: [] }, 'failed')).toBe('end');
            expect(finales(run)).toEqual([finaleOf('frame')]);
        });

        it('is given up like any other in the end, and he says who has it', () => {
            const run = script({ ...ask('letter'), loosePieces: six });
            run.next();
            run.next({ loosePieces: [kept] });
            run.next();
            for (let time = 1; time < 6; time++) {
                run.next({}, 'failed');
            }

            expect(run.next({}, 'failed')).toBe('end');
            expect(said(run)).toEqual(['oneMissing']);
        });

        it('lets him wait as long for the next piece in the visitor’s hand', () => {
            const run = script({ ...ask('letter'), loosePieces: six });
            run.next();
            run.next();
            run.next({ loosePieces: [], pieceHeld: true });
            for (let look = 1; look < 60; look++) {
                run.next();
            }
            run.next({ loosePieces: [kept], pieceHeld: false });

            expect(
                run.next({ loosePieces: [], pieceHeld: true }, 'failed'),
            ).toMatchObject(ASKING);
        });
    });
});

describe('the board, in a hurried tidy', () => {
    const board = piece(9, 0, {
        homeX: 100,
        heavy: true,
        area: 50_000,
        onFloor: true,
    });
    const others = (count: number): LoosePiece[] =>
        Array.from({ length: count }, (_, id) => piece(id, 300 + id));
    // Everything else is home: he is left with the board.
    const alone = (
        count: number,
        fields: Changing = {},
        options: Partial<Tidying> = {},
    ): Script & { step: unknown } => {
        const run = script(
            { loosePieces: [board, ...others(count - 1)], ...fields },
            options,
        );
        run.next();
        run.next();
        return { ...run, step: run.next({ loosePieces: [board] }) };
    };

    it('goes last, however near it lies', () => {
        const run = script({ loosePieces: [board, ...others(5)] });

        expect(run.next()).toMatchObject({ type: 'carry', piece: 0 });
    });

    it('is struggled with once, then put home from his hands', () => {
        const run = alone(6);

        expect(run.step).toMatchObject({ type: 'strain', piece: 9, ms: 800 });
        expect(run.next()).toEqual({ type: 'carry', piece: 9, pace: 'run' });
        expect(run.next()).toEqual({ type: 'place', piece: 9, pace: 'run' });
        run.next({ loosePieces: [] });
        expect(said(run)).toEqual(['onThree']);
        expect(finales(run)).toEqual([finaleOf('frame')]);
    });

    it('is just carried after a struggle that did not get it home', () => {
        const run = alone(6);
        run.next();

        expect(run.next({}, 'failed')).toEqual({
            type: 'carry',
            piece: 9,
            pace: 'run',
        });
        expect(run.next()).toMatchObject({ type: 'place' });
        expect(said(run)).toEqual(['onThree']);
    });

    it.each<[string, number, Changing]>([
        ['fewer than six pieces', 5, {}],
        ['reduced motion', 6, { reducedMotion: true }],
    ])('is just carried, last, with %s', (_when, count, fields) => {
        const run = alone(count, fields);

        expect(run.step).toMatchObject({ type: 'carry', piece: 9 });
        expect(run.next()).toMatchObject({ type: 'place', piece: 9 });
        expect(said(run)).toEqual([]);
    });

    it('is sent from where it lies after three failures', () => {
        const run = alone(6);
        run.next();
        run.next({}, 'failed');
        run.next({}, 'failed');

        expect(run.next({}, 'failed')).toMatchObject({
            type: 'send',
            pieces: [9],
        });
    });

    it('goes in its turn where nothing weighs, or when he tidies of his own accord', () => {
        for (const [fields, options] of [
            [{ zeroGravity: true }, {}],
            [{}, { programme: undefined }],
        ] as const) {
            const run = script(
                { loosePieces: [board, ...others(5)], ...fields },
                options,
            );

            expect(run.next()).toMatchObject({ type: 'carry', piece: 9 });
        }
    });

    it('goes before the forgotten letter', () => {
        const letter = light(8, 900);
        const run = script({
            trigger: {
                name: 'rebuild.requested',
                payload: { finale: 'letter' },
            },
            loosePieces: [letter, board, ...others(4)],
        });
        run.next();
        run.next();

        expect(run.next({ loosePieces: [letter, board] })).toMatchObject({
            type: 'strain',
            piece: 9,
        });
        run.next({}, 'failed');
        // It failed once: still before the letter, which has not been tried.
        expect(run.next({}, 'failed')).toMatchObject({
            type: 'carry',
            piece: 9,
        });
    });
});
