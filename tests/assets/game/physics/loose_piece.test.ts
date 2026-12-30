import { expect, it } from 'vitest';
import type { LoosePiece } from '../../../../assets/game/ports/monkey_pieces';
import { loosen, setup, spec, type Harness } from './world_fixture';

const only = ({ world }: Harness): LoosePiece | undefined => world.loose()[0];

it('says where a loose piece is, what it is, and whether it lies still', () => {
    const harness = setup({
        specs: [spec(1, 500, 300, { kind: 'letter', ofName: true })],
    });
    loosen(harness.world, 1);
    harness.advance(10);
    expect(only(harness)).toMatchObject({
        id: 1,
        homeX: 500,
        letter: true,
        ofName: true,
        onFloor: false,
        calm: false,
    });
    // Its corners are round.
    expect(only(harness)?.area).toBeCloseTo(3941, 0);

    harness.advance(200);
    expect(only(harness)).toMatchObject({ onFloor: true, calm: true });
});

it('never calls a planted one calm: it hangs in the air', () => {
    const harness = setup();
    loosen(harness.world, 1);
    harness.world.take(1);
    harness.world.plant(1, 1);
    harness.advance(200);
    expect(only(harness)).toMatchObject({ onFloor: false, calm: false });
});
