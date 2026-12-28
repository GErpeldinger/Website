import type { Act, Context } from '../../../brain/behaviour';
import type { Facing } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { nearest } from '../rebuild/near';
import type { Steps } from '../rebuild/show_number';
import { homeward } from '../rebuild/throw';
import { Tries } from '../rebuild/tries';

// A piece that is back in his way after this many throws, he squeezes past.
const MOST_TRIES = 2;
// He swears at the first piece, then at about one in so many.
const SWEARS_EVERY = 3;
// One throw in so many, he is too angry to aim, but never two in a row: most of the page mends.
const MISSES = 0.25;
// Home all the same, one in so many lands upside down, and one in so many crooked, by so much.
const UPSIDE_DOWN = 0.1;
const CROOKED = 0.25;
const LEAST = Math.PI / 18;
const MOST = (25 * Math.PI) / 180;
// How long he shakes his fist after a throw, in ms.
const FIST_MS = 180;

// The one he meets first.
const inTheWay = (context: Context): LoosePiece | undefined => {
    const { loosePieces = [], inHisWay = [] } = context;
    return nearest(
        loosePieces.filter(({ id }) => inHisWay.includes(id)),
        context,
    );
};

// Where a throw of his may go wrong.
const isHasty = ({
    reducedMotion,
    deviceTier,
    zeroGravity,
}: Context): boolean =>
    reducedMotion === false && deviceTier !== 'lite' && zeroGravity !== true;

// How a piece he throws home lands there, in radians: 0 for straight.
const leanOf = (roll: number): number => {
    if (roll < UPSIDE_DOWN) {
        return Math.PI;
    }
    const share = (2 * (roll - UPSIDE_DOWN)) / CROOKED;
    const way = [-1, 1][Math.floor(share)] ?? 0;
    return way * (LEAST + (MOST - LEAST) * (share % 1));
};

// He throws them home from where he stands, all of them if he had several overhead.
function* hurl(
    act: Act,
    pieces: readonly number[],
    lean: number,
    homeX?: number,
): Steps<void> {
    const context = act.context();
    const { monkeyX = 0 } = context;
    if (homeX !== undefined) {
        yield { type: 'face', direction: homeX < monkeyX ? 'left' : 'right' };
    }
    const sent = yield {
        type: 'send',
        pieces,
        path: homeward(context),
        gap: 0,
        lean,
    };
    if (sent === 'failed') {
        yield { type: 'drop' };
    }
    yield { type: 'pose', pose: 'swat', ms: FIST_MS };
}

// Into the side of the page away from his cigarette, where it is in nobody's way.
const sideFor = ({ cigarette, pageWidth = 0 }: Context): Facing =>
    cigarette && cigarette.x < pageWidth / 2 ? 'right' : 'left';

// Too angry to aim. False if it has no room there: it goes home after all.
function* plant(act: Act, piece: number): Steps<boolean> {
    const side = sideFor(act.context());
    yield { type: 'face', direction: side };
    if ((yield { type: 'plant', piece, side }) === 'failed') {
        return false;
    }
    act.say('missed', undefined, { force: true });
    yield { type: 'pose', pose: 'swat', ms: FIST_MS };
    return true;
}

// The fallen pieces he meets on the way to his cigarette, over one search.
export class Way {
    readonly #tries = new Tries();
    // How many pieces are left before he swears again.
    #silent = 0;
    #missed = false;
    // The last one the director had him put back badly was upside down.
    #upsideDown = false;

    // His hands are full, or he touches a piece on the side of his cigarette.
    isBlocked(context: Context): boolean {
        const { carrying = [] } = context;
        return carrying.length > 0 || inTheWay(context) !== undefined;
    }

    // Throws home what he has overhead, or else the piece he touches. False if he had better squeeze
    // past it.
    *clear(act: Act): Steps<boolean> {
        const context = act.context();
        const { carrying = [] } = context;
        if (carrying.length > 0) {
            yield* hurl(act, carrying, this.#lean(context));
            return true;
        }
        const piece = inTheWay(context);
        if (!piece || this.#tries.of(piece.id) >= MOST_TRIES) {
            return false;
        }
        const { id, homeX } = piece;
        this.#tries.add([id]);
        const misses = this.#misses(context);
        if (!misses) {
            this.#swear(act);
        }
        yield { type: 'mood', mood: 'cross' };
        if ((yield { type: 'carry', piece: id, pace: 'run' }) === 'done') {
            // Gravity may have gone while he took it.
            this.#missed =
                misses && isHasty(act.context()) && (yield* plant(act, id));
            if (!this.#missed) {
                yield* hurl(act, [id], this.#lean(act.context()), homeX);
            }
        }
        yield { type: 'mood', mood: 'calm' };
        return true;
    }

    #misses(context: Context): boolean {
        const { wishedMiss, roll = 1 } = context;
        const misses =
            wishedMiss === undefined
                ? !this.#missed && roll < MISSES
                : wishedMiss === 'planted';
        return misses && isHasty(context);
    }

    #lean(context: Context): number {
        const { wishedMiss, roll = 1 } = context;
        if (!isHasty(context)) {
            return 0;
        }
        if (wishedMiss === 'turned') {
            this.#upsideDown = !this.#upsideDown;
            return this.#upsideDown ? Math.PI : MOST;
        }
        return leanOf(roll);
    }

    #swear(act: Act): void {
        if (this.#silent === 0) {
            act.say('inTheWay', undefined, { force: true });
            this.#silent = SWEARS_EVERY;
        }
        this.#silent -= 1;
    }
}
