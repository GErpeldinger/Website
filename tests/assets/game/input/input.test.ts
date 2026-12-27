import {
    afterEach,
    describe,
    expect,
    it,
    onTestFinished,
    vi,
    type Mock,
} from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { Input } from '../../../../assets/game/input/input';
import { pass } from '../clock/pass';
import { byId, click, lift, move, pointer, press, select } from '../dom';

afterEach(() => {
    document.body.innerHTML = '';
});
interface Hooks {
    pick: Mock<
        (
            target: Element | null,
            at?: { x: number; y: number },
        ) => number | undefined
    >;
    grab: Mock<(id: number, at: { x: number; y: number }) => boolean>;
    drag: Mock<(to: { x: number; y: number }) => void>;
    release: Mock<(velocity: { x: number; y: number }) => void>;
    aim: Mock<(x: number) => void>;
    wake: Mock<() => void>;
}

interface Harness {
    root: HTMLElement;
    piece: HTMLElement;
    other: HTMLElement;
    clock: Clock;
    hooks: Hooks;
    view: { scroll: { x: number; y: number } };
    input: Input;
    abort: AbortController;
}

const setup = (): Harness => {
    document.body.innerHTML =
        '<main><a id="piece" href="#x">piece</a><p id="other">other</p></main>';
    const root = select('main');
    const piece = byId('piece');
    const other = byId('other');
    const clock = new Clock();
    const abort = new AbortController();
    onTestFinished(() => {
        abort.abort();
    });
    const hooks = {
        pick: vi.fn<
            (
                target: Element | null,
                at?: { x: number; y: number },
            ) => number | undefined
        >((target) => (target === piece ? 7 : undefined)),
        grab: vi.fn<(id: number, at: { x: number; y: number }) => boolean>(
            () => true,
        ),
        drag: vi.fn<(to: { x: number; y: number }) => void>(),
        release: vi.fn<(velocity: { x: number; y: number }) => void>(),
        aim: vi.fn<(x: number) => void>(),
        wake: vi.fn<() => void>(),
    };
    const view = { scroll: { x: 0, y: 0 } };
    const input = new Input({
        root,
        clock,
        hooks,
        signal: abort.signal,
        scroll: (): { x: number; y: number } => view.scroll,
    });

    return { root, piece, other, clock, hooks, view, input, abort };
};

// Sends a plain event, and says whether the browser was kept from its own answer to it.
const prevented = (target: EventTarget, type: string): boolean =>
    !target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

describe('a mouse press', () => {
    it('does not take the piece at once, but keeps the browser from selecting text', () => {
        const { piece, hooks } = setup();

        const down = press(piece, { x: 20, y: 30 });

        expect(down.defaultPrevented).toBe(true);
        expect(hooks.pick).toHaveBeenCalledWith(piece, { x: 20, y: 30 });
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('names the press on the page, the scroll added, so that a hook can take by place', () => {
        const { piece, hooks, view } = setup();
        view.scroll = { x: 10, y: 300 };

        press(piece, { x: 20, y: 30 });

        expect(hooks.pick).toHaveBeenCalledWith(piece, { x: 30, y: 330 });
    });

    it('lets a press on something else go through', () => {
        const { other, hooks, input } = setup();

        const down = press(other);

        expect(down.defaultPrevented).toBe(false);
        expect(input.busy).toBe(false);
        expect(hooks.wake).not.toHaveBeenCalled();
    });

    it('ignores a button other than the main one', () => {
        const { piece, hooks, input } = setup();

        const down = press(piece, { button: 2 });

        expect(down.defaultPrevented).toBe(false);
        expect(hooks.pick).not.toHaveBeenCalled();
        expect(input.busy).toBe(false);
    });

    it('grabs where it was pressed once the pointer moved more than 4 px', () => {
        const { piece, hooks, input } = setup();
        press(piece, { x: 100, y: 100 });

        move({ x: 104, y: 100 });
        expect(hooks.grab).not.toHaveBeenCalled();
        expect(input.busy).toBe(true);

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
        press(left.piece, { x: 100, y: 100 });
        move({ x: 96, y: 100 });
        expect(left.hooks.grab).not.toHaveBeenCalled();
        move({ x: 95, y: 100 });
        expect(left.hooks.grab).toHaveBeenCalled();

        const up = setup();
        press(up.piece, { x: 100, y: 100 });
        move({ x: 100, y: 105 });
        expect(up.hooks.grab).toHaveBeenCalled();
    });

    it('drags the held piece to every new position', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 100, y: 100 });
        move({ x: 120, y: 100 });

        move({ x: 150, y: 90 });

        expect(hooks.drag).toHaveBeenLastCalledWith({ x: 150, y: 90 });
        expect(hooks.drag).toHaveBeenCalledTimes(2);
    });

    it('adds the scroll to the pointer, so the point is on the page', () => {
        const { piece, hooks, view } = setup();
        view.scroll = { x: 10, y: 300 };
        press(piece, { x: 100, y: 50 });

        move({ x: 120, y: 50 });

        expect(hooks.grab).toHaveBeenCalledWith(7, { x: 110, y: 350 });
        expect(hooks.drag).toHaveBeenCalledWith({ x: 130, y: 350 });
        expect(hooks.aim).toHaveBeenLastCalledWith(130);
    });

    it('follows the piece to the pointer when the page scrolls under a still hand', () => {
        const { piece, hooks, view } = setup();
        press(piece, { x: 100, y: 50 });
        move({ x: 120, y: 50 });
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
        expect(input.busy).toBe(false);
    });

    it('throws nothing when the pointer rested before the release', () => {
        const { piece, hooks } = setup();
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });

        lift({ x: 160, y: 100, time: 500 });

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
    });

    it('swallows the click that ends a drag, so a dragged link is not followed', () => {
        const { piece, root } = setup();
        const clicked = vi.fn();
        piece.addEventListener('click', clicked);
        press(piece, { x: 100, y: 100 });
        move({ x: 160, y: 100 });
        lift({ x: 160, y: 100 });

        const event = click(piece);

        expect(event.defaultPrevented).toBe(true);
        expect(clicked).not.toHaveBeenCalled();

        // Only that one click.
        const next = click(piece);
        expect(next.defaultPrevented).toBe(false);
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(root).toBeTruthy();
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
        const drag = (): ReturnType<typeof setup> => {
            const s = setup();
            press(s.piece, { x: 100, y: 100, time: 0 });
            move({ x: 160, y: 100, time: 10 });
            lift({ x: 160, y: 100, time: 10 });
            return s;
        };

        expect(click(drag().piece, { time: 61 }).defaultPrevented).toBe(false);
        expect(click(drag().piece, { time: 60 }).defaultPrevented).toBe(true);
    });

    it('does not start a grab on a Ctrl-click, which is a right click on a Mac', () => {
        const { piece, hooks } = setup();
        const down = press(piece, { ctrlKey: true });

        expect(hooks.pick).not.toHaveBeenCalled();
        expect(down.defaultPrevented).toBe(false);
    });

    it('forgets a gesture the game cancelled', () => {
        const { piece, input, hooks } = setup();
        press(piece, { x: 100, y: 100 });
        move({ x: 160, y: 100 });

        input.cancel();
        lift({ x: 160, y: 100 });

        expect(input.busy).toBe(false);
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
        const { piece, hooks } = setup();
        const clicked = vi.fn();
        piece.addEventListener('click', clicked);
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
        press(piece, { x: 100, y: 100 });

        move({ x: 200, y: 100 });
        move({ x: 300, y: 100 });
        lift({ x: 300, y: 100 });

        expect(hooks.grab).toHaveBeenCalledTimes(1);
        expect(hooks.drag).not.toHaveBeenCalled();
        expect(hooks.release).not.toHaveBeenCalled();
        expect(input.busy).toBe(false);
    });
});

describe('losing the pointer', () => {
    it('lets go gently when the browser cancels the gesture, and swallows nothing', () => {
        const { piece, hooks } = setup();
        const clicked = vi.fn();
        piece.addEventListener('click', clicked);
        press(piece, { x: 100, y: 100, time: 0 });
        move({ x: 160, y: 100, time: 10 });

        pointer(window, 'pointercancel', { x: 160, y: 100, time: 10 });
        click(piece);

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
        expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('lets go when the window loses focus, and swallows nothing', () => {
        const { piece, hooks, input } = setup();
        press(piece, { x: 100, y: 100 });
        move({ x: 160, y: 100 });

        window.dispatchEvent(new Event('blur'));
        const event = click(piece);

        expect(hooks.release).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 0 });
        expect(input.busy).toBe(false);
        expect(event.defaultPrevented).toBe(false);
    });

    it('drops a press that never became a grab', () => {
        const { piece, hooks, input } = setup();
        press(piece, { x: 100, y: 100 });

        window.dispatchEvent(new Event('blur'));

        expect(hooks.release).not.toHaveBeenCalled();
        expect(input.busy).toBe(false);
    });

    it('has nothing to drop when nothing is going on', () => {
        const { hooks } = setup();

        expect(() => {
            window.dispatchEvent(new Event('blur'));
        }).not.toThrow();
        expect(hooks.release).not.toHaveBeenCalled();
    });

    it('ignores a cancel from another pointer', () => {
        const { piece, input } = setup();
        press(piece, { x: 100, y: 100, pointerId: 1 });

        pointer(window, 'pointercancel', { pointerId: 2 });

        expect(input.busy).toBe(true);
    });
});

describe('a touch', () => {
    it('grabs after a long press of 450 ms, where the finger is', () => {
        const { piece, clock, hooks, input } = setup();

        const down = press(piece, {
            pointerType: 'touch',
            x: 100,
            y: 100,
        });

        // The browser keeps the gesture: a swipe still scrolls.
        expect(down.defaultPrevented).toBe(false);
        expect(hooks.wake).toHaveBeenCalled();
        clock.tick(249);
        clock.tick(200);
        expect(hooks.grab).not.toHaveBeenCalled();
        clock.tick(1);

        expect(hooks.grab).toHaveBeenCalledExactlyOnceWith(7, {
            x: 100,
            y: 100,
        });
        expect(hooks.drag).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 100 });
        expect(input.busy).toBe(true);
    });

    it('is a swipe when the finger moves more than 10 px first', () => {
        const { piece, clock, hooks, input } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        move({ pointerType: 'touch', x: 110, y: 100 });
        expect(input.busy).toBe(true);
        move({ pointerType: 'touch', x: 110, y: 101 });

        expect(input.busy).toBe(false);
        pass(clock, 500);
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('measures a swipe up as well as sideways', () => {
        const { piece, input } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        move({ pointerType: 'touch', x: 100, y: 89 });

        expect(input.busy).toBe(false);
    });

    it('drags what it holds, and throws it when it lets go', () => {
        const { piece, clock, hooks } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100, time: 0 });
        pass(clock, 500);

        move({
            pointerType: 'touch',
            x: 140,
            y: 100,
            time: 500,
        });
        move({
            pointerType: 'touch',
            x: 180,
            y: 100,
            time: 520,
        });
        lift({ pointerType: 'touch', x: 180, y: 100, time: 520 });

        expect(hooks.drag).toHaveBeenLastCalledWith({ x: 180, y: 100 });
        expect(hooks.release).toHaveBeenCalledTimes(1);
        expect(hooks.release.mock.calls[0]?.[0].x).toBeCloseTo(
            (40 / 20) * (1000 / 60),
        );
    });

    it('leaves the click after a long press alone: a touch release has none to swallow', () => {
        const { piece, clock } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100 });
        pass(clock, 500);
        lift({ pointerType: 'touch', x: 100, y: 100 });

        const event = click(piece);

        expect(event.defaultPrevented).toBe(false);
    });

    it('is a tap when the finger lifts before the press is long enough', () => {
        const { piece, clock, hooks, input } = setup();
        const clicked = vi.fn();
        piece.addEventListener('click', clicked);
        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        lift({ pointerType: 'touch', x: 100, y: 100 });
        pass(clock, 500);
        click(piece);

        expect(input.busy).toBe(false);
        expect(hooks.grab).not.toHaveBeenCalled();
        expect(clicked).toHaveBeenCalledTimes(1);
    });

    it('is a swipe when the browser takes the gesture over to scroll', () => {
        const { piece, clock, hooks, input } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        pointer(window, 'pointercancel', { pointerType: 'touch' });
        pass(clock, 500);

        expect(input.busy).toBe(false);
        expect(hooks.grab).not.toHaveBeenCalled();
    });

    it('does not stop the scroll before the piece is held', () => {
        const { piece, clock } = setup();
        press(piece, { pointerType: 'touch', x: 100, y: 100 });

        expect(prevented(window, 'touchmove')).toBe(false);
        pass(clock, 500);
        expect(prevented(window, 'touchmove')).toBe(true);
    });

    it('does not open the context menu of a long press', () => {
        const { piece, other, clock } = setup();
        expect(prevented(other, 'contextmenu')).toBe(false);

        press(piece, { pointerType: 'touch', x: 100, y: 100 });
        expect(prevented(piece, 'contextmenu')).toBe(true);
        pass(clock, 500);
        expect(prevented(piece, 'contextmenu')).toBe(true);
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
        const { piece, hooks, abort, clock } = setup();
        // A long press has the piece in hand.
        press(piece, { pointerType: 'touch', x: 100, y: 100 });
        pass(clock, 500);
        hooks.pick.mockClear();
        hooks.aim.mockClear();
        hooks.drag.mockClear();
        hooks.release.mockClear();

        abort.abort();
        press(piece, { x: 100, y: 100 });
        move({ pointerType: 'touch', x: 300, y: 100 });
        window.dispatchEvent(new Event('scroll'));
        for (const type of ['dragstart', 'contextmenu', 'touchmove']) {
            expect(prevented(piece, type), type).toBe(false);
        }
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
