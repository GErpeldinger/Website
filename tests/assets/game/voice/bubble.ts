import { select } from '../dom';

// The bubble drawn in `host`, 100 px wide and 30 px high: happy-dom lays nothing out. Call it once
// before the first line arrives, which measures it.
export const bubbleIn = (host: HTMLElement): HTMLElement => {
    const bubble = select('.bubble', host);
    for (const [name, value] of [
        ['offsetWidth', 100],
        ['offsetHeight', 30],
    ] as const) {
        Object.defineProperty(bubble, name, { value, configurable: true });
    }
    return bubble;
};
