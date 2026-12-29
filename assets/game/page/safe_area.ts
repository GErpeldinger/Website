// What a notch or a rounded corner covers of the page's sides, in CSS pixels: tokens.css has it from
// the browser.
export const safeSides = (): { left: number; right: number } => {
    const style = getComputedStyle(document.documentElement);
    const read = (side: string): number =>
        parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
    return { left: read('left'), right: read('right') };
};
