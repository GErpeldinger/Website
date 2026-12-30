import { expectTypeOf, it } from 'vitest';
// Also imported for real: Stryker looks for the tests of a changed file by what they load.
import '../../../../assets/game/events/game_events';
import type {
    ExitSide,
    GameEvents,
    PieceKind,
    Point,
    RebuildWish,
} from '../../../../assets/game/events/game_events';

// The events have no code: these are their payloads, checked by the compiler.
it('gives a payload to the events that have something to say, and none to the others', () => {
    expectTypeOf<GameEvents['item.grabbed']>().toEqualTypeOf<{
        id: number;
        kind: PieceKind;
        at: Point;
        ofName: boolean;
    }>();
    expectTypeOf<GameEvents['monkey.left']>().toEqualTypeOf<{
        side: ExitSide;
    }>();
    expectTypeOf<GameEvents['rebuild.requested']>().toEqualTypeOf<
        RebuildWish | undefined
    >();
    expectTypeOf<GameEvents['visitor.idle']>().toEqualTypeOf<undefined>();
});

it('knows no other event', () => {
    expectTypeOf<GameEvents>().not.toHaveProperty('item.unknown');
});
