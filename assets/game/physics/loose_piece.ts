import type { LoosePiece } from '../ports/monkey_pieces';
import type { Piece } from './pieces';
import { isCalm, isOnFloor } from './rules';

// At rest on something: a planted one hangs in the air.
export const liesStill = ({
    planted,
    body,
}: Pick<Piece, 'planted' | 'body'>): boolean =>
    !planted && isCalm(body.speed, body.angularSpeed);

// A loose piece as the monkey knows it, on a page whose floor is there.
export const asLoose = (piece: Piece, floor: number): LoosePiece => {
    const { id, kind, ofName, body, home, traits } = piece;
    return {
        id,
        x: body.position.x,
        homeX: home.x,
        letter: kind === 'letter',
        ofName,
        light: traits.weight === 'light',
        heavy: traits.weight === 'heavy',
        area: body.area,
        round: traits.round,
        onFloor: isOnFloor(body.bounds.max.y, floor),
        calm: liesStill(piece),
    };
};
