import type { Point } from '../../../assets/game/events/game_events';

// Helpers the DOM tests of the game share. happy-dom lays nothing out, so a test says what box
// an element has.
export const rect = (
    left: number,
    top: number,
    width: number,
    height: number,
): DOMRect =>
    ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
    }) as DOMRect;

export const select = (
    selector: string,
    root: ParentNode = document,
): HTMLElement => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) {
        throw new Error(`No element matches ${selector}.`);
    }
    return element;
};

export const selectAll = (selector: string): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>(selector),
];

export const byId = (id: string): HTMLElement => select(`#${id}`);

// `time` is the event's own timestamp, in the game's ms.
interface At {
    x?: number;
    y?: number;
    time?: number;
}

const send = <Sent extends Event>(
    target: EventTarget,
    event: Sent,
    time: number,
): Sent => {
    Object.defineProperty(event, 'timeStamp', { value: time });
    target.dispatchEvent(event);
    return event;
};

// An event of the mouse, the only pointer, with its main button, unless told otherwise.
export const pointer = (
    target: EventTarget,
    type: string,
    { x = 0, y = 0, time = 0, ...init }: At & PointerEventInit = {},
): PointerEvent =>
    send(
        target,
        new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 1,
            isPrimary: true,
            pointerType: 'mouse',
            button: 0,
            ...init,
        }),
        time,
    );

export const press = (
    target: EventTarget,
    init?: At & PointerEventInit,
): PointerEvent => pointer(target, 'pointerdown', init);

// Once pressed, the game follows the pointer on the window.
export const move = (init?: At & PointerEventInit): PointerEvent =>
    pointer(window, 'pointermove', init);

export const lift = (init?: At & PointerEventInit): PointerEvent =>
    pointer(window, 'pointerup', init);

// Takes hold of `target` at `from` and brings it to `to`, where it stays in hand.
export const take = (target: EventTarget, from: Point, to: Point): void => {
    press(target, from);
    move({ ...to, time: 8 });
};

// ... or lets go of it there after a rest: it falls, it is not thrown.
export const drop = (target: EventTarget, from: Point, to: Point): void => {
    take(target, from, to);
    lift({ ...to, time: 400 });
};

export const click = (
    target: EventTarget,
    { x = 0, y = 0, time = 0, ...init }: At & MouseEventInit = {},
): MouseEvent =>
    send(
        target,
        new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            ...init,
        }),
        time,
    );
