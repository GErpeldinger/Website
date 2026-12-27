import { describe, expect, it, vi } from 'vitest';
import {
    programme,
    type Programme,
} from '../../../../../../assets/game/activities/monkey/rebuild/programme';
import { show } from '../../../../../../assets/game/activities/monkey/rebuild/show';
import type { Pause } from '../../../../../../assets/game/activities/monkey/rebuild/tidy';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { piece, pieces, type LiveContext } from '../stage';

const programmeOf = (
    count: number,
    over: Partial<Programme> = {},
): Programme => ({
    ...programme(1, 0, {
        pieces: count,
        openers: ['stomp'],
        wreckedAgain: false,
    }),
    ...over,
});

// Plays a show of heavy pieces, each home once it is placed; `quiet` is how often his Voice holds a
// line back. Gives back what he was asked, the lines he said and what he announced.
const play = (
    plan: Programme,
    context: LiveContext,
    {
        quiet = 0,
        pause = (): Pause | undefined => undefined,
    }: { quiet?: number; pause?: (placed: number) => Pause | undefined } = {},
): { asked: unknown[]; said: string[]; emitted: unknown[] } => {
    const emitted: unknown[] = [];
    const said: string[] = [];
    let held = quiet;
    let now = 0;
    const steps = show(
        {
            say: (key) => {
                if (held > 0) {
                    held--;
                    return false;
                }
                said.push(key);
                return true;
            },
            emit: (name) => {
                emitted.push(name);
            },
            context: (): Context => ({ actor: 'monkey', now, ...context }),
        },
        plan,
        pause,
    );
    const asked: unknown[] = [];
    for (let step = steps.next('done'); step.done !== true;) {
        asked.push(step.value);
        if (step.value.type === 'pose' || step.value.type === 'wait') {
            now += step.value.ms ?? 0;
        }
        if (step.value.type === 'place') {
            context.loosePieces = context.loosePieces?.slice(1);
        }
        step = steps.next('done');
    }
    return { asked, said, emitted };
};
const many = (): LiveContext => ({
    reducedMotion: false,
    monkeyX: 0,
    loosePieces: pieces(1, 2, 3, 4, 5, 6),
});

describe('the show', () => {
    it('puts the style on his face until the page is whole, and has him run', () => {
        const { asked, emitted } = play(
            programmeOf(6, { style: 'grump' }),
            many(),
        );

        expect(asked[0]).toEqual({ type: 'mood', mood: 'cross' });
        expect(asked[1]).toEqual({ type: 'carry', piece: 0, pace: 'run' });
        expect(asked.at(-1)).toEqual({ type: 'mood', mood: 'calm' });
        expect(asked.at(-2)).toMatchObject({ type: 'place', piece: 5 });
        expect(emitted).toEqual(['rebuild.finished']);
        expect(
            asked.filter((step) => (step as { type: string }).type === 'mood'),
        ).toHaveLength(2);
    });

    it('has the foreman look about him first, behind him then ahead', () => {
        const plan = programmeOf(6, { style: 'foreman' });
        const start = (context: LiveContext): unknown[] =>
            play(plan, { ...many(), ...context }).asked.slice(0, 6);
        const survey = (behind: string, ahead: string): unknown[] => [
            { type: 'mood', mood: 'calm' },
            { type: 'face', direction: behind },
            { type: 'wait', ms: 200 },
            { type: 'face', direction: ahead },
            { type: 'wait', ms: 200 },
            { type: 'carry', piece: 0, pace: 'run' },
        ];

        expect(start({ facing: 'left' })).toEqual(survey('right', 'left'));
        expect(start({ facing: 'right' })).toEqual(survey('left', 'right'));
        expect(start({})).toEqual(survey('left', 'right'));
    });

    it('has a word about the style once, after the first piece', () => {
        const { said } = play(programmeOf(6, { style: 'foreman' }), many());

        expect(said).toEqual(['styleForeman']);
    });

    it('keeps that word for a later piece while another line is up', () => {
        const pause = vi.fn((placed: number) =>
            placed === 3 ? { line: 'build' } : undefined,
        );
        const { said } = play(programmeOf(6), many(), { quiet: 2, pause });

        expect(said).toEqual(['styleShowman', 'build']);
        expect(pause.mock.calls.map(([placed]) => placed)).toEqual([
            1, 2, 3, 4, 5, 6,
        ]);
    });

    it('has none of it under reduced motion, however large the job', () => {
        const { asked, said } = play(programmeOf(6, { style: 'foreman' }), {
            ...many(),
            reducedMotion: true,
        });

        expect(asked[0]).toEqual({ type: 'carry', piece: 0, pace: 'run' });
        expect(asked).not.toContainEqual({ type: 'mood', mood: 'calm' });
        expect(said).toEqual([]);
    });

    it('has no style for a few pieces', () => {
        const { asked, said } = play(programmeOf(2), {
            ...many(),
            loosePieces: pieces(1, 2),
        });

        expect(asked[0]).toMatchObject({ type: 'carry' });
        expect(asked.at(-1)).toMatchObject({ type: 'place' });
        expect(said).toEqual(['done']);
    });
});

describe('a single piece', () => {
    const alone = (context: LiveContext): unknown[] =>
        play(programmeOf(1), context).asked;

    it('gets a look before he goes for it', () => {
        const look = (x: number): unknown[] =>
            alone({
                reducedMotion: false,
                monkeyX: 400,
                loosePieces: [piece(5, x)],
            }).slice(0, 3);

        expect(look(500)).toEqual([
            { type: 'face', direction: 'right' },
            { type: 'wait', ms: 400 },
            { type: 'carry', piece: 5, pace: 'run' },
        ]);
        expect(look(399)[0]).toEqual({ type: 'face', direction: 'left' });
        expect(look(400)[0]).toEqual({ type: 'face', direction: 'right' });
    });

    it('is looked at from the origin when he does not know where he stands', () => {
        expect(
            alone({ reducedMotion: false, loosePieces: [piece(5, -1)] })[0],
        ).toEqual({ type: 'face', direction: 'left' });
    });

    it('is only carried home under reduced motion', () => {
        expect(
            alone({ reducedMotion: true, loosePieces: [piece(5, 500)] }),
        ).toEqual([
            { type: 'carry', piece: 5, pace: 'run' },
            { type: 'place', piece: 5, pace: 'run' },
        ]);
    });

    it('gets none when it is in the air, or in his hands', () => {
        expect(alone({ reducedMotion: false, loosePieces: [] })).toEqual([]);
        expect(alone({ reducedMotion: false })).toEqual([]);
    });
});
