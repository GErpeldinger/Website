import { describe, expect, it, vi } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { senses } from '../../../../assets/game/monkey/senses';
import type { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { PhysicsWorld } from '../../../../assets/game/physics/world';
import type { MonkeyWorld } from '../../../../assets/game/ports/monkey_world';
import type { Accordion } from '../../../../assets/game/ports/accordion';
import type { Scenery } from '../../../../assets/game/ports/scenery';

const world = {
    monkeyFree: true,
    zeroGravity: false,
    seats: [4],
    climb: { perches: [{ x: 1, y: 2 }], isUp: true },
    allHome: (): boolean => true,
    loose: (): string[] => ['loose'],
    turned: (): string[] => ['turned'],
    inHisWay: (): number[] => [2],
    flying: [3],
    pieceHeld: true,
    cigarette: (): Point => ({ x: 5, y: 6 }),
    cigaretteState: 'dropped',
    cigaretteHeld: true,
    quarry: { isOutOfReach: false, isUp: true, lies: { x: 5, y: 6 } },
};
const body = {
    position: { x: 300, y: 660 },
    top: 624,
    scale: 1.5,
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

const told = (
    over: object = {},
    names?: string[],
    {
        onRoof = false,
        accordion,
    }: { onRoof?: boolean; accordion?: object } = {},
): object =>
    Object.assign(
        {},
        ...senses({
            scene: () => ({
                world: { ...world, ...over } as unknown as PhysicsWorld,
                monkey: body as MonkeyBody,
                bounds: { width: 1000 },
            }),
            motor: () => ({ ...motor, onRoof }) as unknown as MonkeyMotor,
            accordion: () => accordion as Accordion | undefined,
            scenery: () => names && ({ names } as unknown as Scenery),
        }).map((source) => source()),
    ) as object;

describe('what the monkey knows of the world', () => {
    it('is where he is, the pieces and his cigarette', () => {
        expect(told({}, ['bench'])).toEqual({
            pageWidth: 1000,
            pageInset: 0,
            monkeyScale: 1.5,
            monkeyX: 300,
            monkeyTop: 624,
            onFloor: true,
            grounded: true,
            hanging: false,
            nearHold: expect.any(Function) as unknown,
            upOnPage: expect.any(Function) as unknown,
            playsAt: expect.any(Function) as unknown,
            free: true,
            facing: 'left',
            zeroGravity: false,
            inBackground: false,
            seats: [4],
            perches: [{ x: 1, y: 2 }],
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
            cigaretteUp: true,
            cigaretteStill: true,
            cigarette: { x: 5, y: 6 },
        });
    });

    it('is no place to go without a background, and no cigarette on the page while he smokes it', () => {
        const knows = told({
            cigarette: () => undefined,
            cigaretteState: 'lit',
        });

        expect(knows).toMatchObject({ places: [], hasCigarette: true });
        expect(told({ allHome: () => false })).toMatchObject({ perches: [] });
        expect(knows).not.toHaveProperty('cigarette');
    });

    it('is what he could hold on to, looked for when it is asked for only', () => {
        const isNearHold = vi.fn(() => true);
        const climb = Object.defineProperty({ perches: [] }, 'isNearHold', {
            get: isNearHold,
        });
        const { nearHold } = told({ climb }) as Pick<MonkeyWorld, 'nearHold'>;
        expect(isNearHold).not.toHaveBeenCalled();
        expect(nearHold()).toBe(true);
    });

    it('is whether he is up on the page, looked for when it is asked for only', () => {
        const isUp = vi.fn(() => true);
        const climb = Object.defineProperty({ perches: [] }, 'isUp', {
            get: isUp,
        });
        const { upOnPage } = told({ climb }) as Pick<MonkeyWorld, 'upOnPage'>;
        expect(isUp).not.toHaveBeenCalled();
        expect(upOnPage()).toBe(true);
    });

    it('is that his cigarette is still moving', () => {
        expect(
            told({ quarry: { ...world.quarry, lies: undefined } }),
        ).toMatchObject({ cigaretteStill: false });
    });

    it('is a seat that is no piece, on a roof', () => {
        expect(told({}, [], { onRoof: true })).toMatchObject({ seats: [-1] });
    });

    describe('the row of cards he can play', () => {
        const seat = { x: 500, y: 200 };
        const ways = vi.fn((): object | undefined => ({ steps: [] }));
        const playsAt = (
            accordion?: object,
            allHome = true,
        ): Point | undefined => {
            const { playsAt: asked } = told(
                {
                    climb: { perches: [], isUp: true, way: ways },
                    allHome: () => allHome,
                },
                undefined,
                { accordion },
            ) as MonkeyWorld;
            return asked();
        };

        it('is where he is told, when there is a way there', () => {
            expect(playsAt({ seat })).toBe(seat);
            expect(ways).toHaveBeenLastCalledWith({ stand: seat });

            ways.mockReturnValueOnce(undefined);
            expect(playsAt({ seat })).toBeUndefined();
        });

        it('is nowhere without a row, with a visitor at it, or on a broken page', () => {
            ways.mockClear();
            expect(playsAt()).toBeUndefined();
            expect(playsAt({ seat: undefined })).toBeUndefined();
            expect(playsAt({ seat }, false)).toBeUndefined();
            expect(ways).not.toHaveBeenCalled();
        });
    });
});
