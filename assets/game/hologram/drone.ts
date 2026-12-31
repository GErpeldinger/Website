import type { View } from '../projection/view';
import art from './drone.svg?raw';

// How far the drone leans as it sways, in degrees for each pixel.
const LEAN = 0.4;

// The still body of the drone.
export const drawDrone = (): SVGSVGElement => {
    const template = document.createElement('template');
    template.innerHTML = art;
    return template.content.firstElementChild as SVGSVGElement;
};

// Where the page has it, swayed by so much. It leans the way it goes.
export const placeDrone = (
    { style }: SVGSVGElement,
    { drone: { x, y, size } }: View,
    sway: Readonly<{ x: number; y: number }>,
): void => {
    style.width = `${String(size)}px`;
    const left = x - size / 2 + sway.x;
    const top = y - size * 0.3 + sway.y;
    style.transform = `translate(${String(left)}px, ${String(top)}px) rotate(${String(sway.x * LEAN)}deg)`;
};
