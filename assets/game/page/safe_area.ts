// What a notch or a rounded corner covers of the page's sides, in CSS pixels: tokens.css has it from
// the browser.
export const safeSides = (): { left: number; right: number } => {
    const style = getComputedStyle(document.documentElement);
    const read = (side: string): number =>
        parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
    return { left: read('left'), right: read('right') };
};

// Calls back when a notch covers more or less of a side, whenever the browser says so, until the function it
// returns is called. A phone turned over keeps its size: only a box made of both sides changes then.
export const watchSides = (onMoved: () => void): (() => void) => {
    const gauge = document.createElement('div');
    Object.assign(gauge.style, {
        position: 'fixed',
        visibility: 'hidden',
        width: 'var(--safe-left)',
        height: 'var(--safe-right)',
    });
    document.body.append(gauge);
    const sizes = new ResizeObserver(onMoved);
    sizes.observe(gauge);
    return (): void => {
        sizes.disconnect();
        gauge.remove();
    };
};
