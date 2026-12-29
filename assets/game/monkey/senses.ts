import type { ContextSource } from '../brain/behaviour';
import type { MonkeyMotor } from '../motor/monkey_motor';
import type { MonkeyBody } from '../physics/monkey_body';
import type { Bounds, PhysicsWorld } from '../physics/world';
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
}

// What his behaviours know of the world at this moment: where he is, the pieces and his cigarette.
export const senses = ({
    scene,
    motor,
    scenery,
}: SensesOptions): ContextSource[] => [
    (): MonkeyWorld => {
        const { world, monkey, bounds } = scene();
        const { facing, away, perched, seated } = motor();
        return {
            pageWidth: bounds.width,
            pageInset: bounds.inset ?? 0,
            monkeyX: monkey.position.x,
            monkeyTop: monkey.top,
            onFloor: monkey.onFloor,
            grounded: monkey.grounded,
            hanging: monkey.hanging,
            free: world.monkeyFree,
            facing,
            zeroGravity: world.zeroGravity,
            inBackground: away,
            seats: world.seats,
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
            cigaretteOutOfReach: world.cigaretteOutOfReach,
            ...(cigarette && { cigarette }),
        };
    },
];
