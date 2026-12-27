import type { Point } from '../events/game_events';
import type { DeliveryPath } from '../ports/monkey';
import { FULL_TURN, tilt } from './motion';

// Where a piece is and how it leans.
export interface Spot extends Point {
    angle: number;
}

export interface Delivery {
    from: Spot;
    home: Point;
    path: DeliveryPath;
}

// In px per ms²: 1.5 times the page's, so that a piece has weight and nobody waits for it.
const GRAVITY = 0.0015;
// An arc goes this far over the higher of its two ends.
const CLEARANCE = 40;
// Speeds in px per ms, and the least and most a flight lasts, in ms.
const DISC = { speed: 0.84, least: 350, most: 900 };
const STRAIGHT = { speed: 0.6, least: 400, most: 1500 };
// How far a disc curves up from the straight line, for each px it covers.
const CURVE = 0.12;
// Whole turns on the way, on top of the way back upright.
const TURNS: Readonly<Record<DeliveryPath, number>> = {
    arc: 1,
    disc: 2,
    straight: 0,
};

const distance = ({ from, home }: Delivery): number =>
    Math.hypot(home.x - from.x, home.y - from.y);

const apex = ({ from, home }: Delivery): number =>
    Math.min(from.y, home.y) - CLEARANCE;

const fallTime = (height: number): number => Math.sqrt((2 * height) / GRAVITY);

const cruise = (length: number, { speed, least, most }: typeof DISC): number =>
    Math.max(least, Math.min(most, length / speed));

// How long it is in the air, in ms.
export const deliveryTime = (delivery: Delivery): number => {
    const { from, home, path } = delivery;
    switch (path) {
        case 'arc': {
            const top = apex(delivery);
            return fallTime(from.y - top) + fallTime(home.y - top);
        }
        case 'disc':
            return cruise(distance(delivery), DISC);
        case 'straight':
            return cruise(distance(delivery), STRAIGHT);
    }
};

const heightAt = (delivery: Delivery, ms: number, part: number): number => {
    const { from, home, path } = delivery;
    if (path === 'arc') {
        const top = apex(delivery);
        const sinceTop = ms - fallTime(from.y - top);
        return top + (GRAVITY * sinceTop * sinceTop) / 2;
    }
    const line = from.y + (home.y - from.y) * part;
    return path === 'disc'
        ? line - Math.sin(part * Math.PI) * CURVE * distance(delivery)
        : line;
};

// Where it is `ms` after it left: at home and upright, exactly, from the end of its flight on. It
// spins the way it goes, and takes the short way back upright.
export const deliveredAt = (delivery: Delivery, ms: number): Spot => {
    const { from, home, path } = delivery;
    const part = ms / deliveryTime(delivery);
    if (part >= 1) {
        return { ...home, angle: 0 };
    }
    const spin = home.x < from.x ? -1 : 1;
    return {
        x: from.x + (home.x - from.x) * part,
        y: heightAt(delivery, ms, part),
        angle: (tilt(from.angle) - spin * TURNS[path] * FULL_TURN) * (1 - part),
    };
};
