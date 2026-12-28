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

// He throws them home from where he stands, all of them if he had several overhead.
function* hurl(
    act: Act,
    pieces: readonly number[],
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
            yield* hurl(act, carrying);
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
            this.#missed = misses && (yield* plant(act, id));
            if (!this.#missed) {
                yield* hurl(act, [id], homeX);
            }
        }
        yield { type: 'mood', mood: 'calm' };
        return true;
    }

    #misses({
        missesAll,
        roll = 1,
        reducedMotion,
        deviceTier,
        zeroGravity,
    }: Context): boolean {
        return (
            reducedMotion === false &&
            deviceTier !== 'lite' &&
            zeroGravity !== true &&
            (missesAll === true || (!this.#missed && roll < MISSES))
        );
    }

    #swear(act: Act): void {
        if (this.#silent === 0) {
            act.say('inTheWay', undefined, { force: true });
            this.#silent = SWEARS_EVERY;
        }
        this.#silent -= 1;
    }
}
