import '../../styles/blocks/planes.css';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, PlaneKind, Point } from '../events/game_events';
import { stopAll } from '../ports/listening';
import traffic from './air_traffic.json';
import type { Flight, OpenSky, Range, Turn } from './flight';

export interface PlanesOptions {
    // The slot of the sky they fly in: a page without one has none.
    air: HTMLElement | null;
    sky: () => OpenSky;
    events: EventBus<GameEvents>;
    clock: ClockView;
    random: () => number;
    // None flies: under reduced motion.
    still: boolean;
}

const px = ({ x, y }: Point): string => `${x.toFixed(1)}px ${y.toFixed(1)}px`;

// A plane at the start of its way. The browser moves it (`planes.css`): the loop has nothing to draw.
export const draw = (
    name: string,
    art: string,
    { size, from, to, course, ms }: Flight,
): HTMLElement => {
    const element = document.createElement('div');
    element.className = name;
    element.innerHTML = art;
    const { style } = element;
    style.setProperty('--size', `${size.toFixed(1)}px`);
    style.setProperty('--from', px(from));
    style.setProperty('--to', px(to));
    style.setProperty('--course', `${course.toFixed(2)}deg`);
    style.animationDuration = `${ms.toFixed(0)}ms`;
    return element;
};

// Launches the planes of one kind: the page's own, one after the other on game time, and those the
// director sends. One that may not fly when it is due doesn't, and the next waits its turn. A hidden
// tab owes nothing when it is seen again. Returns what ends it.
export const fly = (
    {
        events,
        clock,
        random,
    }: Pick<PlanesOptions, 'events' | 'clock' | 'random'>,
    kind: PlaneKind,
    launch: (turn: Turn) => void,
    may = (): boolean => true,
): (() => void) => {
    const { first, every } = traffic[kind];
    const seed = random();
    let turn = 0;
    let cancel: () => void;
    const next = (): void => {
        if (may()) {
            launch({ seed, turn });
            turn++;
        }
    };
    const wait = ({ least, most }: Range): void => {
        cancel = clock.after(least + random() * (most - least), () => {
            wait(every);
            next();
        });
    };
    wait(first);
    return stopAll([
        (): void => {
            cancel();
        },
        events.on('plane.wished', (wish) => {
            if (wish.kind !== kind) {
                return;
            }
            if (wish.seed === undefined || wish.turn === undefined) {
                next();
            } else if (may()) {
                launch({ seed: wish.seed, turn: wish.turn });
            }
        }),
    ]);
};
