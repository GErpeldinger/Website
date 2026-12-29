import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { senses } from '../../../../assets/game/monkey/senses';
import type { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { PhysicsWorld } from '../../../../assets/game/physics/world';
import type { Scenery } from '../../../../assets/game/ports/scenery';

const world = {
    monkeyFree: true,
    zeroGravity: false,
    seats: [4],
    loose: (): string[] => ['loose'],
    turned: (): string[] => ['turned'],
    inHisWay: (): number[] => [2],
    flying: [3],
    pieceHeld: true,
    cigarette: (): Point => ({ x: 5, y: 6 }),
    cigaretteState: 'dropped',
    cigaretteHeld: true,
    cigaretteOutOfReach: false,
};
const body = {
    position: { x: 300, y: 660 },
    top: 624,
    onFloor: true,
    grounded: true,
    hanging: false,
};
const motor = {
    facing: 'left',
    away: false,
    perched: true,
    seated: false,
    carrying: [7],
};

const told = (over: object = {}, names?: string[]): object =>
    Object.assign(
        {},
        ...senses({
            scene: () => ({
                world: { ...world, ...over } as unknown as PhysicsWorld,
                monkey: body as MonkeyBody,
                bounds: { width: 1000 },
            }),
            motor: () => motor as unknown as MonkeyMotor,
            scenery: () => names && ({ names } as unknown as Scenery),
        }).map((source) => source()),
    ) as object;

describe('what the monkey knows of the world', () => {
    it('is where he is, the pieces and his cigarette', () => {
        expect(told({}, ['bench'])).toEqual({
            pageWidth: 1000,
            pageInset: 0,
            monkeyX: 300,
            monkeyTop: 624,
            onFloor: true,
            grounded: true,
            hanging: false,
            free: true,
            facing: 'left',
            zeroGravity: false,
            inBackground: false,
            seats: [4],
            perched: true,
            seated: false,
            places: ['bench'],
            loosePieces: ['loose'],
            turnedPieces: ['turned'],
            inHisWay: [2],
            flyingPieces: [3],
            pieceHeld: true,
            carrying: [7],
            hasCigarette: false,
            cigaretteHeld: true,
            cigaretteOutOfReach: false,
            cigarette: { x: 5, y: 6 },
        });
    });

    it('is no place to go without a background, and no cigarette on the page while he smokes it', () => {
        const knows = told({
            cigarette: () => undefined,
            cigaretteState: 'lit',
        });

        expect(knows).toMatchObject({ places: [], hasCigarette: true });
        expect(knows).not.toHaveProperty('cigarette');
    });
});
