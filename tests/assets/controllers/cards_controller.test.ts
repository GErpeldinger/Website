import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CardsController from '../../../assets/controllers/cards_controller';
import type { Game } from '../../../assets/game/game';
import { layRow, shown, wide } from '../cards/row';
import { pointer, select } from '../game/dom';

let application: Application;
let cards: HTMLElement[];

// `asked` are the media queries that match.
const start = async (...asked: string[]): Promise<void> => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockImplementation(
        (media) => ({ matches: asked.includes(media) }) as MediaQueryList,
    );
    cards = layRow(
        'data-controller="cards" data-action="pointerover->cards#point pointermove->cards#point pointerdown->cards#point pointerleave->cards#leave focusin->cards#focus focusout->cards#blur resize@window->cards#measure pageshow@window->cards#back game:started@window->cards#lend"',
    );
    application = Application.start();
    application.register('cards', CardsController);
    await vi.advanceTimersByTimeAsync(0);
};
const STILL = '(prefers-reduced-motion: reduce)';
const face = (card: number): HTMLElement =>
    select('.card-face', cards[card] ?? document);
const nav = (): HTMLElement => select('nav');
const run = async (ms = 20): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
};
// Focused by the keyboard, or by a press.
const focus = (card: number, visible: boolean): void => {
    const element = cards[card];
    if (element) {
        vi.spyOn(element, 'matches').mockImplementation(
            (selector) => visible && selector === ':focus-visible',
        );
        element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }
};

beforeEach(async () => {
    await start(STILL);
});

afterEach(() => {
    application.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('the row of links', () => {
    it('says that it is ready, until it is gone', async () => {
        expect(nav().dataset.ready).toBe('true');

        const row = nav();
        row.removeAttribute('data-controller');
        await run(0);
        expect(row.dataset.ready).toBeUndefined();
    });

    it('opens the card the mouse is on, and closes it soon after it left', async () => {
        pointer(face(0), 'pointerover', { x: 330 });
        await run();
        expect(shown()).toEqual([0]);
        pointer(face(2), 'pointermove', { x: 440 });
        await run();
        expect(shown()).toEqual([2]);

        pointer(nav(), 'pointerleave');
        await run(159);
        expect(shown()).toEqual([2]);
        await run();
        expect(shown()).toEqual([]);
    });

    it('holds the card where the pointer is on the screen', async () => {
        application.stop();
        await start();
        pointer(face(0), 'pointerover', { x: 400 - 130 });
        await run(16);

        // At once to the pointer, and to the end of its margins.
        expect(wide(0)).toBeGreaterThan(131 - 22);
    });

    it('does nothing for the space between the cards', async () => {
        pointer(nav(), 'pointerover', { x: 330 });
        await run();
        expect(shown()).toEqual([]);

        pointer(face(0), 'pointerover', { x: 330 });
        pointer(nav(), 'pointermove', { x: 380 });
        await run();
        expect(shown()).toEqual([0]);
    });

    it('opens the card a finger presses, not the one it passes over, and leaves the time to read', async () => {
        const touch = { pointerType: 'touch', x: 330 };
        pointer(face(0), 'pointerover', touch);
        pointer(face(0), 'pointermove', touch);
        await run();
        expect(shown()).toEqual([]);

        pointer(face(0), 'pointerdown', touch);
        pointer(nav(), 'pointerleave', touch);
        await run(899);
        expect(shown()).toEqual([0]);
        await run();
        expect(shown()).toEqual([]);
    });

    it('opens the card the keyboard is on, and closes it when it leaves', async () => {
        focus(1, true);
        await run();
        expect(shown()).toEqual([1]);

        cards[1]?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        await run(59);
        expect(shown()).toEqual([1]);
        await run();
        expect(shown()).toEqual([]);
    });

    it('keeps the card that has the focus open when a mouse crosses the row', async () => {
        focus(0, true);
        pointer(face(2), 'pointerover', { x: 440 });
        await run();
        expect(shown()).toEqual([2]);
        pointer(nav(), 'pointerleave');
        await run(200);

        expect(shown()).toEqual([0]);
    });

    it('measures the page again when it changes size', async () => {
        pointer(face(2), 'pointerover', { x: 440 });
        await run();
        const before = wide(2);
        vi.spyOn(
            document.documentElement,
            'clientWidth',
            'get',
        ).mockReturnValue(500);
        window.dispatchEvent(new Event('resize'));
        await run();

        expect(wide(2)).toBeLessThan(before);
    });

    it('leaves the card that gets the focus open over a mouse that lies still', async () => {
        pointer(face(2), 'pointerover', { x: 440, y: 220 });
        await run();
        focus(0, true);
        // The browser says again where the mouse is, as the cards move under it.
        pointer(face(1), 'pointerover', { x: 440, y: 220 });
        await run();
        expect(shown()).toEqual([0]);

        pointer(face(1), 'pointermove', { x: 440, y: 221 });
        await run();
        expect(shown()).toEqual([1]);
        focus(0, true);
        pointer(face(1), 'pointermove', { x: 441, y: 221 });
        await run();
        expect(shown()).toEqual([1]);
    });

    it('forgets the mouse when the page comes back from the history, not the focus', async () => {
        const back = async (persisted: boolean): Promise<void> => {
            window.dispatchEvent(
                Object.assign(new Event('pageshow'), { persisted }),
            );
            // The browser says where the mouse was when the page was left.
            pointer(face(2), 'pointerover', { x: 440, y: 220 });
            await run();
        };
        focus(0, true);
        pointer(face(2), 'pointerover', { x: 440, y: 220 });
        await run();
        await back(false);
        expect(shown()).toEqual([2]);

        await back(true);
        expect(shown()).toEqual([0]);
        cards[0]?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        await run(80);
        expect(shown()).toEqual([]);

        pointer(face(2), 'pointermove', { x: 441, y: 220 });
        await run();
        expect(shown()).toEqual([2]);
        pointer(face(2), 'pointermove', { x: 440, y: 220 });
        pointer(face(1), 'pointermove', { x: 440, y: 220 });
        await run();
        expect(shown()).toEqual([1]);
    });

    it('is not opened by the focus a press gives', async () => {
        focus(1, false);
        await run();

        expect(shown()).toEqual([]);
    });

    it('closes when the game takes a card', async () => {
        pointer(face(0), 'pointerover', { x: 330 });
        await run();
        cards[1]?.setAttribute('data-state', 'held');
        await run(0);

        expect(shown()).toEqual([]);
    });

    it('shows no name by itself where a mouse can', async () => {
        await run(1600);

        expect(shown()).toEqual([]);
    });
});

describe('a game that starts', () => {
    it('is lent the row, for the monkey to play', () => {
        const lend = vi.fn<Game['lend']>();
        window.dispatchEvent(
            new CustomEvent('game:started', { detail: { game: { lend } } }),
        );

        expect(lend.mock.calls[0]?.[0].seat).toEqual({ x: 400, y: 200 });
    });
});

describe('a row that is gone', () => {
    it('no longer looks at its cards, nor opens them', async () => {
        pointer(face(0), 'pointerover', { x: 330 });
        nav().removeAttribute('data-controller');
        await run(0);
        await run();
        expect(shown()).toEqual([]);

        cards[0]?.style.setProperty('--seen', '1.000');
        cards[1]?.setAttribute('data-state', 'held');
        await run(0);
        expect(shown()).toEqual([0]);
    });
});

describe('where nothing can point without a press', () => {
    it('shows the names once', async () => {
        application.stop();
        await start(STILL, '(hover: none)');
        await run(1540);

        expect(shown()).toEqual([0]);
    });
});

describe('for who did not ask for less motion', () => {
    it('opens the cards little by little', async () => {
        application.stop();
        await start();
        pointer(face(0), 'pointerover', { x: 330 });
        await run(48);

        expect(shown()).toEqual([]);
        expect(wide(0)).toBeGreaterThan(51);
    });
});
