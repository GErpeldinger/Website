import type { Point } from '../events/game_events';
import type { Backdrop } from '../physics/world';
import type { Scenery } from '../ports/scenery';

interface Zone {
    min: Point;
    max: Point;
}

const zoneOf = (element: Element, scroll: Point): Zone => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return {
        min: { x: left + scroll.x, y: top + scroll.y },
        max: { x: right + scroll.x, y: bottom + scroll.y },
    };
};

// What is on the page for him besides the pieces: what the hologram shows, which he climbs by while it is
// there, and the text he may not cover.
export const measureBackdrop = (
    root: ParentNode,
    scroll: Point,
    scenery: Scenery | undefined,
): Backdrop => ({
    roofs: scenery?.roofs,
    texts: [...root.querySelectorAll('[data-quiet]:not([data-physics])')]
        .filter((text) => !text.querySelector('[data-physics]'))
        .map((text) => zoneOf(text, scroll)),
});
