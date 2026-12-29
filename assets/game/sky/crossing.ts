import '../../styles/blocks/planes.css';
import type { ClockView } from '../clock/clock';
import type { Point } from '../events/game_events';
import type { Flight } from './flight';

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

interface Range {
    least: number;
    most: number;
}

// Calls `act` after a first wait, then again and again, on game time: a hidden tab owes nothing when it
// is seen again. Returns what ends it.
export const nowAndThen = (
    clock: ClockView,
    random: () => number,
    { first, every }: { first: Range; every: Range },
    act: () => void,
): (() => void) => {
    let cancel: () => void;
    const wait = ({ least, most }: Range): void => {
        cancel = clock.after(least + random() * (most - least), () => {
            wait(every);
            act();
        });
    };
    wait(first);
    return () => {
        cancel();
    };
};
