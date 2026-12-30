// The end of a transform, for what is drawn `size` times as big as its art.
export const scaling = (size: number): string =>
    size === 1 ? '' : ` scale(${size.toFixed(3)})`;
