import '../../styles/blocks/monkey.css';
import type { Point } from '../events/game_events';
import type { CigaretteLook, Facing, Mood, Pace, Pose } from '../ports/monkey';
import art from './monkey.svg?raw';
import { SEATED, palmsOn, type Load, type Palm, type Palms } from './load';
import { playerOf, type Row } from './player';
import { scaling } from './scaling';

interface Limbs {
    hands: readonly [Point, Point];
    feet: readonly [Point, Point];
}

// What the art shows, one data attribute each (docs/monkey-art.md): the CSS does the rest.
export interface Appearance {
    pose: Pose;
    mood: Mood;
    facing: Facing;
    // How his legs step, whatever the upper body does; none when he stands.
    gait: Pace | undefined;
    // The visitor has him in hand.
    held: boolean;
    // He is in the background, behind the content.
    behind: boolean;
    // The outlines of what is in front of him there, from his middle, however he is turned.
    cut?: readonly (readonly Point[])[] | undefined;
    cigarette: CigaretteLook;
    // Where his hand holds the page as the visitor pulls him away, from his middle and turned as he is.
    reach?: Point | undefined;
    // What he looks up at, on the page; without a point, his head comes back.
    watch?: { at?: Point } | undefined;
    // Up on a piece: how far under his soles it is drawn.
    sink?: number | undefined;
    // His hands and his feet as he climbs, the left ones first, from his middle and turned as he is.
    limbs?: Limbs | undefined;
    // The ends of the row of cards he plays, from his middle.
    row?: Row | undefined;
    // What his hands are on, the one he moves first.
    loads?: readonly Load[] | undefined;
    // His hands on his ears, his head in his shoulders.
    ducking?: boolean;
}

// The art is drawn in a 56 x 72 frame shown at that size in CSS pixels, then as big as he is on the page: what is
// drawn in it is in his own px.
const FRAME = { width: 56, height: 72 };
// His limbs in the art, whose left is the visitor's: the stylesheet bends an arm from its shoulder, and turns a
// leg from its hip.
const SIDES = [
    { arms: '.arm-l', leg: '.leg-a', hip: 22, way: -1 },
    { arms: '.arm-r', leg: '.leg-b', hip: 34, way: 1 },
] as const;
// A leg goes from here to the ankle, which is this far under where a foot is held.
const HIP = 57;
const ANKLE = 1;
// The arm that holds the page is the other one's once the hold is this far past his middle.
const PAST = 4;
// How far the glow of his eyes moves towards the pointer, in the art's units.
const GLANCE = 3;
// How far his head leans for each degree what he looks at is off his vertical, and at most, in degrees.
const LEAN = 0.7;
const MOST_LEAN = 30;

// Where his soles go in the art, the left one first: undefined leaves it to the pose.
type Pair = readonly [Point | undefined, Point | undefined];
const FREE: Pair = [undefined, undefined];
// Higher than this in the art, a hand is beside or over his head, and has its arm behind it. On his head, it has
// its arm in front, its elbow out: half as wide as his hair and his jaw, then as his ears, a wrist included.
const HIGH = 36;
const HEAD = [
    { half: 21.5, top: -11, low: 42 },
    { half: 31, top: 11, low: 33 },
];
type Level = 'low' | 'high' | 'over';
const levelOf = ({ x, y }: Point): Level => {
    const out = Math.abs(x - FRAME.width / 2);
    return HEAD.some(({ half, top, low }) => out < half && y > top && y < low)
        ? 'over'
        : y < HIGH
          ? 'high'
          : 'low';
};

const write = (
    style: CSSStyleDeclaration | undefined,
    name: string,
    value: number | undefined,
): void => {
    if (value === undefined) {
        style?.removeProperty(name);
    } else {
        style?.setProperty(name, value.toFixed(1));
    }
};
const put = (
    part: Element,
    attribute: string,
    value: string | undefined,
): void => {
    if (value === undefined) {
        part.removeAttribute(attribute);
    } else {
        part.setAttribute(attribute, value);
    }
};

// All of the picture, however far his arms go, but what is in those outlines, given from its middle.
const allBut = (outlines: Appearance['cut'] = []): string => {
    if (outlines.length === 0) {
        return 'none';
    }
    const holes = outlines.map((outline) => {
        const points = outline.map(
            ({ x, y }) =>
                `${(x + FRAME.width / 2).toFixed(2)} ${(y + FRAME.height / 2).toFixed(2)}`,
        );
        return `M${points.join('L')}Z`;
    });
    return `path(evenodd, "M-999-999H999V999H-999Z${holes.join('')}")`;
};

const middle = (element: Element): Point => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
};

const isShown = (element: Element): boolean =>
    element.getBoundingClientRect().width > 0 &&
    getComputedStyle(element).visibility !== 'hidden';

// The monkey's picture: the SVG, placed on the page and set to a pose, a mood and a way of facing,
// with his eyes on the pointer. It decides none of them: the Motor does.
export class Look {
    readonly element: SVGSVGElement;
    readonly #pupils: SVGElement[];
    // Each is drawn twice, behind his head and in front of it: the stylesheet shows one.
    readonly #limbs: { arms: SVGElement[]; leg: SVGElement | null }[];
    // The two he can have, in his mouth and in his hand: the stylesheet shows one.
    readonly #cigarettes: SVGElement[];
    #at: Point | undefined;
    #target: Point | undefined;
    #watched: Point | undefined;
    #facing: Facing = 'right';
    #drop = 0;

    // The picture is parsed from `source`, the art of the monkey unless a test brings its own.
    constructor(host: HTMLElement, source: string = art) {
        const template = document.createElement('template');
        template.innerHTML = source;
        const element = template.content.querySelector('svg');
        if (!element) {
            throw new Error('The monkey art has no <svg>.');
        }
        this.element = element;
        this.#pupils = [...element.querySelectorAll<SVGElement>('.pupil')];
        this.#limbs = SIDES.map(({ arms, leg }) => ({
            arms: [...element.querySelectorAll<SVGElement>(arms)],
            leg: element.querySelector<SVGElement>(leg),
        }));
        this.#cigarettes = [
            ...element.querySelectorAll<SVGElement>('.cig, .cig-hand'),
        ];
        this.show({
            pose: 'stand',
            mood: 'calm',
            facing: 'right',
            gait: undefined,
            held: false,
            behind: false,
            cigarette: 'lit',
        });
        host.append(element);
    }

    // How far under his place he is drawn, seated on an edge, in his own px.
    get drop(): number {
        return this.#drop;
    }

    show({
        pose,
        mood,
        facing,
        gait,
        held,
        behind,
        cut,
        cigarette,
        reach,
        watch,
        sink,
        limbs,
        row,
        loads = [],
        ducking = false,
    }: Appearance): void {
        const { dataset, style } = this.element;
        this.#drop = (sink ?? 0) + (SEATED[pose] ?? 0);
        style.setProperty('--drop', `${this.#drop.toFixed(1)}px`);
        dataset.pose = pose;
        dataset.mood = mood;
        dataset.facing = facing;
        dataset.state = held ? 'held' : 'free';
        dataset.plane = behind ? 'back' : 'front';
        style.setProperty('clip-path', allBut(cut));
        if (cigarette === 'lit') {
            delete dataset.cigarette;
        } else {
            dataset.cigarette = cigarette;
        }
        if (gait) {
            dataset.walking = gait;
        } else {
            delete dataset.walking;
        }
        this.#facing = facing;
        this.#step(limbs ? this.#sorted(limbs.feet) : FREE);
        const reached = this.#reach(limbs ? undefined : reach);
        this.#hold(
            limbs
                ? this.#sorted(limbs.hands)
                : row
                  ? this.#play(row)
                  : reach
                    ? reached
                    : this.#sorted(palmsOn(loads)),
        );
        this.#watch(watch);
        this.element.toggleAttribute('data-ducking', ducking);
        this.#glance();
    }

    // His centre on the page, how far he is turned, and how big he is there.
    place(at: Point, angle: number, size = 1): void {
        this.#at = at;
        this.element.style.transform = `translate(${(at.x - FRAME.width / 2).toFixed(1)}px, ${(at.y - FRAME.height / 2).toFixed(1)}px) rotate(${angle.toFixed(3)}rad)${scaling(size)}`;
        this.#glance();
    }

    // Where the pointer is, on the page; undefined when his eyes should rest.
    lookAt(target: Point | undefined): void {
        this.#target = target;
        this.#glance();
    }

    contains(target: EventTarget | null): boolean {
        return target instanceof Node && this.element.contains(target);
    }

    // A press there takes the cigarette he has: the stylesheet says where, and on which screens.
    offers(target: EventTarget | null): boolean {
        return target instanceof Element && target.matches('.cig-grip');
    }

    // The one he has, as it is drawn now: its middle on the screen, and how it is turned. None when it is out of
    // sight: lost, burnt, or his back to us.
    get cigarette(): (Point & { angle: number }) | undefined {
        for (const cigarette of this.#cigarettes) {
            const paper = cigarette.querySelector('.paper');
            const filter = cigarette.querySelector('.filter');
            if (paper && filter && isShown(paper)) {
                // The box of a turned rectangle has its middle.
                const at = middle(paper);
                const from = middle(filter);
                return {
                    ...at,
                    angle: Math.atan2(at.y - from.y, at.x - from.x),
                };
            }
        }
        return undefined;
    }

    remove(): void {
        this.element.remove();
    }

    // A point of the art, from his middle. The art is flipped when he faces left.
    #inArt({ x, y }: Point): Point {
        return {
            x: FRAME.width / 2 + (this.#facing === 'left' ? -x : x),
            y: FRAME.height / 2 + y,
        };
    }

    // His own left and right, as the art has them.
    #sorted([left, right]: Palms): Palms {
        const inArt = (palm: Palm | undefined): Palm | undefined =>
            palm && { ...palm, ...this.#inArt(palm) };
        const [at, other] = [inArt(left), inArt(right)];
        return this.#facing === 'left' ? [other, at] : [at, other];
    }

    // Where his palms go, the left one first. One that holds nothing on the page is where the pose has it. The
    // cigarette is never in a hand that does: it stays in his mouth.
    #hold(palms: Palms): void {
        this.element.toggleAttribute('data-busy', palms[1]?.hand !== undefined);
        SIDES.forEach(({ way }, side) => {
            const at = palms[side];
            for (const arm of this.#limbs[side]?.arms ?? []) {
                const { style } = arm;
                write(
                    style,
                    '--limb-out',
                    at && way * (at.x - FRAME.width / 2),
                );
                write(style, '--limb-y', at?.y);
                put(arm, 'data-hand', at?.hand);
                put(arm, 'data-level', at && levelOf(at));
            }
        });
    }

    #step(feet: Pair): void {
        SIDES.forEach(({ hip }, side) => {
            const at = feet[side];
            const style = this.#limbs[side]?.leg?.style;
            write(style, '--right', at && at.x - hip);
            write(style, '--down', at && at.y + ANKLE - HIP);
        });
    }

    // His hands go to both ends of the row, and he leans to its middle.
    #play(row: Row): Pair {
        const { style } = this.element;
        const { seat, turn, hands } = playerOf(row);
        style.setProperty('--seat', `${seat.toFixed(2)}px`);
        style.setProperty('--turn', `${turn.toFixed(2)}deg`);
        return hands;
    }

    // The arm on the side of what he holds goes there, and the other one is free.
    #reach(to: Point | undefined): Pair {
        const at = to && this.#inArt(to);
        const { reach: side } = this.element.dataset;
        const past = side === undefined ? 0 : side === 'left' ? PAST : -PAST;
        const isLeft = at !== undefined && at.x < FRAME.width / 2 + past;
        if (at) {
            this.element.dataset.reach = isLeft ? 'left' : 'right';
        } else {
            delete this.element.dataset.reach;
        }
        return isLeft ? [at, undefined] : [undefined, at];
    }

    // His head follows what crosses the sky. The art is flipped when he faces left.
    #watch(watch: Appearance['watch']): void {
        const { dataset, style } = this.element;
        this.#watched = watch?.at;
        if (!watch) {
            delete dataset.watching;
            return;
        }
        const { at } = watch;
        dataset.watching = at ? 'sky' : 'back';
        if (at && this.#at) {
            const aside =
                (Math.atan2(at.x - this.#at.x, this.#at.y - at.y) * 180) /
                Math.PI;
            const lean = Math.max(
                -MOST_LEAN,
                Math.min(MOST_LEAN, aside * LEAN),
            );
            style.setProperty(
                '--lean',
                `${(this.#facing === 'left' ? lean : -lean).toFixed(1)}deg`,
            );
        }
    }

    // The eye glow moves towards the target, mirrored when he faces left (the art is flipped).
    #glance(): void {
        const at = this.#at;
        const target = this.#watched ?? this.#target;
        for (const pupil of this.#pupils) {
            if (!at || !target) {
                pupil.removeAttribute('transform');
                continue;
            }
            const dx = target.x - at.x;
            const dy = target.y - (at.y - 4);
            const distance = Math.hypot(dx, dy) || 1;
            const sideways = (dx / distance) * GLANCE;
            const down = (dy / distance) * GLANCE;
            pupil.setAttribute(
                'transform',
                `translate(${(this.#facing === 'left' ? -sideways : sideways).toFixed(1)} ${down.toFixed(1)})`,
            );
        }
    }
}
