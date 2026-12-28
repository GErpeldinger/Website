import type { Point } from '../events/game_events';
import type { DeliveryPath } from '../ports/monkey';
import { arcHeight, arcTime } from './arc';
import { hopAt, hopTime } from './hop';
import { FULL_TURN, tilt } from './motion';
import { rollAt, rollTime, rollTurns } from './roll';

// Where a piece is and how it leans.
export interface Spot extends Point {
    angle: number;
}

export interface Delivery {
    from: Spot;
    home: Point;
    // How it leans once there: upright when not said.
    lean?: number;
    // A dart is thrown hard, into a side of the page.
    path: DeliveryPath | 'dart';
    // Half its height: how much it turns as it rolls.
    radius: number;
    // The y of what it stands on: it gets up from there before it hops.
    foot: number;
}

// Speeds in px per ms, and the least and most a flight lasts, in ms.
const DART = { speed: 1.5, least: 200, most: 800 };
const DISC = { speed: 0.84, least: 350, most: 900 };
const STRAIGHT = { speed: 0.6, least: 400, most: 1500 };
// How far a disc curves up from the straight line, for each px it covers.
const CURVE = 0.12;
// Whole turns on the way, on top of the way back upright.
const TURNS: Readonly<Record<Exclude<Delivery['path'], 'roll'>, number>> = {
    arc: 1,
    disc: 2,
    straight: 0,
    dart: 1,
    hop: 0,
};

const tripOf = ({
    from,
    home,
    foot,
    radius,
}: Delivery): Parameters<typeof hopTime>[0] => ({
    from,
    home,
    stood: foot - radius,
});

const distance = ({ from, home }: Delivery): number =>
    Math.hypot(home.x - from.x, home.y - from.y);

const cruise = (length: number, { speed, least, most }: typeof DISC): number =>
    Math.max(least, Math.min(most, length / speed));

// How long it is on its way, in ms.
export const deliveryTime = (delivery: Delivery): number => {
    const { from, home, path } = delivery;
    switch (path) {
        case 'arc':
            return arcTime(from.y, home.y);
        case 'roll':
            return rollTime(from, home);
        case 'hop':
            return hopTime(tripOf(delivery));
        case 'disc':
            return cruise(distance(delivery), DISC);
        case 'dart':
            return cruise(distance(delivery), DART);
        case 'straight':
            return cruise(distance(delivery), STRAIGHT);
    }
};

// How much of the way across it has gone `ms` after it left, its y, and how far it is upright, which is
// the same unless said. `part` is that of its time.
const progress = (
    delivery: Delivery,
    ms: number,
    part: number,
): { part: number; y: number; upright?: number } => {
    const { from, home, path } = delivery;
    const line = from.y + (home.y - from.y) * part;
    switch (path) {
        case 'arc':
            return { part, y: arcHeight(from.y, home.y, ms) };
        case 'roll':
            return rollAt(from, home, ms);
        case 'hop':
            return hopAt(tripOf(delivery), ms);
        case 'disc':
            return {
                part,
                y: line - Math.sin(part * Math.PI) * CURVE * distance(delivery),
            };
        case 'dart':
        case 'straight':
            return { part, y: line };
    }
};

// Where it is `ms` after it left: at home, exactly, from the end of its flight on. It spins the
// way it goes, and takes the short way back upright.
export const deliveredAt = (delivery: Delivery, ms: number): Spot => {
    const { from, home, lean: end = 0, path, radius } = delivery;
    const time = ms / deliveryTime(delivery);
    if (time >= 1) {
        return { ...home, angle: end };
    }
    const { part, y, upright = part } = progress(delivery, ms, time);
    const across = home.x - from.x;
    const spin = across < 0 ? -1 : 1;
    const lean = tilt(from.angle);
    const turns =
        path === 'roll'
            ? rollTurns(Math.abs(across), radius, spin * lean)
            : TURNS[path];
    return {
        x: from.x + across * part,
        y,
        angle:
            (lean - spin * turns * FULL_TURN) * (1 - upright) + end * upright,
    };
};
