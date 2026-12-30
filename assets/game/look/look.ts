import '../../styles/blocks/monkey.css';
import '../../styles/blocks/monkey_sky.css';
import type { Point } from '../events/game_events';
import type { CigaretteLook, Facing, Mood, Pace, Pose } from '../ports/monkey';
import art from './monkey.svg?raw';
import { playerOf, type Row } from './player';
import { scaling } from './scaling';

export interface Limbs {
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
    // His hands on his ears, his head in his shoulders.
    ducking?: boolean;
}

// The art is drawn in a 56 x 72 frame shown at that size in CSS pixels, then as big as he is on the page: what is
// drawn in it is in his own px.
const FRAME = { width: 56, height: 72 };
// Seated on an edge, he comes down by this much for his thighs to be where his soles were, and behind the cards
// he plays, for his hips to be.
const SEATED: Partial<Record<Pose, number>> = { perch: 11, play: 14 };
// Where his arms and his legs start from, in the art. One bends by so much at most, and is straight this long.
const SHOULDERS = [
    { x: 13, y: 43 },
    { x: 43, y: 43 },
] as const;
const HIPS = [
    { x: 22, y: 58 },
    { x: 34, y: 58 },
] as const;
const ARM = { bend: 9, long: 50 };
const LEG = { bend: 6, long: 16 };
// How far the glow of his eyes moves towards the pointer, in the art's units.
const GLANCE = 3;
// How far his head leans for each degree what he looks at is off his vertical, and at most, in degrees.
const LEAN = 0.7;
const MOST_LEAN = 30;

// A limb from its joint to its end, bent outwards the more as it is short of its length.
const bent = (
    from: Point,
    to: Point,
    side: -1 | 1,
    { bend, long }: typeof ARM,
): string => {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy) || 1;
    const out = bend * Math.sin(Math.PI * Math.min(1, length / long));
    // Across the limb, on the outside.
    const way = ((dy > 0 ? -side : side) * out) / length;
    const x = (from.x + to.x) / 2 - way * dy;
    const y = (from.y + to.y) / 2 + way * dx;
    return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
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
        cigarette,
        reach,
        watch,
        sink,
        limbs,
        row,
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
        if (reach) {
            this.#stretch(reach);
        }
        if (limbs) {
            this.#climb(limbs);
        }
        if (row) {
            this.#play(row);
        }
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

    // Each hand and foot is where he puts it, and his elbows and knees go outwards.
    #climb({ hands, feet }: Limbs): void {
        const flips = this.#facing === 'left';
        const [left, right] = flips ? [1, 0] : [0, 1];
        [left, right].forEach((from, side) => {
            const hand = this.#inArt(hands[from as 0 | 1]);
            const limb = this.element.querySelector(
                side === 0 ? '.climb-l' : '.climb-r',
            );
            limb?.querySelector('.sleeve')?.setAttribute(
                'd',
                bent(SHOULDERS[side as 0 | 1], hand, side === 0 ? -1 : 1, ARM),
            );
            const palm = limb?.querySelector('circle');
            palm?.setAttribute('cx', hand.x.toFixed(1));
            palm?.setAttribute('cy', hand.y.toFixed(1));
            limb?.querySelector('.leg')?.setAttribute(
                'd',
                bent(
                    HIPS[side as 0 | 1],
                    this.#inArt(feet[from as 0 | 1]),
                    side === 0 ? -1 : 1,
                    LEG,
                ),
            );
        });
    }

    // His arms go to both ends of the row, and he leans to its middle.
    #play(row: Row): void {
        const { element } = this;
        const { seat, turn, arms } = playerOf(row);
        element.style.setProperty('--seat', `${seat.toFixed(2)}px`);
        element.style.setProperty('--turn', `${turn.toFixed(2)}deg`);
        ['.play-l', '.play-r'].forEach((name, side) => {
            const arm = element.querySelector(name);
            const line = arms[side as 0 | 1];
            arm?.querySelector('.sleeve')?.setAttribute(
                'd',
                `M${line.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`,
            );
            const [, , hand] = line;
            const palm = arm?.querySelector('circle');
            palm?.setAttribute('cx', hand.x.toFixed(1));
            palm?.setAttribute('cy', hand.y.toFixed(1));
        });
    }

    // His arm goes as far as its hand holds on.
    #stretch(to: Point): void {
        const point = this.#inArt(to);
        const at = { x: point.x.toFixed(1), y: point.y.toFixed(1) };
        const { element } = this;
        const sleeve = element.querySelector('.reach line');
        sleeve?.setAttribute('x2', at.x);
        sleeve?.setAttribute('y2', at.y);
        const hand = element.querySelector('.reach circle');
        hand?.setAttribute('cx', at.x);
        hand?.setAttribute('cy', at.y);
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
