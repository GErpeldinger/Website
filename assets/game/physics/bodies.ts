import { Bodies, Body, type ICollisionFilter } from 'matter-js';
import type { PieceKind, Point } from '../events/game_events';
import type { Roofs } from '../ports/scenery';
import { densityOf, type Traits } from './kinds';

export interface Bounds {
    // The page's width, in CSS pixels.
    width: number;
    // Where the ground starts, from the top of the page.
    floor: number;
    // How far from both sides the monkey stays when he chooses his place: a notch covers less.
    // The pieces go to the edge, and he follows them there.
    inset?: number;
    // How many px of the page one of the monkey's own is: 1 when not said, where he is as he is drawn.
    scale?: number;
}

export const scaleOf = ({ scale = 1 }: Bounds): number => scale;

export interface Zone {
    readonly min: Point;
    readonly max: Point;
}

// What the page shows behind its pieces.
export interface Backdrop {
    // Where he can climb in the picture, behind all of the page.
    readonly roofs?: Roofs | undefined;
}

// One element of the page, measured: its centre and size in page coordinates.
export interface PieceSpec {
    id: number;
    kind: PieceKind;
    traits: Traits;
    x: number;
    y: number;
    width: number;
    height: number;
    // Where its text is drawn, from its centre, when nothing else of it shows.
    ink?: {
        top: number;
        bottom: number;
        // Halfway up, where a hand takes it. Not for a text of several lines.
        left?: number;
        right?: number;
    };
    // It is of the owner's name: one of its letters, or half of an i.
    ofName?: boolean;
}

// What collides with what. A pinned piece only reacts to what hits it (`shock.ts` says how hard).
// A piece the monkey carries collides with nothing.
export const GROUND = 1;
export const SIDE = 2;
const PINNED = 4;
const LOOSE = 8;
const MONKEY = 16;
const BOMB = 32;
const TAKEN = 64;
const CIGARETTE = 128;
export const LEDGE = 256;

export const pinnedFilter = (): ICollisionFilter => ({
    category: PINNED,
    mask: LOOSE | MONKEY | BOMB,
    group: 0,
});
export const looseFilter = (): ICollisionFilter => ({
    category: LOOSE,
    mask: GROUND | SIDE | PINNED | LOOSE | MONKEY | BOMB,
    group: 0,
});
export const takenFilter = (): ICollisionFilter => ({
    category: TAKEN,
    mask: 0,
    group: 0,
});
// Unless `walled` (zero gravity), the ceiling and the side walls (SIDE) are no obstacle to him: he
// can leave the page. Matter needs both masks to agree, so his alone is enough.
export const monkeyFilter = (walled = false): ICollisionFilter => ({
    category: MONKEY,
    mask: GROUND | PINNED | LOOSE | BOMB | (walled ? SIDE : 0),
    group: 0,
});
// Walking to a piece or to its home: the loose pieces are no obstacle either. In zero gravity
// (`walled`) the pinned ones are not either: he swims in front of the page he is rebuilding.
export const monkeyPassingFilter = (walled = false): ICollisionFilter => ({
    category: MONKEY,
    mask: GROUND | BOMB | (walled ? SIDE : PINNED),
    group: 0,
});
// Flying, only the ground stops him. He strikes the pinned pieces all the same, but goes through
// them (`contacts.ts`).
export const monkeyFlyingFilter = (): ICollisionFilter => ({
    category: MONKEY,
    mask: GROUND | PINNED,
    group: 0,
});
// In the background, he is behind the page: nothing touches him.
export const monkeyAwayFilter = (): ICollisionFilter => ({
    category: MONKEY,
    mask: 0,
    group: 0,
});
// The cigarette he drops lands on the floor or on a ledge (`ledges.ts`), and stays in the page, which he
// can leave. The pieces never meet it.
export const cigaretteFilter = (): ICollisionFilter => ({
    category: CIGARETTE,
    mask: GROUND | SIDE | LEDGE,
    group: 0,
});
export const ledgeFilter = (): ICollisionFilter => ({
    category: LEDGE,
    mask: CIGARETTE,
    group: 0,
});
const bombFilter = (): ICollisionFilter => ({
    category: BOMB,
    mask: GROUND | SIDE | PINNED | LOOSE | MONKEY | BOMB,
    group: 0,
});
const wallFilter = (category: number): ICollisionFilter => ({
    category,
    mask: 0xffff,
    group: 0,
});

// How far the walls run past the page's corners.
const OVERHANG = 240;
// The fastest a body goes, in pixels per step: half the overhang, or a corner could squeeze it out.
// Only five bombs at once give more.
export const MAX_SPEED = 120;
// Many steps thick at that speed: a held piece keeps pressing what is under it.
const WALL = 1000;

// A piece starts static, pinned in place: freeing it makes it a dynamic body again.
export const pieceBody = ({ x, y, width, height, traits }: PieceSpec): Body => {
    const body = Bodies.rectangle(x, y, width, height, {
        restitution: 0.22,
        friction: 0.65,
        density: densityOf(traits.weight),
        chamfer: { radius: Math.min(4, height / 4) },
    });
    Body.setStatic(body, true);
    body.collisionFilter = pinnedFilter();
    return body;
};

// The prototype's monkey: a chamfered rectangle that stands on the floor, at `x`. In his own px, as every length
// of his.
export const MONKEY_WIDTH = 40;
export const MONKEY_HEIGHT = 70;
// What the air takes of a body's speed at each step, the engine's own.
const AIR = 0.01;
export const monkeyBody = (x: number, floor: number, scale: number): Body =>
    Bodies.rectangle(
        x,
        floor - (MONKEY_HEIGHT / 2) * scale,
        MONKEY_WIDTH * scale,
        MONKEY_HEIGHT * scale,
        {
            friction: 0.8,
            // His jumps last longer the bigger he is: they keep their shape (`launch`).
            frictionAir: AIR / Math.sqrt(scale),
            restitution: 0.15,
            // As heavy at any size: what he breaks and pushes goes as far.
            density: 0.002 / scale ** 2,
            chamfer: { radius: 14 * scale },
            collisionFilter: monkeyFilter(),
        },
    );

// A bomb never starts under the ground.
export const bombBody = (at: Point, floor: number): Body =>
    Bodies.circle(at.x, Math.min(at.y, floor - 20), 15, {
        restitution: 0.45,
        friction: 0.5,
        density: 0.004,
        collisionFilter: bombFilter(),
    });

// The cigarette that falls from his mouth, from the prototype.
export const cigaretteBody = (at: Point, scale: number): Body =>
    Bodies.rectangle(at.x, at.y, 12 * scale, 3 * scale, {
        density: 0.0006,
        friction: 0.9,
        frictionAir: 0.02,
        restitution: 0.25,
        collisionFilter: cigaretteFilter(),
    });

// The floor, the two sides and the ceiling at the top of the page. A piece thrown up stops
// there; in zero gravity everything floats up to it, in view.
export const wallBodies = ({ width, floor }: Bounds): Body[] => {
    const side = { isStatic: true, collisionFilter: wallFilter(SIDE) };
    const breadth = width + 2 * OVERHANG;
    const reach = floor + 2 * OVERHANG;
    return [
        Bodies.rectangle(width / 2, floor + WALL / 2, breadth, WALL, {
            isStatic: true,
            collisionFilter: wallFilter(GROUND),
        }),
        Bodies.rectangle(-WALL / 2, floor / 2, WALL, reach, side),
        Bodies.rectangle(width + WALL / 2, floor / 2, WALL, reach, side),
        Bodies.rectangle(width / 2, -WALL / 2, breadth, WALL, side),
    ];
};

// All of a body is inside the page: the walls can close on it without pushing it anywhere.
export const isInside = (
    { bounds: { min, max } }: Pick<Body, 'bounds'>,
    width: number,
): boolean => min.x >= 0 && max.x <= width && min.y >= 0;

// Up by so much, clear of the edge it was sunk in, and not falling back into it.
export const raise = (body: Body, by: number): void => {
    const { position, velocity } = body;
    Body.setPosition(body, { x: position.x, y: position.y - by });
    Body.setVelocity(body, { x: velocity.x, y: 0 });
};
