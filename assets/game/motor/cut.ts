import type { Point } from '../events/game_events';
import { MONKEY_HEIGHT, MONKEY_WIDTH } from '../physics/bodies';

export type Outline = readonly Point[];

// Nothing of him is drawn this far from his middle, in his own px: his arms, what he smokes.
const REACH = 140;

// Whether an outline is around a point.
const isAround = (outline: Outline, { x, y }: Point): boolean =>
    outline.filter((to, index) => {
        const from = outline.at(index - 1) ?? to;
        return (
            from.y > y !== to.y > y &&
            // Stryker disable next-line EqualityOperator: as many sides on his left as on his right, but for an even number
            x < from.x + ((to.x - from.x) * (y - from.y)) / (to.y - from.y)
        );
    }).length %
        2 ===
    1;

const isNear = (outline: Outline): boolean =>
    (['x', 'y'] as const).every(
        (axis) =>
            outline.some((at) => at[axis] > -REACH) &&
            outline.some((at) => at[axis] < REACH),
    );

// What is in front of him, given on the page: from his middle, in the px he is drawn in.
export const cutOf = (
    outlines: readonly Outline[],
    { position, drawn }: { position: Point; drawn: number },
    scale: number,
): Point[][] =>
    outlines
        .map((outline) =>
            outline.map(({ x, y }) => ({
                x: (x * scale - position.x) / drawn,
                y: (y * scale - position.y) / drawn,
            })),
        )
        .filter(isNear);

export const isCut = (cut: readonly Outline[], at: Point): boolean =>
    cut.some((outline) => isAround(outline, at));

// Nothing of him shows.
export const isWhole = (cut: readonly Outline[]): boolean =>
    [-MONKEY_WIDTH / 2, MONKEY_WIDTH / 2].every((x) =>
        [-MONKEY_HEIGHT / 2, MONKEY_HEIGHT / 2].every((y) =>
            isCut(cut, { x, y }),
        ),
    );
