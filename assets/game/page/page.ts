import type { Box, PieceKind, Point } from '../events/game_events';
import { heightScaleOf, kindOf, traitsOf } from '../physics/kinds';
import type { Bounds, PieceSpec, Placement } from '../physics/world';
import { inkOf } from './ink';
import { scaleOn } from '../projection/stature';
import { LOW_PAGE } from '../projection/view';
import { pageSize } from './page_size';
import { safeSides } from './safe_area';

// The game's reading and writing of the page. Everything that measures or styles an element is
// here, so the physics never sees the DOM.
export type PieceState = 'pinned' | 'loose' | 'held';

// The marked elements of a page, measured.
export interface Measured {
    specs: PieceSpec[];
    elements: Map<number, HTMLElement>;
    ids: Map<Element, number>;
}

export const scrollOffset = (): Point => ({
    x: window.scrollX,
    y: window.scrollY,
});

// What the visitor sees of the page, in page coordinates: without the sides under a notch.
export const measureViewport = (): Box => {
    const root = document.documentElement;
    const { left, right } = safeSides();
    return {
        x: window.scrollX + left,
        y: window.scrollY,
        width: root.clientWidth - left - right,
        height: root.clientHeight,
    };
};

// The sky over the page: how wide it is, where the highest of the text that must stay readable on it is
// (where the page puts it, wherever the game has thrown it), and the part of it in sight.
export const measureSky = (
    root: ParentNode,
): { width: number; clear: number; top: number; height: number } => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
    top: window.scrollY,
    clear: Math.min(
        ...[...root.querySelectorAll<HTMLElement>('[data-quiet]')].map(
            ({ offsetTop }) => offsetTop,
        ),
    ),
});

// A body smaller than this would slip through anything.
const MIN_SIZE = 10;

// Every `data-physics` element becomes a spec, numbered in document order. Positions are page
// coordinates: the box on screen plus the scroll, whatever the pixel density. Each element is
// marked pinned first, so the states' styles are in place before anything is measured.
export const measurePieces = (root: ParentNode, scroll: Point): Measured => {
    const specs: PieceSpec[] = [];
    const elements = new Map<number, HTMLElement>();
    const ids = new Map<Element, number>();

    const marked: { element: HTMLElement; kind: PieceKind }[] = [];
    for (const element of root.querySelectorAll<HTMLElement>(
        '[data-physics]',
    )) {
        const kind = kindOf(element.getAttribute('data-physics'));
        if (kind) {
            setState(element, 'pinned');
            marked.push({ element, kind });
        }
    }
    for (const { element, kind } of marked) {
        const box = element.getBoundingClientRect();
        const id = specs.length;
        const ink = inkOf(element);
        specs.push({
            id,
            kind,
            traits: traitsOf(kind, {
                grabbable: element.getAttribute('data-grabbable'),
                hangable: element.getAttribute('data-hangable'),
                breakable: element.getAttribute('data-breakable'),
                weight: element.getAttribute('data-weight'),
                shape: element.getAttribute('data-shape'),
            }),
            x: box.left + box.width / 2 + scroll.x,
            y: box.top + box.height / 2 + scroll.y,
            width: Math.max(box.width, MIN_SIZE),
            height: Math.max(box.height * heightScaleOf(kind), MIN_SIZE),
            ...(ink && { ink }),
            ...(element.closest('[data-name]') && { ofName: true }),
        });
        elements.set(id, element);
        ids.set(element, id);
    }
    return { specs, elements, ids };
};

// The piece an event target is part of, the nearest marked ancestor.
export const pieceAt = (
    measured: Measured,
    target: Element | null,
): number | undefined => {
    const element = target?.closest('[data-physics]');
    return element ? measured.ids.get(element) : undefined;
};

// Where a press at `at` takes a piece by. An open card is drawn past its body: from there, it is taken by the
// nearest point of its place.
export const holdOn = (
    { specs, elements }: Measured,
    id: number,
    at: Point,
    scroll: Point,
): Point => {
    const element = elements.get(id);
    const spec = specs[id];
    const face = element?.firstElementChild?.getBoundingClientRect();
    const isOn =
        element?.dataset.state === 'pinned' &&
        face !== undefined &&
        Math.abs(at.x - scroll.x - face.left - face.width / 2) <=
            face.width / 2;
    if (!spec || !isOn) {
        return at;
    }
    const side = spec.width / 2;
    return {
        x: Math.max(spec.x - side, Math.min(spec.x + side, at.x)),
        y: at.y,
    };
};

// A link, a button or the dock: a press on it is its own, whatever the game shows under it.
export const isControl = (target: Element | null): boolean =>
    target?.closest('a, button, [data-out-of-play]') != null;

// How the page is laid out: another one leaves every body beside its element.
export interface PageBounds extends Bounds {
    // What a notch covers of each side. Turned over, a phone has it on the other one, and moves the content
    // without changing size.
    sides: { left: number; right: number };
}

export const hasMoved = (from: PageBounds, to: PageBounds): boolean =>
    from.width !== to.width ||
    from.floor !== to.floor ||
    from.scale !== to.scale ||
    from.sides.left !== to.sides.left ||
    from.sides.right !== to.sides.right;

// The floor is the top of the ground strip, which the CSS places: it is measured, never assumed.
// Without a strip the page's own bottom is the floor. The scene behind the page says how big the monkey is on it.
export const measureBounds = (scroll: Point): PageBounds => {
    const root = document.documentElement;
    const ground = document.querySelector<HTMLElement>('[data-ground]');
    const sides = safeSides();
    return {
        width: root.clientWidth,
        floor: ground
            ? ground.getBoundingClientRect().top + scroll.y
            : Math.max(root.scrollHeight, root.clientHeight),
        inset: Math.max(sides.left, sides.right),
        ...(ground?.parentElement && {
            scale: scaleOn(
                pageSize(
                    ground.parentElement,
                    ground,
                    window.matchMedia(LOW_PAGE).matches,
                ),
            ),
        }),
        sides,
    };
};

export const writePlacements = (
    elements: Map<number, HTMLElement>,
    placements: Placement[],
): void => {
    for (const { id, dx, dy, angle } of placements) {
        const element = elements.get(id);
        if (element) {
            element.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${angle.toFixed(4)}rad)`;
        }
    }
};

export const clearPlacement = (element: HTMLElement): void => {
    element.style.transform = '';
};

// The CSS reads the state from this attribute: [data-state="held"] and so on.
export const setState = (element: HTMLElement, state: PieceState): void => {
    element.dataset.state = state;
};

// The element as the server rendered it: in its place, with no state.
export const resetPiece = (element: HTMLElement): void => {
    clearPlacement(element);
    delete element.dataset.state;
};

export const prefersReducedMotion = (): boolean =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
