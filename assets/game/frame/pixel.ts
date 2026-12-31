export interface Pixel {
    readonly change: () => void;
    readonly remove: () => void;
}

const COLORS = ['#00000003', '#00000006'] as const;

// A browser may give half the frames, or fewer, to a page where nothing changes: the probe would take it for
// a weak device. So one pixel of the page changes, too faint to be seen.
export const faintPixel = (): Pixel => {
    const pixel = document.createElement('div');
    pixel.ariaHidden = 'true';
    Object.assign(pixel.style, {
        position: 'fixed',
        top: '0',
        left: '0',
        width: '1px',
        height: '1px',
        pointerEvents: 'none',
    });
    document.body.append(pixel);
    let [next, other]: readonly [string, string] = COLORS;
    return {
        change: (): void => {
            pixel.style.background = next;
            [next, other] = [other, next];
        },
        remove: (): void => {
            pixel.remove();
        },
    };
};
