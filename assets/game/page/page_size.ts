import type { Page } from '../projection/view';
import { safeSides } from './safe_area';

// The page as the scene behind it is framed in it: the size of `scene`, which fills it, and where its road is.
export const pageSize = (
    { offsetWidth: width, offsetHeight: height }: HTMLElement,
    { offsetTop }: HTMLElement,
    isLow: boolean,
): Page => ({
    width,
    height,
    ground: offsetTop,
    low: isLow ? safeSides() : undefined,
});
