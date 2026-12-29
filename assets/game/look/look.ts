import '../../styles/blocks/monkey.css';
import '../../styles/blocks/monkey_sky.css';
import type { Point } from '../events/game_events';
import type { CigaretteLook, Facing, Mood, Pace, Pose } from '../ports/monkey';
import art from './monkey.svg?raw';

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
    // Seated on an edge: how far under his soles it is drawn.
    sink?: number | undefined;
    // His hands on his ears, his head in his shoulders.
    ducking?: boolean;
}

// The art is drawn in a 56 x 72 frame shown at that size in CSS pixels, so a position in the
// frame is a position on the page.
const FRAME = { width: 56, height: 72 };
// Seated on an edge, he comes down by this much for his thighs to be where his soles were.
const THIGHS = 11;
// How far the glow of his eyes moves towards the pointer, in the art's units.
const GLANCE = 3;
// How far his head leans for each degree what he looks at is off his vertical, and at most, in degrees.
const LEAN = 0.7;
const MOST_LEAN = 30;

// The monkey's picture: the SVG, placed on the page and set to a pose, a mood and a way of facing,
// with his eyes on the pointer. It decides none of them: the Motor does.
export class Look {
    readonly element: SVGSVGElement;
    readonly #pupils: SVGElement[];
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

    // How far under his place he is drawn, seated on an edge.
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
        ducking = false,
    }: Appearance): void {
        const { dataset, style } = this.element;
        this.#drop = sink === undefined ? 0 : THIGHS + sink;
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
        this.#watch(watch);
        this.element.toggleAttribute('data-ducking', ducking);
        this.#glance();
    }

    // His centre on the page, how far he is turned, and how big he is there.
    place(at: Point, angle: number, size = 1): void {
        this.#at = at;
        this.element.style.transform = `translate(${(at.x - FRAME.width / 2).toFixed(1)}px, ${(at.y - FRAME.height / 2).toFixed(1)}px) rotate(${angle.toFixed(3)}rad)${size < 1 ? ` scale(${size.toFixed(3)})` : ''}`;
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

    remove(): void {
        this.element.remove();
    }

    // His arm goes as far as its hand holds on. The art is flipped when he faces left.
    #stretch({ x, y }: Point): void {
        const at = {
            x: (FRAME.width / 2 + (this.#facing === 'left' ? -x : x)).toFixed(
                1,
            ),
            y: (FRAME.height / 2 + y).toFixed(1),
        };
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
