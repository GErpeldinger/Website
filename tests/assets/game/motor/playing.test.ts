import { describe, expect, it, vi } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/world';
import type { Accordion, Reach } from '../../../../assets/game/ports/accordion';
import { put, setup, spec, type Harness, TWICE, twice } from './motor_fixture';

const PLAY = { type: 'play', ms: 1000 } as const;

interface Played extends Harness {
    play: ReturnType<typeof vi.fn<Accordion['play']>>;
    rest: ReturnType<typeof vi.fn<Accordion['rest']>>;
    // What the row answers from now on.
    answer: (reach: Reach | undefined) => void;
}

// He stands on a card 300 px up in the page, under a row he is lent unless told otherwise.
const seated = ({ lent = true } = {}): Played => {
    let reach: Reach | undefined = { from: 250, to: 346, watched: false };
    const play = vi.fn<Accordion['play']>(() => reach);
    const rest = vi.fn<Accordion['rest']>();
    const harness = setup({
        specs: [spec(1, 300, 400, { width: 120, height: 44 })],
        accordion: () =>
            lent ? { seat: { x: 300, y: 378 }, play, rest } : undefined,
    });
    put(harness.monkey, { x: 300, y: 378 - 36 });
    harness.until(() => harness.monkey.grounded && harness.world.resting, 300);
    return Object.assign(harness, {
        play,
        rest,
        answer: (to: Reach | undefined): void => {
            reach = to;
        },
    });
};

describe('playing the row of cards', () => {
    it('moves the row with the frames, his hands on both ends of it', () => {
        const harness = seated();
        const { ask, frame, last, play, motor } = harness;
        const { outcomes } = ask(PLAY);
        frame(1, 20);

        expect(play).toHaveBeenLastCalledWith(20);
        const { x } = harness.monkey.position;
        expect(last()).toMatchObject({
            pose: 'play',
            facing: 'right',
            row: { from: 250 - x, to: 346 - x },
        });
        expect(motor.busy).toBe(true);
        expect(outcomes).toEqual([]);
    });

    it('faces us, whatever way he came by', () => {
        const { ask, last } = seated();
        ask({ type: 'face', direction: 'left' });
        ask(PLAY);
        expect(last().facing).toBe('right');
    });

    it('ends after its time, and he lets go of the row', () => {
        const { ask, frame, last, rest } = seated();
        const { outcomes } = ask({ type: 'play', ms: 120 });
        frame(1, 40);
        frame(1, 40);
        expect(outcomes).toEqual([]);
        expect(rest).not.toHaveBeenCalled();
        frame(1, 40);

        expect(outcomes).toEqual(['done']);
        expect(rest).toHaveBeenCalledOnce();
        expect(last().pose).toBe('stand');
        expect(last().row).toBeUndefined();
    });

    it('holds still for as long as the visitor is at a card, then goes on', () => {
        const { ask, frame, last, answer } = seated();
        const { outcomes } = ask({ type: 'play', ms: 100 });
        answer({ from: 200, to: 360, watched: true });
        frame(50, 40);
        expect(outcomes).toEqual([]);
        expect(last().pose).toBe('play');

        answer({ from: 250, to: 346, watched: false });
        frame(3, 40);
        expect(outcomes).toEqual(['done']);
    });

    it('gives up once the visitor has been at a card for 20 s', () => {
        const { ask, frame, last, answer, rest } = seated();
        const { outcomes } = ask(PLAY);
        answer({ from: 200, to: 360, watched: true });
        frame(499, 40);
        expect(outcomes).toEqual([]);
        frame(1, 40);

        expect(outcomes).toEqual(['failed']);
        expect(rest).toHaveBeenCalledOnce();
        expect(last().pose).toBe('stand');
    });

    it('is not over his line: his hands stay on it as he talks', () => {
        const { ask, frame, last } = seated();
        ask(PLAY);
        ask({ type: 'pose', pose: 'talk', ms: 500 }, 'overlay');
        frame();

        expect(last().pose).toBe('play');
    });

    it('stops at once when something stronger asks for his body', () => {
        const { ask, frame, last, rest } = seated();
        const { task } = ask(PLAY);
        frame();
        task.cancel();

        expect(rest).toHaveBeenCalledOnce();
        expect(last().pose).toBe('stand');
        expect(last().row).toBeUndefined();
    });

    it.each<[string, (harness: Played) => void]>([
        [
            'a card has left its place',
            ({ answer }): void => {
                answer(undefined);
            },
        ],
        [
            'the visitor takes him',
            ({ world, monkey }): void => {
                world.grab(MONKEY, monkey.position);
            },
        ],
        [
            'a bomb burns',
            ({ world }): void => {
                world.placeBomb({ x: 800, y: 100 });
            },
        ],
        [
            'nothing weighs any more',
            ({ world }): void => {
                world.setZeroGravity(true);
            },
        ],
        [
            'he loses his cigarette',
            ({ world }): void => {
                world.loseCigarette(1, 'hit');
            },
        ],
        [
            'the page is measured again',
            ({ rebuild }): void => {
                rebuild();
            },
        ],
        [
            'he is off it',
            ({ monkey }): void => {
                put(monkey, { x: 700, y: 200 });
            },
        ],
    ])('fails when %s', (_, happens) => {
        const harness = seated();
        const { outcomes } = harness.ask(PLAY);
        harness.frame();
        expect(outcomes).toEqual([]);
        happens(harness);
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.rest).toHaveBeenCalledOnce();
        expect(harness.last().pose).not.toBe('play');
    });

    it('fails as soon as he is taken, before he has moved', () => {
        const { ask, frame, world, monkey, motor } = seated();
        const { outcomes } = ask(PLAY);
        frame();
        world.grab(MONKEY, monkey.position);
        motor.step(0);

        expect(monkey.grounded).toBe(true);
        expect(outcomes).toEqual(['failed']);
    });

    it('fails without a row, and from the floor', () => {
        const none = seated({ lent: false });
        expect(none.ask(PLAY).outcomes).toEqual(['failed']);

        const low = setup({
            accordion: () => ({
                seat: undefined,
                play: (): Reach => ({ from: 0, to: 9, watched: false }),
                rest: (): void => undefined,
            }),
        });
        low.frame(30);
        expect(low.ask(PLAY).outcomes).toEqual(['failed']);
    });
});

it('has his hands on both ends of the row, in his own px', () => {
    const reach: Reach = { from: 500, to: 692, watched: false };
    const { ask, frame, last, monkey, until, world } = setup({
        specs: twice([spec(1, 300, 400, { width: 120, height: 44 })]),
        bounds: TWICE,
        accordion: () => ({
            seat: { x: 600, y: 756 },
            play: (): Reach => reach,
            rest: (): undefined => undefined,
        }),
    });
    put(monkey, { x: 600, y: 756 - 71 });
    until(() => monkey.grounded && world.resting, 300);
    ask(PLAY);
    frame();
    const { x } = monkey.position;
    expect(last().row).toEqual({ from: (500 - x) / 2, to: (692 - x) / 2 });
});
