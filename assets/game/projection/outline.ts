import { segments } from './vector';

// A point as it is seen, on the page.
export interface Seen {
    x: number;
    y: number;
}

type Edge = [from: Seen, to: Seen];

// Which side of a line a point is on: over 0 when the way there turns clockwise on the page.
const side = ([from, to]: Edge, at: Seen): number =>
    (to.x - from.x) * (at.y - from.y) - (to.y - from.y) * (at.x - from.x);

// The way around some points, clockwise, half of it at a time.
const half = (points: readonly Seen[]): Seen[] => {
    const line: Seen[] = [];
    for (const at of points) {
        for (;;) {
            const [from, to] = line.slice(-2);
            // Stryker disable next-line EqualityOperator: the other way round, each half is the other one
            if (!from || !to || side([from, to], at) > 0) {
                break;
            }
            line.pop();
        }
        line.push(at);
    }
    return line;
};

const edgesAround = (points: readonly Seen[]): Edge[] => {
    const sorted = points.toSorted((a, b) => a.x - b.x);
    return [sorted, sorted.toReversed()].flatMap((each) =>
        segments(half(each)),
    );
};

// Stryker disable EqualityOperator: what is right at an end of it is a stop already
const isOver = ([from, to]: Edge, x: number): boolean =>
    from.x < x !== to.x < x;
// Stryker restore EqualityOperator

const heightAt = ([from, to]: Edge, x: number): number =>
    from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);

const crossings = (one: Edge, other: Edge): number[] => {
    const [from, to] = [side(other, one[0]), side(other, one[1])];
    const x = one[0].x + ((one[1].x - one[0].x) * from) / (from - to);
    return isOver(one, x) && isOver(other, x) ? [x] : [];
};

// What some solids hide together, each given by its points. They stand side by side on the floor: nothing shows
// between the top of what they hide and its foot. One outline for each group of them that touches.
export const outlinesOf = (solids: readonly (readonly Seen[])[]): Seen[][] => {
    const edges = solids.flatMap(edgesAround);
    const stops = [
        ...edges.flatMap(([from, to]) => [from.x, to.x]),
        ...edges.flatMap((one) =>
            edges.flatMap((other) => crossings(one, other)),
        ),
    ].toSorted((a, b) => a - b);
    const outlines: { top: Seen[]; foot: Seen[] }[] = [];
    let isOpen = false;
    for (const [from, to] of segments(stops)) {
        const middle = (from + to) / 2;
        const over = edges
            .filter((edge) => isOver(edge, middle))
            .sort((a, b) => heightAt(a, middle) - heightAt(b, middle));
        const [top, foot] = [over[0], over.at(-1)];
        if (from === to) {
            continue;
        }
        if (top && foot) {
            if (!isOpen) {
                outlines.push({ top: [], foot: [] });
            }
            for (const x of [from, to]) {
                outlines.at(-1)?.top.push({ x, y: heightAt(top, x) });
                outlines.at(-1)?.foot.push({ x, y: heightAt(foot, x) });
            }
        }
        isOpen = top !== undefined;
    }
    return outlines.map(({ top, foot }) => [...top, ...foot.reverse()]);
};
