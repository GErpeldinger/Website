import type { ContextSource } from '../brain/behaviour';
import type { Point } from '../events/game_events';
import type { MonkeyMotor } from '../motor/monkey_motor';
import type { MonkeyBody } from '../physics/monkey_body';
import type { Bounds, PhysicsWorld } from '../physics/world';
import type { Accordion } from '../ports/accordion';
import type { MonkeyCigarette } from '../ports/monkey_cigarette';
import type { MonkeyPieces } from '../ports/monkey_pieces';
import type { MonkeyWorld } from '../ports/monkey_world';
import type { Scenery } from '../ports/scenery';

export interface SensesOptions {
    // Asked each time: they are built again when the page is measured again.
    scene: () => {
        world: PhysicsWorld;
        monkey: MonkeyBody;
        bounds: Omit<Bounds, 'floor'>;
    };
    motor: () => MonkeyMotor;
    scenery: () => Scenery | undefined;
    accordion: () => Accordion | undefined;
}

// What he sits on up there is no piece.
const ROOF = -1;

// What his behaviours know of the world at this moment: where he is, the pieces and his cigarette.
export const senses = ({
    scene,
    motor,
    scenery,
    accordion,
}: SensesOptions): ContextSource[] => [
    (): MonkeyWorld => {
        const { world, monkey, bounds } = scene();
        const { facing, away, onRoof, perched, seated } = motor();
        return {
            pageWidth: bounds.width,
            pageInset: bounds.inset ?? 0,
            monkeyScale: monkey.scale,
            monkeyX: monkey.position.x,
            monkeyTop: monkey.top,
            onFloor: monkey.onFloor,
            grounded: monkey.grounded,
            hanging: monkey.hanging,
            nearHold: () => world.climb.isNearHold,
            upOnPage: () => world.climb.isUp,
            playsAt: (): Point | undefined => {
                const seat = world.allHome() ? accordion()?.seat : undefined;
                return seat && world.climb.way({ stand: seat }) && seat;
            },
            free: world.monkeyFree,
            facing,
            zeroGravity: world.zeroGravity,
            inBackground: away,
            seats: onRoof ? [ROOF] : world.seats,
            // Worked out again after each change: not for each piece a bomb frees.
            perches: world.allHome() ? world.climb.perches : [],
            perched,
            seated,
            places: scenery()?.names ?? [],
        };
    },
    (): MonkeyPieces => {
        const { world } = scene();
        return {
            loosePieces: world.loose(),
            turnedPieces: world.turned(),
            inHisWay: world.inHisWay(),
            flyingPieces: world.flying,
            pieceHeld: world.pieceHeld,
            carrying: motor().carrying,
        };
    },
    (): MonkeyCigarette => {
        const { world } = scene();
        const cigarette = world.cigarette();
        return {
            hasCigarette: world.cigaretteState === 'lit',
            cigaretteHeld: world.cigaretteHeld,
            cigaretteOutOfReach: world.quarry.isOutOfReach,
            cigaretteUp: world.quarry.isUp,
            cigaretteStill: world.quarry.lies !== undefined,
            ...(cigarette && { cigarette }),
        };
    },
];
