import { expectTypeOf, it } from 'vitest';
import type { numbers } from '../../../../../../assets/game/activities/monkey/rebuild/numbers';
// Also imported for real: Stryker looks for the tests of a changed file by what they load.
import '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type {
    Offer,
    ShowNumber,
    Steps,
} from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type { Step } from '../../../../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../../../../assets/game/ports/monkey';
import type { Outcome } from '../../../../../../assets/game/ports/motor';

// A number has no code of its own: this is its contract, checked by the compiler.
it('is what each of the numbers is: an offer for these pieces now, or nothing', () => {
    expectTypeOf<ReturnType<ShowNumber>>().toEqualTypeOf<Offer | undefined>();
    expectTypeOf<
        (typeof numbers)[keyof typeof numbers]
    >().toEqualTypeOf<ShowNumber>();
});

it('is steps that hear how each request ended, and give how many pieces it saw to', () => {
    expectTypeOf<ReturnType<Offer['run']>>().toEqualTypeOf<Steps<number>>();
    expectTypeOf<Steps<number>>().toEqualTypeOf<
        Generator<Step<MonkeyRequest>, number, Outcome>
    >();
});
