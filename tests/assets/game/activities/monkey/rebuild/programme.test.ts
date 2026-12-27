import { describe, expect, it } from 'vitest';
import {
    isShow,
    programme,
    programmeFor,
    type Scene,
} from '../../../../../../assets/game/activities/monkey/rebuild/programme';
import repertoire from '../../../../../../assets/game/activities/monkey/rebuild/repertoire.json';
import { surpriseOf } from '../../../../../../assets/game/activities/monkey/rebuild/surprise';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type {
    RebuildNumber,
    RebuildWish,
} from '../../../../../../assets/game/events/game_events';
import { piece, pieces } from '../stage';

const openers = repertoire.openers as RebuildNumber[];
const bomb: Scene = { pieces: 27, openers, wreckedAgain: false };

describe('the programme of a rebuild', () => {
    it('is not left to chance the first time, whatever the seed', () => {
        for (const seed of [0, 1, 42]) {
            expect(programme(seed, 0, bomb)).toEqual({
                key: `${seed.toString()}/0`,
                size: 'full',
                pieces: 27,
                style: 'showman',
                opener: 'stomp',
                surprise: undefined,
            });
        }
    });

    it('is the same for the same seed and number', () => {
        expect(programme(42, 7, bomb)).toEqual(programme(42, 7, bomb));
        expect(programme(42, 7, bomb).key).toBe('42/7');
    });

    it.each<['style' | 'opener', number]>([
        ['style', Object.keys(repertoire.styles).length],
        ['opener', repertoire.openers.length],
    ])(
        'never has the %s of the one before, and goes through them all',
        (slot, count) => {
            for (let seed = 0; seed < 20; seed++) {
                const played = Array.from(
                    { length: 13 },
                    (_, number) => programme(seed, number, bomb)[slot],
                );
                played.slice(1).forEach((each, before) => {
                    expect(each).not.toBe(played[before]);
                });
                expect(new Set(played.slice(1, 1 + count)).size).toBe(count);
            }
        },
    );

    it('draws the styles and the openers apart, and by the seed', () => {
        const styles = (seed: number): string =>
            Array.from(
                { length: 9 },
                (_, count) => programme(seed, count, bomb).style,
            ).join();

        expect(
            new Set(Array.from({ length: 10 }, (_, seed) => styles(seed))).size,
        ).toBeGreaterThan(4);
        // One key for both slots would tie them: the same order, whatever the seed.
        const pairs = new Set(
            Array.from({ length: 60 }, (_, seed) => {
                const { style, opener } = programme(seed, 1, bomb);
                return `${style} ${opener ?? ''}`;
            }),
        );
        expect(pairs.size).toBe(2 * (repertoire.openers.length - 1));
    });

    it('is one of the page’s own seed', () => {
        // Pinned: another draw would change every rebuild that was ever replayed.
        const drawn = Array.from({ length: 6 }, (_, count) =>
            programme(0.42, count, {
                ...bomb,
                openers: ['stomp', 'throw', 'carry'],
            }),
        );
        expect(drawn.map(({ style }) => style)).toEqual([
            'showman',
            'grump',
            'foreman',
            'showman',
            'foreman',
            'showman',
        ]);
        expect(drawn.map(({ opener }) => opener)).toEqual([
            'stomp',
            'throw',
            'carry',
            'stomp',
            'throw',
            'carry',
        ]);
    });

    it('scales with the job: an opener from 6 pieces, all of it from 15', () => {
        const of = (count: number): unknown => {
            const { size, opener } = programme(1, 0, {
                ...bomb,
                pieces: count,
            });
            return [size, opener];
        };

        expect(of(1)).toEqual(['one', undefined]);
        expect(of(2)).toEqual(['few', undefined]);
        expect(of(5)).toEqual(['few', undefined]);
        expect(of(6)).toEqual(['some', 'stomp']);
        expect(of(14)).toEqual(['some', 'stomp']);
        expect(of(15)).toEqual(['full', 'stomp']);
    });

    it('goes wrong now and then, in a full show', () => {
        const counts = Array.from({ length: 30 }, (_, count) => count);
        const of = (pieces: number): unknown[] =>
            counts.map(
                (count) => programme(1, count, { ...bomb, pieces }).surprise,
            );

        expect(of(15)).toEqual(counts.map((count) => surpriseOf(1, count)));
        expect(new Set(of(15)).size).toBe(5);
        expect(new Set(of(14))).toEqual(new Set([undefined]));
    });

    it('opens with one that fits, the first of them the first time', () => {
        const opening = (count: number, fitting: RebuildNumber[]): unknown =>
            programme(3, count, { ...bomb, openers: fitting }).opener;

        expect(opening(0, ['throw', 'carry'])).toBe('throw');
        expect(
            new Set([1, 2, 3, 4].map((count) => opening(count, ['throw']))),
        ).toEqual(new Set(['throw']));
        expect(
            new Set(
                [1, 2, 3, 4].map((count) => opening(count, ['throw', 'carry'])),
            ),
        ).toEqual(new Set(['throw', 'carry']));
        expect(opening(0, [])).toBeUndefined();
        expect(opening(1, [])).toBeUndefined();
    });

    it('is a grump’s when the page was wrecked again at once', () => {
        for (let count = 0; count < 6; count++) {
            const wrecked = programme(1, count, {
                ...bomb,
                wreckedAgain: true,
            });

            expect(wrecked).toEqual({
                ...programme(1, count, bomb),
                style: 'grump',
            });
        }
    });
});

describe('a job worth an opener and a style', () => {
    it('has some size', () => {
        expect(isShow('one')).toBe(false);
        expect(isShow('few')).toBe(false);
        expect(isShow('some')).toBe(true);
        expect(isShow('full')).toBe(true);
    });
});

describe('the programme of the rebuild that starts', () => {
    const context: Context = {
        actor: 'monkey',
        now: 0,
        seed: 42,
        // Itself included.
        starts: { 'monkey/rebuild': 8 },
        monkeyX: 0,
        grounded: true,
        zeroGravity: false,
        // Every opener fits: light pieces on the floor around him, to throw home from there.
        loosePieces: Array.from({ length: 27 }, (_, x) => ({
            ...piece(x, x, { light: true, onFloor: true }),
            homeX: 900,
        })),
    };
    const ordered = (payload: RebuildWish | undefined): Context => ({
        ...context,
        wreckedAgain: true,
        trigger: { name: 'rebuild.requested', payload },
    });

    it('is the page’s own', () => {
        expect(programmeFor(context)).toEqual(programme(42, 7, bomb));
        expect(programmeFor(ordered(undefined))).toEqual(
            programme(42, 7, { ...bomb, wreckedAgain: true }),
        );
    });

    it('opens with a number he can play from where he stands', () => {
        const { loosePieces = [] } = context;
        const opening = (over: Partial<Context>): unknown =>
            programmeFor({ ...context, starts: {}, ...over }).opener;

        expect(opening({})).toBe('stomp');
        // Off his feet he cannot stomp.
        expect(opening({ grounded: false })).toBe(openers[1]);
        expect(
            opening({
                loosePieces: loosePieces.map((each) => ({
                    ...each,
                    light: false,
                })),
            }),
        ).toBeUndefined();
        expect(
            opening({ loosePieces: undefined, carrying: [1, 2, 3, 4, 5, 6] }),
        ).toBeUndefined();
    });

    it('counts the pieces in the air and in his hands', () => {
        const size = (over: Partial<Context>): string =>
            programmeFor({ ...context, loosePieces: pieces(1), ...over }).size;

        expect(size({})).toBe('one');
        expect(size({ carrying: [0] })).toBe('few');
        expect(size({ flyingPieces: [1] })).toBe('few');
        expect(size({ carrying: [0, 5], flyingPieces: [1, 2, 3] })).toBe(
            'some',
        );
    });

    it('is the first one of a page it knows nothing of', () => {
        expect(programmeFor({ actor: 'monkey', now: 0 })).toEqual(
            programme(0, 0, { ...bomb, pieces: 0 }),
        );
        expect(
            programmeFor({ actor: 'monkey', now: 0, flyingPieces: [1] }).size,
        ).toBe('one');
        expect(
            programmeFor({
                actor: 'monkey',
                now: 0,
                trigger: { name: 'visitor.idle', payload: undefined },
            }).key,
        ).toBe('0/0');
    });

    it('replays the one of a seed and a number, whatever was wrecked since', () => {
        expect(programmeFor(ordered({ seed: 5, count: 3 }))).toEqual(
            programme(5, 3, bomb),
        );
        expect(programmeFor(ordered({ seed: 5 }))).toEqual(
            programme(5, 7, bomb),
        );
        expect(programmeFor(ordered({ count: 3 }))).toEqual(
            programme(42, 3, bomb),
        );
    });

    it('goes wrong the way it is told', () => {
        expect(
            programmeFor(ordered({ count: 0, surprise: 'topple' })),
        ).toMatchObject({ surprise: 'topple' });
        expect(programmeFor(ordered({ count: 0 })).surprise).toBeUndefined();
    });

    it('takes a style and an opener by name', () => {
        expect(
            programmeFor(ordered({ style: 'foreman', opener: 'carry' })),
        ).toMatchObject({ key: '42/7', style: 'foreman', opener: 'carry' });
        // Named, the opener plays however small the job.
        expect(
            programmeFor({
                ...ordered({ opener: 'carry' }),
                loosePieces: pieces(1),
            }),
        ).toMatchObject({ size: 'one', opener: 'carry', style: 'grump' });
    });
});
