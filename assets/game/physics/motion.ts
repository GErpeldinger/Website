import { Body } from 'matter-js';
import type { Point } from '../events/game_events';

export const capSpeed = ({ x, y }: Point, max: number): Point => {
    const scale = Math.min(1, max / Math.hypot(x, y));
    return { x: x * scale, y: y * scale };
};

export const limitSpeed = (body: Body, max: number): void => {
    if (body.speed > max) {
        Body.setVelocity(body, capSpeed(body.velocity, max));
    }
};

// Makes a body static, its speed and spin gone. Matter also keeps the rest of its last push out of
// an overlap (its types leave the field out), and would go on moving even a static body by it.
export const freeze = (body: Body): void => {
    Body.setStatic(body, true);
    const { positionImpulse } = body as Body & { positionImpulse: Point };
    positionImpulse.x = 0;
    positionImpulse.y = 0;
};

export const FULL_TURN = 2 * Math.PI;

// How far from upright an angle is, by the shortest way: -π to π, whole turns taken off.
export const tilt = (angle: number): number =>
    angle - Math.round(angle / FULL_TURN) * FULL_TURN;

// A blast's push: along (nx, ny), a little upward, with a random spin. `strength` is 0 to 1.
export const kick = (
    body: Body,
    nx: number,
    ny: number,
    strength: number,
    random: () => number,
): void => {
    const power = 7 + 24 * strength;
    Body.setVelocity(body, {
        x: body.velocity.x + nx * power,
        y: body.velocity.y + ny * power - 4 * strength,
    });
    Body.setAngularVelocity(
        body,
        body.angularVelocity + (random() - 0.5) * 0.5 * (0.3 + strength),
    );
};
