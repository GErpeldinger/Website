import { describe, expect, it } from 'vitest';
import { Way } from '../../../../../../assets/game/activities/monkey/search/way';
import { acting, play, type Changing } from '../acting';
import { piece } from '../stage';

const carry = (id: number): unknown => ({
    type: 'carry',
    piece: id,
    pace: 'run',
});
const send = (pieces: number[], path = 'arc'): unknown => ({
    type: 'send',
    pieces,
    path,
    gap: 0,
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
