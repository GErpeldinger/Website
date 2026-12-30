import type { Point } from '../events/game_events';
import type { Drawn, Outline } from './holds';

// The monkey plans his ways, takes his holds and sits down in his own px, as if the page were smaller around him:
// one of them is `scale` px of the page.

export const own = ({ x, y }: Point, scale: number): Point => ({
    x: x / scale,
    y: y / scale,
});

export const onPage = ({ x, y }: Point, scale: number): Point => ({
    x: x * scale,
    y: y * scale,
});

const outlineOf = (
    { angle, bounds: { min, max }, position, vertices }: Outline,
    scale: number,
): Outline => ({
    angle,
    bounds: { min: own(min, scale), max: own(max, scale) },
    position: own(position, scale),
    vertices: vertices.map((corner) => own(corner, scale)),
});

export type OwnPiece = Drawn & { readonly id: number };

// A piece as he sees it, and nothing else of it.
export const ownPiece = (
    { id, traits, body, width, ink }: OwnPiece,
    scale: number,
): OwnPiece => ({
    id,
    traits,
    body: outlineOf(body, scale),
    width: width / scale,
    ...(ink && { ink: { top: ink.top / scale, bottom: ink.bottom / scale } }),
});
