import { describe, expect, it, vi } from 'vitest';
import { byId, click, lift, move, press, rect, take } from './dom';
import { dropBlock, moved, play } from './game_fixture';

describe('grabbing and throwing', () => {
    it('takes a piece with the mouse, carries it, throws it, and lets it settle', () => {
        const { heard, browser, run } = play();
        const block = byId('block');

        press(block, { x: 500, y: 300, time: 0 });
        expect(heard('item.grabbed')).toEqual([]);
        move({ x: 520, y: 300, time: 8 });
        move({ x: 600, y: 280, time: 16 });

        expect(heard('item.freed')).toEqual([
            { id: 0, kind: 'block', by: 'grab' },
        ]);
        expect(heard('item.grabbed')).toEqual([
            { id: 0, kind: 'block', at: { x: 500, y: 300 }, ofName: false },
        ]);
        expect(block.dataset.state).toBe('held');

        run(20);
        // The spring has pulled it towards the pointer, 100 px to the right of where it started.
        expect(moved(block).x).toBeGreaterThan(30);

        lift({ x: 600, y: 280, time: 16 });
        expect(block.dataset.state).toBe('loose');
        expect(heard('item.thrown')).toHaveLength(1);

        run();
        expect(browser.pending).toBe(false);
        // It came to rest on the floor, the bottom of the page: below where it started.
        expect(moved(block).y).toBeGreaterThan(300);
    });

    it('takes a card by its open end, past what the game knows of it', () => {
        const { heard, run } = play({
            more: '<a id="card" data-physics="link"><i id="face"></i></a>',
        });
        // Measured at the start of the game as an empty box: a card of nothing, at the corner of the page.
        byId('face').getBoundingClientRect = (): DOMRect => rect(0, 0, 150, 40);

        press(byId('face'), { x: 140, y: 0, time: 0 });
        move({ x: 160, y: 0, time: 8 });
        expect(heard('item.grabbed')).toHaveLength(1);

        run(60);
        // Its place is in the hand, not where the end was.
        expect(moved(byId('card')).x).toBeGreaterThan(130);
    });

    it('takes a link that is held still, and not a block', () => {
        const { heard, browser, run } = play();
        press(byId('block'), { x: 500, y: 300 });
        run(60);
        lift({ x: 500, y: 300, time: 1000 });
        expect(heard('item.grabbed')).toEqual([]);

        press(byId('link'), { x: 500, y: 600, time: 2000 });
        // Nothing moves: the loop sleeps until it is time to take it.
        run(60);
        expect(browser.pending).toBe(false);
        browser.fireTimeout();
        expect(heard('item.grabbed')).toHaveLength(1);
        expect(byId('link').dataset.state).toBe('held');
    });

    it('puts a piece down when it is let go gently', () => {
        const { heard } = play();

        dropBlock();

        expect(heard('item.dropped')).toHaveLength(1);
        expect(byId('block').dataset.state).toBe('loose');
    });

    it('does not take a piece that opted out, or a plain element', () => {
        const { heard, browser } = play();

        const locked = press(byId('locked'), { x: 200, y: 300 });
        move({ x: 400, y: 300 });
        const plain = press(byId('plain'), { x: 10, y: 10 });
        move({ x: 100, y: 100 });

        expect(heard('item.grabbed')).toEqual([]);
        // A press wakes the loop once, for the silence timer: nothing more.
        expect(browser.requested).toBe(1);
        // The browser keeps its own text selection and link drag there.
        expect(locked.defaultPrevented).toBe(false);
        expect(plain.defaultPrevented).toBe(false);
        expect(press(byId('block'), { x: 500, y: 300 }).defaultPrevented).toBe(
            true,
        );
    });

    it('takes a link by its element, and a plain click still follows it', () => {
        const { heard } = play();
        const link = byId('link');
        const clicked = vi.fn((event: Event) => {
            event.preventDefault();
        });
        link.addEventListener('click', clicked);

        press(link, { x: 500, y: 600 });
        lift({ x: 500, y: 600 });
        click(link);
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(heard('item.grabbed')).toEqual([]);

        press(link, { x: 500, y: 600 });
        move({ x: 560, y: 600 });
        lift({ x: 560, y: 600 });
        click(link);
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(heard('item.grabbed')).toHaveLength(1);
    });

    it('takes a piece at the first move of a finger, as with a mouse', () => {
        const { browser, heard } = play();
        press(byId('block'), { x: 500, y: 300, pointerType: 'touch' });
        expect(heard('item.grabbed')).toEqual([]);

        move({ x: 540, y: 300, pointerType: 'touch' });

        expect(browser.pending).toBe(true);
        expect(heard('item.grabbed')).toHaveLength(1);
    });

    it('stops the loop once the page is still again, and starts it on the next input', () => {
        const { browser, run } = play();
        dropBlock();
        run();
        expect(browser.pending).toBe(false);
        const requested = browser.requested;

        take(byId('block'), { x: 560, y: 600 }, { x: 600, y: 600 });

        expect(browser.requested).toBeGreaterThan(requested);
        expect(browser.pending).toBe(true);
    });

    it('keeps the loop going while a piece is held, even a still one', () => {
        const { browser, run } = play();
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        run(300);

        expect(browser.pending).toBe(true);
    });
});

describe('restore', () => {
    it('frees the hand when the held piece goes home', () => {
        const { game, heard } = play();
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        game.restore(0);
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        expect(heard('item.dropped')).toHaveLength(1);
        expect(heard('item.grabbed')).toHaveLength(2);
    });

    it('keeps the hand on another piece when one goes home', () => {
        const { game, heard } = play();
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        game.restore(2);
        expect(heard('item.dropped')).toEqual([]);
        lift({ x: 560, y: 300, time: 400 });

        expect(heard('item.dropped')).toHaveLength(1);
        expect(heard('item.thrown')).toEqual([]);
    });

    it('sends a piece back to its place, pinned', () => {
        const { game, heard, run } = play();
        dropBlock();
        run();
        expect(byId('block').style.transform).not.toBe('');

        game.restore(0);

        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('block').style.transform).toBe('');
        expect(heard('item.restored')).toEqual([{ id: 0, kind: 'block' }]);
    });
});

describe('landing', () => {
    const squashes = (): number => byId('block').getAnimations().length;

    it.each([
        ['on the full tier', { tier: 'full' }, 1],
        // Two transforms cost a weak device nothing.
        ['on the lite tier', { tier: 'lite' }, 1],
        ['not under reduced motion', { reducedMotion: true }, 0],
    ] as const)(
        'squashes a piece that gets home: %s',
        (_when, options, count) => {
            const { game, run } = play(options);
            dropBlock();
            run();

            game.restore(0);

            expect(squashes()).toBe(count);
        },
    );

    it('ends the squash when the piece is grabbed', () => {
        const { game, run } = play();
        dropBlock();
        run();
        game.restore(0);

        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        expect(byId('block').dataset.state).toBe('held');
        expect(squashes()).toBe(0);
    });

    it('ends the squash when the piece is freed where it stands', () => {
        const { game, run } = play();
        dropBlock();
        run();
        game.restore(0);

        game.setZeroGravity(true);

        expect(byId('block').dataset.state).toBe('loose');
        expect(squashes()).toBe(0);
    });

    it('does not play when the page is measured again, and ends what plays', () => {
        const { game, run, resize } = play();
        dropBlock();
        run();
        game.restore(0);
        expect(squashes()).toBe(1);

        resize({ width: 700 });
        run();

        expect(squashes()).toBe(0);
    });

    it('leaves no animation behind once the game stops', () => {
        const { game, run } = play();
        dropBlock();
        run();
        game.restore(0);

        game.stop();

        expect(squashes()).toBe(0);
    });

    it('gives when something bumps it, and stays pinned where it is', () => {
        const { game } = play();

        game.events.emit('item.bumped', {
            id: 0,
            kind: 'block',
            velocity: { x: 0, y: 10 },
        });

        const [give, ...others] = byId('block').getAnimations();
        expect(others).toEqual([]);
        expect(
            (give?.effect as KeyframeEffect).getKeyframes()[1],
        ).toMatchObject({ translate: '0.00px 3.50px' });
        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('block').style.transform).toBe('');
    });
});
