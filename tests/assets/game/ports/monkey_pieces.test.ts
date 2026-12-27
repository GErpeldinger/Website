import { expect, it } from 'vitest';
import {
    monkeyPieces,
    type LoosePiece,
} from '../../../../assets/game/ports/monkey_pieces';

it('reads the broken pieces and what he holds each time it is asked', () => {
    const first = {
        id: 1,
        x: 10,
        homeX: 90,
        light: true,
        heavy: false,
        area: 90,
        round: false,
        onFloor: false,
    };
    const second = {
        id: 2,
        x: 20,
        homeX: 20,
        light: false,
        heavy: true,
        area: 900,
        round: false,
        onFloor: false,
    };
    const world: {
        loose: LoosePiece[];
        flying: number[];
        held: boolean;
        carrying: number[];
    } = { loose: [first], flying: [], held: false, carrying: [] };
    const source = monkeyPieces(() => world);

    expect(source()).toStrictEqual({
        loosePieces: [first],
        flyingPieces: [],
        pieceHeld: false,
        carrying: [],
    });

    world.loose.push(second);
    world.flying.push(3);
    world.held = true;
    world.carrying.push(0, 4);
    expect(source()).toStrictEqual({
        loosePieces: [first, second],
        flyingPieces: [3],
        pieceHeld: true,
        carrying: [0, 4],
    });
});
