import data from './line.json';

// A place on the page, in px.
export interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

// What the page has there, and how much wider it may get on each side.
export type Taken = Box & { opens: number };

// What looks for a place: how high it is, and where it is from left to right.
export interface Thing {
    left: number;
    right: number;
    high: number;
}

const { gap } = data;

export const meets = (a: Box, b: Box): boolean =>
    a.left < b.right &&
    b.left < a.right &&
    a.top < b.bottom &&
    b.top < a.bottom;

export const widened = ({ left, top, right, bottom, opens }: Taken): Box => ({
    left: left - opens,
    top,
    right: right + opens,
    bottom,
});

const at = ({ left, right, high }: Thing, top: number): Box => ({
    left,
    top,
    right,
    bottom: top + high,
});

// The top of what stands on the line, whose height there is `line`, or over what the line has there already
// (`own`). On a whole pixel, as a text is sharp there. Nothing where the page has something.
export const over = (
    thing: Thing,
    line: number,
    own: readonly Box[],
    page: readonly Box[],
): number | undefined => {
    let top = line - thing.high;
    let met: Box | undefined;
    while ((met = own.find((each) => meets(at(thing, top), each)))) {
        top = met.top - gap - thing.high;
    }
    return page.some((each) => meets(at(thing, top), each))
        ? undefined
        : Math.round(top);
};

// The top of what hangs under it, and under all that is there.
export const under = (
    thing: Thing,
    line: number,
    taken: readonly Box[],
): number => {
    let top = line + gap;
    let met: Box | undefined;
    while ((met = taken.find((each) => meets(at(thing, top), each)))) {
        top = met.bottom + gap;
    }
    return Math.round(top);
};
