import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { Box, GameEvents, Point } from '../events/game_events';
import { Look } from '../look/look';
import { MonkeyMotor } from '../motor/monkey_motor';
import { scrollOffset } from '../page/page';
import { MONKEY_HEIGHT, MONKEY_WIDTH } from '../physics/bodies';
import type { MonkeyBody } from '../physics/monkey_body';
import {
    MONKEY,
    SMOKED,
    type CigaretteView,
    type PhysicsWorld,
} from '../physics/world';
import type { Accordion } from '../ports/accordion';
import type { Scenery } from '../ports/scenery';
import { Voice } from '../voice/voice';

export interface MonkeyOptions {
    // The scene: the picture and the bubble go into it, outside the content the shake moves.
    host: HTMLElement;
    // The page's physics and his body in it, asked each time: they are built again when the page
    // is measured again.
    world: () => PhysicsWorld;
    body: () => MonkeyBody;
    events: EventBus<GameEvents>;
    clock: ClockView;
    // Every listener carries it.
    signal: AbortSignal;
    // Under reduced motion his eyes stay still.
    reducedMotion: boolean;
    // How many pieces he may have in the air at once.
    mostFlying: number;
    viewport: () => Box;
    // What the background shows, while there is one.
    scenery?: () => Scenery | undefined;
    // The page's row of cards, once he is lent it.
    accordion?: () => Accordion | undefined;
    // Something needs the loop: a request from outside the game's own events.
    wake: () => void;
    scroll?: () => Point;
}

// Half of the least a finger can aim at, in px.
const FINGER = 22;

// The talk lasts with the line, always less than its bubble (`lineTime`).
const talkTime = (text: string): number => 600 + 40 * text.length;

// The monkey as a whole: his picture (Look), his bubble (Voice) and his body's driver (Motor),
// wired to each other and to the page. What he does is the Brain's: this only gives it a body.
export class Monkey {
    readonly look: Look;
    readonly motor: MonkeyMotor;
    readonly #voice: Voice;
    readonly #options: MonkeyOptions;
    readonly #scroll: () => Point;
    readonly #unsubscribe: () => void;

    constructor(options: MonkeyOptions) {
        this.#options = options;
        this.#scroll = options.scroll ?? scrollOffset;
        const { host, world, body, events, clock, signal, viewport } = options;
        this.look = new Look(host);
        this.motor = new MonkeyMotor({
            world,
            body,
            look: this.look,
            clock,
            wake: options.wake,
            mostFlying: options.mostFlying,
            scenery: options.scenery,
            accordion: options.accordion,
        });
        this.#voice = new Voice({
            host,
            events,
            clock,
            actor: 'monkey',
            // Small, he has his head nearer his centre: the bubble comes down with it.
            anchor: (): Point => {
                const { position, size } = body();
                return {
                    x: position.x,
                    y: position.y + (MONKEY_HEIGHT / 2) * (1 - size),
                };
            },
            drop: (): number => this.look.drop,
            viewport,
        });
        // He talks while the line is up: a gesture over whatever he is doing.
        this.#unsubscribe = events.on('line.said', ({ actor, text }) => {
            if (actor === 'monkey') {
                this.motor.perform(
                    { type: 'pose', pose: 'talk', ms: talkTime(text) },
                    () => undefined,
                    'overlay',
                );
            }
        });
        if (!options.reducedMotion) {
            window.addEventListener(
                'pointermove',
                (event) => {
                    const scroll = this.#scroll();
                    this.look.lookAt({
                        x: event.clientX + scroll.x,
                        y: event.clientY + scroll.y,
                    });
                },
                { signal },
            );
        }
        // The bubble stays inside what the visitor sees.
        window.addEventListener(
            'scroll',
            () => {
                this.#voice.place();
            },
            { signal },
        );
        window.addEventListener(
            'resize',
            () => {
                this.#voice.place(true);
            },
            { signal },
        );
    }

    // What a press takes of him: the cigarette he has, or himself. A finger is too wide for the cigarette, on a
    // laptop too, whose stylesheet knows its mouse only.
    pick(
        target: EventTarget | null,
        at?: Point,
        pointerType?: string,
    ): number | undefined {
        if (pointerType !== 'touch' && this.look.offers(target)) {
            return SMOKED;
        }
        return this.#isUnder(target, at) ? MONKEY : undefined;
    }

    // Where the cigarette he has is drawn, on the page.
    get cigarette(): CigaretteView | undefined {
        const drawn = this.look.cigarette;
        const scroll = this.#scroll();
        return (
            drawn && {
                x: drawn.x + scroll.x,
                y: drawn.y + scroll.y,
                angle: drawn.angle,
            }
        );
    }

    // A press at `at` is on him. In the background he is behind the boxes of the content, which the
    // pointer meets first, even where they are empty: he is found by his place, and no smaller than a finger.
    #isUnder(target: EventTarget | null, at?: Point): boolean {
        const { away, position, size } = this.#options.body();
        return (
            this.look.contains(target) ||
            (away &&
                at !== undefined &&
                Math.abs(at.x - position.x) <=
                    Math.max(FINGER, (MONKEY_WIDTH / 2) * size) &&
                Math.abs(at.y - position.y) <=
                    Math.max(FINGER, (MONKEY_HEIGHT / 2) * size))
        );
    }

    // The Motor has requests to follow frame by frame.
    get busy(): boolean {
        return this.motor.busy;
    }

    // Once per frame, after the world's step.
    step(elapsed: number): void {
        this.motor.step(elapsed);
        const body = this.#options.body();
        this.look.place(body.position, body.angle, body.size);
        this.#voice.place();
    }

    stop(): void {
        this.#unsubscribe();
        this.#voice.stop();
        this.look.remove();
    }
}
