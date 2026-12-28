import { describe, expect, it } from 'vitest';
import { Way } from '../../../../../../assets/game/activities/monkey/search/way';
import { acting, play, type Changing } from '../acting';
import { piece } from '../stage';

const carry = (id: number): unknown => ({
    type: 'carry',
    piece: id,
    pace: 'run',
});
const send = (pieces: number[], path = 'arc', lean = 0): unknown => ({
    type: 'send',
    pieces,
    path,
    gap: 0,
    lean,
});
const face = (direction: string): unknown => ({ type: 'face', direction });
const mood = (name: string): unknown => ({ type: 'mood', mood: name });
const fist = { type: 'pose', pose: 'swat', ms: 180 };
const thrown = (id: number, direction = 'right'): unknown[] => [
    mood('cross'),
    carry(id),
    face(direction),
    send([id]),
    fist,
    mood('calm'),
];

// He stands at 300 and touches piece 2, whose home is at 500.
const world = (over: Changing = {}): Changing => ({
    monkeyX: 300,
    reducedMotion: false,
    zeroGravity: false,
    carrying: [],
    loosePieces: [piece(1, 310), piece(2, 340, { homeX: 500 }), piece(3, 380)],
    inHisWay: [2],
    ...over,
});

const clearing = (
    over?: Changing,
    ...outcomes: 'failed'[]
): ReturnType<typeof play<boolean>> =>
    play(new Way().clear(acting(world(over))), ...outcomes);

const isBlocked = (over?: Changing): boolean =>
    new Way().isBlocked(acting(world(over)).context());

describe('what he throws', () => {
    it('is the piece he touches, home from where he stands', () => {
        expect(isBlocked()).toBe(true);
        expect(clearing()).toEqual({ asked: thrown(2), end: true });
    });

    it('goes the way its home is', () => {
        const at = (homeX: number): unknown[] =>
            clearing({ loosePieces: [piece(2, 340, { homeX })] }).asked;

        expect(at(299)).toEqual(thrown(2, 'left'));
        expect(at(300)).toEqual(thrown(2, 'right'));
        expect(clearing({ monkeyX: undefined }).asked).toEqual(thrown(2));
    });

    it('is the nearest when he touches several', () => {
        expect(clearing({ inHisWay: [3, 2] }).asked[1]).toEqual(carry(2));
    });

    it('goes straight under reduced motion', () => {
        expect(clearing({ reducedMotion: true }).asked[3]).toEqual(
            send([2], 'straight'),
        );
    });

    it.each<[string, Changing]>([
        ['he touches none', { inHisWay: [] }],
        [
            'the world does not say',
            { inHisWay: undefined, carrying: undefined },
        ],
        ['nothing is loose', { loosePieces: undefined }],
    ])('is nothing when %s', (_what, over) => {
        expect(isBlocked(over)).toBe(false);
        expect(clearing(over)).toEqual({ asked: [], end: false });
    });

    it('is first what he already has overhead, with no word about it', () => {
        const full = { carrying: [7, 8], inHisWay: [] };
        expect(isBlocked(full)).toBe(true);
        expect(clearing({ ...full, inHisWay: [2] })).toEqual({
            asked: [send([7, 8]), fist],
            end: true,
        });
    });

    it('is a piece twice at most, whatever becomes of it, and each on its own count', () => {
        const way = new Way();
        const again = (id: number): boolean =>
            play(way.clear(acting(world({ inHisWay: [id] })))).end;

        expect([again(2), again(2), again(2)]).toEqual([true, true, false]);
        expect(again(3)).toBe(true);
    });
});

describe('a throw that goes wrong', () => {
    it('ends when he can’t take the piece, and still counts', () => {
        const run = new Way().clear(acting(world()));
        run.next();
        run.next('done');

        expect(run.next('failed').value).toEqual(mood('calm'));
        expect(run.next('done')).toEqual({ value: true, done: true });
    });

    it('lets go of a piece that does not leave', () => {
        const run = new Way().clear(acting(world()));
        run.next();
        run.next('done');
        run.next('done');
        expect(run.next('done').value).toEqual(send([2]));

        expect(run.next('failed').value).toEqual({ type: 'drop' });
        expect(run.next('done').value).toEqual(fist);
    });
});

it('swears at the first piece, then at one in three', () => {
    const way = new Way();
    const said = [1, 2, 3, 4, 5, 6, 7].map((id) => {
        const act = acting(
            world({ loosePieces: [piece(id, 320)], inHisWay: [id] }),
        );
        play(way.clear(act));
        return act.say.mock.calls;
    });

    const line = [['inTheWay', undefined, { force: true }]];
    expect(said).toEqual([line, [], [], line, [], [], line]);
});

describe('a throw he is too angry to aim', () => {
    const plant = (id: number, side: string): unknown => ({
        type: 'plant',
        piece: id,
        side,
    });
    const angry = (over: Changing = {}): Changing =>
        world({
            roll: 0.24,
            pageWidth: 1000,
            cigarette: { x: 600, y: 690 },
            ...over,
        });
    const missed = (over?: Changing): boolean => {
        const { asked } = play(new Way().clear(acting(angry(over))));
        return asked.some(({ type }) => type === 'plant');
    };

    it('plants the piece in the side away from his cigarette, with a word for it alone', () => {
        const act = acting(angry());

        expect(play(new Way().clear(act))).toEqual({
            asked: [
                mood('cross'),
                carry(2),
                face('left'),
                plant(2, 'left'),
                fist,
                mood('calm'),
            ],
            end: true,
        });
        expect(act.say.mock.calls).toEqual([
            ['missed', undefined, { force: true }],
        ]);
    });

    it.each<[string, Changing, string]>([
        ['on the left', { cigarette: { x: 499, y: 690 } }, 'right'],
        ['in the middle', { cigarette: { x: 500, y: 690 } }, 'left'],
        ['gone', { cigarette: undefined }, 'left'],
        ['on a page of no known width', { pageWidth: undefined }, 'left'],
    ])('picks the side when it is %s', (_where, over, side) => {
        const { asked } = play(new Way().clear(acting(angry(over))));
        expect(asked[3]).toEqual(plant(2, side));
    });

    it('goes home, with no word, where it has no room', () => {
        const act = acting(angry());
        const { asked } = play(
            new Way().clear(act),
            'done',
            'done',
            'done',
            'failed',
        );

        expect(asked.slice(3)).toEqual([
            plant(2, 'left'),
            face('right'),
            expect.objectContaining({ type: 'send', pieces: [2] }),
            fist,
            mood('calm'),
        ]);
        expect(act.say).not.toHaveBeenCalled();
    });

    it('is about one in four, and none where the game is calm or gravity gone', () => {
        expect(missed()).toBe(true);
        expect(missed({ deviceTier: 'full' })).toBe(true);
        expect(missed({ roll: 0.25 })).toBe(false);
        expect(missed({ roll: undefined })).toBe(false);
        expect(missed({ reducedMotion: true })).toBe(false);
        expect(missed({ reducedMotion: undefined })).toBe(false);
        expect(missed({ deviceTier: 'lite' })).toBe(false);
        expect(missed({ zeroGravity: true })).toBe(false);
    });

    it('goes home after all once gravity is gone while he takes the piece', () => {
        const over = angry();
        const run = new Way().clear(acting(over));
        run.next();
        expect(run.next('done').value).toEqual(carry(2));

        over.zeroGravity = true;
        expect(run.next('done').value).toEqual(face('right'));
        expect(run.next('done').value).toEqual(send([2], 'straight'));
    });

    it('is never two in a row, unless the director wants them all', () => {
        const row = (over: Changing): boolean[] => {
            const way = new Way();
            return [1, 2, 3].map((id) => {
                const { asked } = play(
                    way.clear(
                        acting(
                            angry({
                                loosePieces: [piece(id, 320)],
                                inHisWay: [id],
                                ...over,
                            }),
                        ),
                    ),
                );
                return asked.some(({ type }) => type === 'plant');
            });
        };

        expect(row({})).toEqual([true, false, true]);
        expect(row({ wishedMiss: 'planted', roll: 0.9 })).toEqual([
            true,
            true,
            true,
        ]);
    });
});

describe('a throw home that lands badly', () => {
    const DEGREE = Math.PI / 180;
    // Its miss is drawn first, then how it is put.
    const leaning = (roll: number, over: Changing = {}): number => {
        const run = new Way().clear(acting(world({ ...over, roll })));
        const asked = [run.next()];
        while (!asked.at(-1)?.done) {
            asked.push(run.next('done'));
        }
        const sent = asked.find(
            ({ value }) => typeof value === 'object' && value.type === 'send',
        )?.value;
        return typeof sent === 'object' && sent.type === 'send'
            ? (sent.lean ?? NaN) / DEGREE
            : NaN;
    };
    // In his hands already, he does not miss.
    const held = { carrying: [2] };

    it('is upside down one time in ten, crooked by 10 to 25 degrees one in four', () => {
        expect(leaning(0, held)).toBeCloseTo(180);
        expect(leaning(0.099, held)).toBeCloseTo(180);
        expect(leaning(0.1, held)).toBeCloseTo(-10);
        expect(leaning(0.1625, held)).toBeCloseTo(-17.5);
        expect(leaning(0.2249, held)).toBeCloseTo(-25, 1);
        expect(leaning(0.225, held)).toBeCloseTo(10);
        expect(leaning(0.3499, held)).toBeCloseTo(25, 1);
        expect(leaning(0.351, held)).toBe(0);
        expect(leaning(0.3)).toBeCloseTo(19);
    });

    it('is straight where the game is calm, or gravity gone', () => {
        const none: Changing[] = [
            { reducedMotion: true },
            { reducedMotion: undefined },
            { deviceTier: 'lite' },
            { zeroGravity: true },
            { wishedMiss: 'turned', reducedMotion: true },
        ];
        for (const over of none) {
            expect(leaning(0, { ...held, ...over })).toBe(0);
        }
        expect(leaning(0.9, held)).toBe(0);
    });

    it('is by turns upside down and crooked, and never a miss, when the director wants them so', () => {
        const way = new Way();
        const sent = [1, 2, 3].map((id) => {
            const { asked } = play(
                way.clear(
                    acting(
                        world({
                            loosePieces: [piece(id, 320, { homeX: 500 })],
                            inHisWay: [id],
                            wishedMiss: 'turned',
                            roll: 0,
                        }),
                    ),
                ),
            );
            return asked[3];
        });

        expect(sent).toEqual([
            send([1], 'arc', Math.PI),
            send([2], 'arc', 25 * DEGREE),
            send([3], 'arc', Math.PI),
        ]);
    });
});
