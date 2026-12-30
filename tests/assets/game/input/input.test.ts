import { describe, expect, it, onTestFinished, vi, type Mock } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import type { Point } from '../../../../assets/game/events/game_events';
import { Input, type InputHooks } from '../../../../assets/game/input/input';
import { byId, click, lift, move, pointer, press, select, take } from '../dom';

interface Harness {
    piece: HTMLElement;
    other: HTMLElement;
    // Lets the game's time go by.
    wait: (ms: number) => void;
    // Hears the clicks that reach the piece.
    clicked: Mock;
    hooks: { [Name in keyof InputHooks]: Mock<InputHooks[Name]> };
    view: { scroll: Point };
    input: Input;
    abort: AbortController;
}

// The visitor may take the piece, number 7, and nothing else.
const setup = ({ link = false } = {}): Harness => {
    const clock = new Clock({ maxStep: 10_000 });
    document.body.innerHTML =
        '<main><a id="piece" href="#x">piece</a><p id="other">other</p></main>';
    const piece = byId('piece');
    const clicked = vi.fn();
    piece.addEventListener('click', clicked);
    const abort = new AbortController();
    onTestFinished(() => {
        abort.abort();
        document.body.innerHTML = '';
    });
    const hooks: Harness['hooks'] = {
        pick: vi.fn((target) => (target === piece ? 7 : undefined)),
        grab: vi.fn(() => true),
        drag: vi.fn(),
        release: vi.fn(),
        aim: vi.fn(),
        wake: vi.fn(),
        isLink: vi.fn(() => link),
        after: vi.fn((ms, then): void => {
            clock.after(ms, then);
        }),
    };
    const view = { scroll: { x: 0, y: 0 } };
    const input = new Input({
        root: select('main'),
        hooks,
        signal: abort.signal,
        scroll: (): Point => view.scroll,
    });

    return {
        wait: (ms): void => {
            clock.tick(ms);
        },
        piece,
        other: byId('other'),
        clicked,
        hooks,
        view,
        input,
        abort,
    };
};

// A finger moves by `distance` px to the right from the piece at (100, 100).
const drag = ({ piece }: Harness, distance: number): void => {
    press(piece, { pointerType: 'touch', x: 100, y: 100 });
    move({ pointerType: 'touch', x: 100 + distance, y: 100, time: 10 });
};

// Sends a plain event, and says whether the browser was kept from its own answer to it.
const prevented = (target: EventTarget, type: string): boolean =>
    !target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

describe('a mouse press', () => {
    it('does not take the piece at once, but keeps the browser from selecting text', () => {
        const { piece, hooks } = setup();

        const down = press(piece, { x: 20, y: 30 });

        expect(down.defaultPrevented).toBe(true);
        expect(hooks.pick).toHaveBeenCalledWith(
            piece,
            { x: 20, y: 30 },
            'mouse',
        );
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('names the press on the page, the scroll added, so that a hook can take by place', () => {
        const { piece, hooks, view } = setup();
        view.scroll = { x: 10, y: 300 };

        press(piece, { x: 20, y: 30 });

        expect(hooks.pick).toHaveBeenCalledWith(
            piece,
            { x: 30, y: 330 },
            'mouse',
        );
    });

    it('lets a press on something else go through', () => {
        const { other, hooks } = setup();

        const down = press(other);

        expect(down.defaultPrevented).toBe(false);
        expect(hooks.wake).not.toHaveBeenCalled();
    });

    it('ignores a button other than the main one', () => {
        const { piece, hooks } = setup();

        const down = press(piece, { button: 2 });

        expect(down.defaultPrevented).toBe(false);
        expect(hooks.pick).not.toHaveBeenCalled();
    });

    it('grabs where it was pressed once the pointer moved more than 4 px', () => {
        const { piece, hooks } = setup();
        take(piece, { x: 100, y: 100 }, { x: 104, y: 100 });
        expect(hooks.grab).not.toHaveBeenCalled();

        move({ x: 104, y: 101 });
        expect(hooks.grab).toHaveBeenCalledExactlyOnceWith(7, {
            x: 100,
            y: 100,
        });
        expect(hooks.drag).toHaveBeenCalledExactlyOnceWith({ x: 104, y: 101 });
        expect(hooks.wake).toHaveBeenCalled();
    });

    it('holds something only once the grab took hold, and not after the game cancelled it', () => {
        const { piece, input } = setup();
        expect(input.held).toBe(false);

        press(piece, { x: 100, y: 100 });
        expect(input.held).toBe(false);
        move({ x: 110, y: 100 });
        expect(input.held).toBe(true);

        input.cancel();
        expect(input.held).toBe(false);
    });

    it('measures the distance in both directions', () => {
        const left = setup();
        take(left.piece, { x: 100, y: 100 }, { x: 96, y: 100 });
        expect(left.hooks.grab).not.toHaveBeenCalled();
        move({ x: 95, y: 100 });
        expect(left.hooks.grab).toHaveBeenCalled();

        const up = setup();
        take(up.piece, { x: 100, y: 100 }, { x: 100, y: 105 });
        expect(up.hooks.grab).toHaveBeenCalled();
    });

    it('drags the held piece to every new position', () => {
        const { piece, hooks } = setup();
        take(piece, { x: 100, y: 100 }, { x: 120, y: 100 });

        move({ x: 150, y: 90 });

        expect(hooks.drag).toHaveBeenLastCalledWith({ x: 150, y: 90 });
        expect(hooks.drag).toHaveBeenCalledTimes(2);
    });

    it('adds the scroll to the pointer, so the point is on the page', () => {
        const { piece, hooks, view } = setup();
        view.scroll = { x: 10, y: 300 };
        take(piece, { x: 100, y: 50 }, { x: 120, y: 50 });

        expect(hooks.grab).toHaveBeenCalledWith(7, { x: 110, y: 350 });
        expect(hooks.drag).toHaveBeenCalledWith({ x: 130, y: 350 });
        expect(hooks.aim).toHaveBeenLastCalledWith(130);
    });

    it('follows the piece to the pointer when the page scrolls under a still hand', () => {
        const { piece, hooks, view } = setup();
        take(piece, { x: 100, y: 50 }, { x: 120, y: 50 });
        hooks.drag.mockClear();

        view.scroll = { x: 0, y: 40 };
        window.dispatchEvent(new Event('scroll'));

        expect(hooks.drag).toHaveBeenCalledExactlyOnceWith({ x: 120, y: 90 });
    });

    it('ignores a scroll when nothing is held', () => {
        const { piece, hooks } = setup();
        window.dispatchEvent(new Event('scroll'));
        press(piece, { x: 100, y: 50 });
        window.dispatchEvent(new Event('scroll'));

        expect(hooks.drag).not.toHaveBeenCalled();
    });

    it('gives the tornado the pointer, pressed or not', () => {
        const { hooks } = setup();

        move({ x: 40, y: 0 });
        move({ x: 90, y: 0 });

        expect(hooks.aim.mock.calls).toEqual([[40], [90]]);
    });

    it('lets go with the velocity of the last 100 ms of the pointer', () => {
        const { piece, hooks, input } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 130, y: 100, time: 10 });
        move({ x: 160, y: 100 - 20, time: 20 });

        lift({ x: 160, y: 80, time: 20 });

        expect(hooks.release).toHaveBeenCalledTimes(1);
        const velocity = hooks.release.mock.calls[0]?.[0];
        // 60 px right and 20 up in 20 ms, per 16.67 ms step.
        expect(velocity?.x).toBeCloseTo(50);
        expect(velocity?.y).toBeCloseTo(-16.667);
        expect(input.held).toBe(false);
    });

    it('throws nothing when the pointer rested before the release', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });

        lift({ x: 160, y: 100, time: 500 });

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
    });

    it('swallows the click that ends a drag, so a dragged link is not followed', () => {
        const { piece, clicked } = setup();
        take(piece, { x: 100, y: 100 }, { x: 160, y: 100 });
        lift({ x: 160, y: 100 });

        const event = click(piece);

        expect(event.defaultPrevented).toBe(true);
        expect(clicked).not.toHaveBeenCalled();

        // Only that one click.
        const next = click(piece);
        expect(next.defaultPrevented).toBe(false);
        expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('lets a click through when no pointer was involved, as a keyboard makes', () => {
        const { piece } = setup();

        expect(click(piece).defaultPrevented).toBe(false);
    });

    it('lets a keyboard click through after a drag, long after its release', () => {
        const { piece } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });
        lift({ x: 160, y: 100, time: 10 });

        expect(click(piece, { time: 500 }).defaultPrevented).toBe(false);
    });

    it('swallows a click 50 ms after the release, not 51', () => {
        const dragged = (): ReturnType<typeof setup> => {
            const s = setup();
            press(s.piece, { x: 100, y: 100, time: 0 });
            move({ x: 160, y: 100, time: 10 });
            lift({ x: 160, y: 100, time: 10 });
            return s;
        };

        expect(click(dragged().piece, { time: 61 }).defaultPrevented).toBe(
            false,
        );
        expect(click(dragged().piece, { time: 60 }).defaultPrevented).toBe(
            true,
        );
    });

    it('does not start a grab on a Ctrl-click, which is a right click on a Mac', () => {
        const { piece, hooks } = setup();
        const down = press(piece, { ctrlKey: true });

        expect(hooks.pick).not.toHaveBeenCalled();
        expect(down.defaultPrevented).toBe(false);
    });

    it('forgets a gesture the game cancelled', () => {
        const { piece, input, hooks } = setup();
        take(piece, { x: 100, y: 100 }, { x: 160, y: 100 });

        input.cancel();
        lift({ x: 160, y: 100 });

        expect(input.held).toBe(false);
        expect(hooks.release).not.toHaveBeenCalled();
    });

    it('can cancel when nothing is going on', () => {
        const { input } = setup();

        expect(() => {
            input.cancel();
        }).not.toThrow();
    });

    it('measures each throw from its own press, not from the one before', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 0, y: 0, time: 0 });
        move({ x: 60, y: 0, time: 10 });
        lift({ x: 60, y: 0, time: 10 });
        hooks.release.mockClear();

        press(piece, { x: 500, y: 500, time: 20 });
        move({ x: 520, y: 500, time: 30 });
        lift({ x: 520, y: 500, time: 30 });

        const velocity = hooks.release.mock.calls[0]?.[0];
        // 20 px in 10 ms, per 16.67 ms step.
        expect(velocity?.x).toBeCloseTo(33.333);
        expect(velocity?.y).toBeCloseTo(0);
    });

    it('lets a plain click through: it grabbed nothing', () => {
        const { piece, hooks, clicked } = setup();
        press(piece, { x: 100, y: 100 });
        lift({ x: 100, y: 100 });

        const event = click(piece);

        expect(event.defaultPrevented).toBe(false);
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(hooks.release).not.toHaveBeenCalled();
    });

    it('ignores a second pointer while one holds a piece', () => {
        const { piece, other, hooks } = setup();
        press(piece, { x: 100, y: 100, pointerId: 1 });

        const second = press(piece, { pointerId: 2, x: 10, y: 10 });
        move({ pointerId: 2, x: 400, y: 400 });
        lift({ pointerId: 2 });
        press(other, { pointerId: 3 });

        expect(second.defaultPrevented).toBe(false);
        expect(hooks.grab).not.toHaveBeenCalled();
        expect(hooks.release).not.toHaveBeenCalled();
        move({ pointerId: 1, x: 200, y: 100 });
        expect(hooks.grab).toHaveBeenCalledWith(7, { x: 100, y: 100 });
    });

    it('ends the press without a grab when the grab is refused', () => {
        const { piece, hooks, input } = setup();
        hooks.grab.mockReturnValue(false);
        take(piece, { x: 100, y: 100 }, { x: 200, y: 100 });
        move({ x: 300, y: 100 });
        lift({ x: 300, y: 100 });

        expect(hooks.grab).toHaveBeenCalledTimes(1);
        expect(hooks.drag).not.toHaveBeenCalled();
        expect(hooks.release).not.toHaveBeenCalled();
        expect(input.held).toBe(false);
    });
});

describe('losing the pointer', () => {
    it('lets go gently when the browser cancels the gesture, and swallows nothing', () => {
        const { piece, hooks, clicked } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });

        pointer(window, 'pointercancel', { x: 160, y: 100, time: 10 });
        click(piece);

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
        expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('lets go when the window loses focus, and swallows nothing', () => {
        const { piece, hooks, input } = setup();
        take(piece, { x: 100, y: 100 }, { x: 160, y: 100 });

        window.dispatchEvent(new Event('blur'));
        const event = click(piece);

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
        expect(input.held).toBe(false);
        expect(event.defaultPrevented).toBe(false);
    });

    it('drops a press that never became a grab', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 100, y: 100 });

        window.dispatchEvent(new Event('blur'));

        expect(hooks.release).not.toHaveBeenCalled();
        move({ x: 200, y: 100 });
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('has nothing to drop when nothing is going on', () => {
        const { hooks } = setup();

        expect(() => {
            window.dispatchEvent(new Event('blur'));
        }).not.toThrow();
        expect(hooks.release).not.toHaveBeenCalled();
    });

    it('ignores a cancel from another pointer', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 100, y: 100, pointerId: 1 });

        pointer(window, 'pointercancel', { pointerId: 2 });

        move({ x: 200, y: 100, pointerId: 1 });
        expect(hooks.grab).toHaveBeenCalledTimes(1);
    });
});

// What the browser hears before it scrolls, with `fingers` on the screen. True if it is kept from it.
const scrollPrevented = (target: Element, fingers = 1): boolean => {
    const event = new Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: { length: fingers } });
    return !target.dispatchEvent(event);
};

describe('a touch', () => {
    it('grabs once the finger moved more than 10 px, where it was pressed', () => {
        const { piece, hooks, input } = setup();
        const down = press(piece, { pointerType: 'touch', x: 100, y: 100 });
        // The browser keeps the press: it may be a tap or the start of a pinch.
        expect(down.defaultPrevented).toBe(false);

        move({ pointerType: 'touch', x: 100, y: 90 });
        expect(hooks.grab).not.toHaveBeenCalled();
        move({ pointerType: 'touch', x: 100, y: 89 });

        expect(hooks.grab).toHaveBeenCalledExactlyOnceWith(7, {
            x: 100,
            y: 100,
        });
        expect(hooks.drag).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 89 });
        expect(input.held).toBe(true);
    });

    it('drags what it holds, and throws it when it lets go', () => {
        const harness = setup();
        drag(harness, 20);

        move({ pointerType: 'touch', x: 140, y: 100, time: 500 });
        move({ pointerType: 'touch', x: 180, y: 100, time: 520 });
        lift({ pointerType: 'touch', x: 180, y: 100, time: 520 });

        const { hooks } = harness;
        expect(hooks.drag).toHaveBeenLastCalledWith({ x: 180, y: 100 });
        expect(hooks.release).toHaveBeenCalledTimes(1);
        expect(hooks.release.mock.calls[0]?.[0].x).toBeCloseTo(
            (40 / 20) * (1000 / 60),
        );
    });

    it('swallows the click a browser still makes of a short drag', () => {
        const harness = setup();
        drag(harness, 12);
        lift({ pointerType: 'touch', x: 112, y: 100, time: 10 });

        expect(click(harness.piece, { time: 12 }).defaultPrevented).toBe(true);
    });

    it('is a tap when the finger hardly moved, however long it rested', () => {
        const harness = setup();
        const { hooks, clicked, piece } = harness;
        drag(harness, 10);

        lift({ pointerType: 'touch', x: 110, y: 100, time: 900 });
        click(piece, { time: 901 });

        expect(hooks.grab).not.toHaveBeenCalled();
        expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('lets go of the piece when the browser takes the gesture over, for a pinch', () => {
        const harness = setup();
        drag(harness, 60);

        pointer(window, 'pointercancel', { pointerType: 'touch' });

        expect(harness.hooks.release).toHaveBeenCalledExactlyOnceWith({
            x: 0,
            y: 0,
        });
        expect(harness.input.held).toBe(false);
    });

    it('lets go of the piece when a second finger comes, wherever it lands', () => {
        for (const on of ['piece', 'other'] as const) {
            const harness = setup();
            const { hooks } = harness;
            drag(harness, 60);

            const second = { pointerType: 'touch', isPrimary: false };
            press(harness[on], { ...second, pointerId: 2 });
            move({ ...second, x: 300, pointerId: 2 });
            move({ pointerType: 'touch', x: 200, y: 100 });

            expect(hooks.release).toHaveBeenCalledExactlyOnceWith({
                x: 0,
                y: 0,
            });
            expect(hooks.grab).toHaveBeenCalledTimes(1);
            expect(hooks.drag).toHaveBeenCalledTimes(1);
        }
    });

    it('takes nothing when a second finger came before it moved', () => {
        const harness = setup();
        drag(harness, 5);

        press(harness.piece, {
            pointerType: 'touch',
            isPrimary: false,
            pointerId: 2,
        });
        move({ pointerType: 'touch', x: 200, y: 100 });
        move({ pointerType: 'touch', x: 200, y: 100, pointerId: 2 });

        expect(harness.hooks.grab).not.toHaveBeenCalled();
        expect(harness.hooks.release).not.toHaveBeenCalled();
    });

    it('leaves the scroll to the CSS of the piece it is on', () => {
        const harness = setup();
        drag(harness, 5);
        expect(scrollPrevented(harness.piece)).toBe(false);
        drag(harness, 60);

        expect(scrollPrevented(harness.piece)).toBe(false);
    });

    it('keeps the page from scrolling when it takes by place, from the first move', () => {
        const { other, hooks } = setup();
        // The page itself, near what is taken by its place.
        hooks.pick.mockImplementation((_, at) => (at ? 7 : undefined));
        expect(scrollPrevented(other)).toBe(false);

        press(other, { pointerType: 'touch', x: 100, y: 100 });
        expect(scrollPrevented(other)).toBe(true);
        move({ pointerType: 'touch', x: 160, y: 100 });
        expect(scrollPrevented(other)).toBe(true);
        // A pinch is the browser's.
        expect(scrollPrevented(other, 2)).toBe(false);

        lift({ pointerType: 'touch', x: 160, y: 100 });
        expect(scrollPrevented(other)).toBe(false);
    });

    it('does not open the context menu of a finger that rests', () => {
        const { piece, other } = setup();
        expect(prevented(other, 'contextmenu')).toBe(false);

        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        expect(prevented(piece, 'contextmenu')).toBe(true);
    });
});

describe('a press held on a link', () => {
    const at = { x: 100, y: 100 };

    it.each(['mouse', 'touch'])(
        'takes it after half a second, with a %s, and its release is no click',
        (pointerType) => {
            const { piece, hooks, wait, clicked } = setup({ link: true });
            press(piece, { ...at, pointerType });
            // Not still: only not gone.
            move({ x: 103, y: 100, pointerType, time: 300 });
            wait(499);
            expect(hooks.grab).not.toHaveBeenCalled();
            wait(1);

            expect(hooks.isLink).toHaveBeenCalledWith(7);
            expect(hooks.grab).toHaveBeenCalledExactlyOnceWith(7, at);
            expect(hooks.drag).toHaveBeenCalledExactlyOnceWith({
                x: 103,
                y: 100,
            });
            expect(hooks.wake).toHaveBeenCalledOnce();

            lift({ x: 103, y: 100, pointerType, time: 900 });
            expect(hooks.release).toHaveBeenCalledExactlyOnceWith({
                x: 0,
                y: 0,
            });
            expect(click(piece, { ...at, time: 901 }).defaultPrevented).toBe(
                true,
            );
            expect(clicked).not.toHaveBeenCalled();
        },
    );

    it('is a click when it is lifted before', () => {
        const { piece, hooks, wait, clicked } = setup({ link: true });
        press(piece, at);
        wait(499);
        lift({ ...at, time: 499 });
        wait(1000);

        expect(hooks.grab).not.toHaveBeenCalled();
        expect(click(piece, { ...at, time: 500 }).defaultPrevented).toBe(false);
        expect(clicked).toHaveBeenCalledOnce();
    });

    it('does not count the time of the press before', () => {
        const { piece, hooks, wait } = setup({ link: true });
        press(piece, at);
        wait(300);
        lift({ ...at, time: 300 });
        press(piece, { ...at, time: 310 });
        wait(300);
        expect(hooks.grab).not.toHaveBeenCalled();

        wait(200);
        expect(hooks.grab).toHaveBeenCalledOnce();
    });

    it('takes nothing more when the pointer has moved it already', () => {
        const { piece, hooks, wait } = setup({ link: true });
        take(piece, at, { x: 150, y: 100 });
        wait(1000);

        expect(hooks.grab).toHaveBeenCalledOnce();
    });

    it.each([
        [
            'a second finger',
            (): void => {
                press(byId('other'), { isPrimary: false, pointerId: 2 });
            },
        ],
        [
            'the browser',
            (): void => {
                pointer(window, 'pointercancel');
            },
        ],
    ])('takes nothing once %s has ended the press', (_, end) => {
        const { piece, hooks, wait } = setup({ link: true });
        press(piece, { ...at, pointerType: 'touch' });
        end();
        wait(1000);

        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('takes nothing with the right button, which opens the menu of the link', () => {
        const { piece, hooks, wait } = setup({ link: true });
        press(piece, { ...at, button: 2 });

        expect(prevented(piece, 'contextmenu')).toBe(false);
        wait(1000);
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('is for links: another piece waits for a move', () => {
        const { piece, hooks, wait } = setup();
        press(piece, at);
        wait(5000);

        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('takes nothing once stopped', () => {
        const { piece, hooks, wait, input, abort } = setup({ link: true });
        press(piece, at);
        abort.abort();
        input.cancel();
        wait(1000);

        expect(hooks.grab).not.toHaveBeenCalled();
    });
});

describe('the browser own drag of a link', () => {
    it('is refused on a piece only', () => {
        const { piece, other } = setup();

        expect(prevented(piece, 'dragstart')).toBe(true);
        expect(prevented(other, 'dragstart')).toBe(false);
    });
});

describe('stopping', () => {
    it('removes every listener when the signal aborts', () => {
        const harness = setup();
        const { piece, other, hooks, abort } = harness;
        drag(harness, 60);
        vi.clearAllMocks();

        abort.abort();
        press(piece, { x: 100, y: 100 });
        move({ pointerType: 'touch', x: 300, y: 100 });
        window.dispatchEvent(new Event('scroll'));
        for (const type of ['dragstart', 'contextmenu']) {
            expect(prevented(piece, type), type).toBe(false);
        }
        expect(scrollPrevented(other)).toBe(false);
        lift({ pointerType: 'touch' });
        pointer(window, 'pointercancel', { pointerType: 'touch' });
        window.dispatchEvent(new Event('blur'));

        expect(hooks.pick).not.toHaveBeenCalled();
        expect(hooks.aim).not.toHaveBeenCalled();
        expect(hooks.drag).not.toHaveBeenCalled();
        expect(hooks.release).not.toHaveBeenCalled();
    });

    it('ignores a press once stopped', () => {
        const { piece, hooks, abort } = setup();

        abort.abort();
        const down = press(piece, { x: 100, y: 100 });

        expect(hooks.pick).not.toHaveBeenCalled();
        expect(down.defaultPrevented).toBe(false);
    });

    it('stops swallowing clicks too', () => {
        const { piece, abort } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });
        lift({ x: 160, y: 100, time: 10 });

        abort.abort();
        const event = click(piece);

        expect(event.defaultPrevented).toBe(false);
    });
});
