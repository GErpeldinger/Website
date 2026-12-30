import { focalOf, type Page, type View } from './view';

// How far from the eye the page's road is in the scene, in metres, and how tall the monkey is there.
export const ROAD = 7.9;
export const TALL = 0.67;
// He is never smaller than this on the page, in px: the size he is drawn at, which all of his lengths are
// written for.
const LEAST = 72;

// How many px of the page one of his own is: he is as tall on the road as in the scene behind it.
export const scaleOn = (page: Page): number =>
    Math.max(1, (TALL * focalOf(page)) / ROAD / LEAST);

// What he looks at, in his own px.
export const inHisOwn = (view: View, scale: number): View => ({
    ...view,
    width: view.width / scale,
    center: view.center / scale,
    horizon: view.horizon / scale,
    focal: view.focal / scale,
});
