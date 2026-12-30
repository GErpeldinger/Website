import type { Point } from '../events/game_events';

// A real pointer moves once per browser frame, and the hand reads its speed from their times: the
// game clock cannot pace this, and the panel is development only.
export const nextFrame = (callback: () => void): void => {
    // eslint-disable-next-line no-restricted-globals -- see above
    requestAnimationFrame(callback);
};

// A mouse event of the hand at a point of the screen.
export const fire = (
    target: EventTarget,
    type: string,
    { x, y }: Point,
): void => {
    target.dispatchEvent(
        new PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            isPrimary: true,
            pointerType: 'mouse',
            button: 0,
            clientX: x,
            clientY: y,
        }),
    );
};

export const centre = (element: Element): Point => {
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

// How many times as big as his art the monkey is drawn, for lengths about him.
export const sizeOf = (him: Element): number =>
    him.getBoundingClientRect().height / 72;

// The visitor's pointer: a press on the element, `moves` moves of (dx, dy), one per animation frame,
// then a release.
export const moveBy = (
    element: Element,
    { x: dx, y: dy }: Point,
    moves: number,
): void => {
    const at = centre(element);
    fire(element, 'pointerdown', at);
    let done = 0;
    const step = (): void => {
        if (done === moves) {
            fire(window, 'pointerup', at);
            return;
        }
        done++;
        at.x += dx;
        at.y += dy;
        fire(window, 'pointermove', at);
        nextFrame(step);
    };
    nextFrame(step);
};

// The browser's clock, for a hand that does not follow the game's (see `nextFrame`).
export const now = (): number => {
    // eslint-disable-next-line no-restricted-globals -- see `nextFrame`
    return performance.now();
};

export const after = (ms: number, then: () => void): void => {
    const since = now();
    const wait = (): void => {
        if (now() - since >= ms) {
            then();
            return;
        }
        nextFrame(wait);
    };
    nextFrame(wait);
};

// How far a mouse goes before its press takes hold.
const PULL = 12;

// The hand closes on an element, pulling it up a little, and gives back where it is.
export const take = (element: Element): Point => {
    const at = centre(element);
    fire(element, 'pointerdown', at);
    at.y -= PULL;
    fire(window, 'pointermove', at);
    return at;
};

// ... and opens there, without a throw.
export const letGo = (at: Point): void => {
    fire(window, 'pointerup', at);
};

// How fast the hand slides what it has, in px per ms: 5 per frame at 60 Hz, too slow to break anything.
const GLIDE = 0.3;
// How long it stays there before it opens: it puts down, it doesn't throw.
const REST_MS = 300;

// The hand, holding something at `at`, slides it to another point of the screen.
export const glide = (at: Point, to: Point, then: () => void): void => {
    let last = now();
    const step = (): void => {
        const time = now();
        const left = { x: to.x - at.x, y: to.y - at.y };
        const part = (GLIDE * (time - last)) / Math.hypot(left.x, left.y);
        last = time;
        if (part < 1) {
            at.x += left.x * part;
            at.y += left.y * part;
            nextFrame(step);
        } else {
            Object.assign(at, to);
            then();
        }
        fire(window, 'pointermove', at);
    };
    nextFrame(step);
};

// The hand takes an element, slides it to a point of the screen and lets go of it there, at rest.
export const slide = (element: Element, to: Point, then?: () => void): void => {
    const at = take(element);
    glide(at, to, () => {
        after(REST_MS, () => {
            letGo(at);
            then?.();
        });
    });
};
