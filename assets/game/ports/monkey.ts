import type { CigaretteLoss, ExitSide, Point } from '../events/game_events';
import type { RestPose } from './scenery';

// How the monkey looks, written by the Motor onto the art (`look`) as data attributes. `carry`,
// `strain`, `drag`, `tumble`, `fly`, `hang`, `climb`, `pullup` and `shin` follow the body, and `sit` the place he
// rests at; a behaviour chooses the others. Walking is not a pose: it is the legs, whatever the upper body does.
export type Pose =
    | 'stand'
    | 'smoke'
    | 'talk'
    | 'light'
    | 'transform'
    | 'flick'
    | 'frame'
    | 'dust'
    | 'bow'
    | 'kick'
    | 'impatient'
    | 'swat'
    | 'whistle'
    | 'gaze'
    // His fingers open.
    | 'slip'
    // Seated on the edge of what he stands on.
    | 'perch'
    | 'carry'
    | 'strain'
    | 'drag'
    | 'tumble'
    | 'fly'
    | 'hang'
    // From one hold to the next, and over an edge.
    | 'climb'
    | 'pullup'
    // The same up a drain pipe, seen from behind.
    | 'shin'
    | RestPose;
export type ChosenPose = Exclude<
    Pose,
    | 'carry'
    | 'strain'
    | 'drag'
    | 'tumble'
    | 'fly'
    | 'hang'
    | 'climb'
    | 'pullup'
    | 'shin'
    | RestPose
>;
export type Mood = 'calm' | 'scared' | 'cross' | 'proud' | 'burnt';
// Which overlay mood shows when several are up: the highest rank, and the last pushed among
// equals. Burnt outranks the rest, since the soot is on him whatever else he feels.
export const MOOD_RANK: Readonly<Record<Mood, number>> = {
    calm: 0,
    scared: 0,
    cross: 0,
    proud: 0,
    burnt: 1,
};
export type Facing = 'left' | 'right';
export type Pace = 'walk' | 'run' | 'chase';
// How the cigarette in his mouth looks: lit (nothing to say), none while it lies on the page, or
// not lit yet.
export type CigaretteLook = 'lit' | 'lost' | 'unlit';
// How it is with his hands and the edges of the page: looking for one, on it, or how it last ended.
export type HangState = 'reaching' | 'hanging' | 'done' | 'failed';

// He cannot stand nearer a wall than this (half his width): a target nearer is clamped to it.
export const WALL_MARGIN = 20;

// How a piece sent home gets there: thrown up and falling into place, flat and spinning like a
// frisbee, pushed straight in zero gravity, rolling along the floor and hopping up at the end, or
// getting up and hopping all the way.
export type DeliveryPath = 'arc' | 'disc' | 'straight' | 'roll' | 'hop';

// How he puts pieces in the wrong place: each in the other's, or in its own but tilted.
export type Misplaced = 'swapped' | 'crooked';

// Where he can be sent: a point of the road, on his feet up on the page where he covers nothing (at a point, or
// at the nearest such place; `by` is the way onto a roof he has to take), or where he takes the cigarette he
// dropped, by his hands or on his feet.
export type Destination =
    { x: number } | { rest: Point | 'near'; by?: string } | 'cigarette';

// What the monkey's body can be asked to do (docs/architecture.md, The monkey). A request with
// `ms` lasts that long and then gives the pose or mood back. On the overlay layer, `pose` and
// `mood` need `ms`: an overlay must end, or the reflex that asked would wait for ever.
// In the background (`visit`), what moves him or needs his feet on the ground first brings him back to
// the road, at the pace of the request, or at a run.
export type MonkeyRequest =
    // Goes somewhere by whatever way there is, on foot or from hold to hold. `failed` with none, when he is
    // held up, taken, or loses his hold: `go.failed` says why.
    // `through` lets him past the loose pieces. `wary`, it is also `done` as soon as the visitor
    // takes him, his cigarette changes hands or, while that lies, he touches a loose piece on its side, or
    // is up there with it: at arm's length, or going away from it.
    // `stays`: towards a point of the road, he goes no further than the end of what he stands on.
    | {
          type: 'go';
          to: Destination;
          pace?: Pace;
          through?: boolean;
          wary?: true;
          stays?: true;
      }
    // Leaves what he stands on and hangs from the first edge his hands pass, for `ms`, then drops.
    // `failed` if he lands before there is one, or if he doesn't let go of it by himself.
    | { type: 'hang'; ms: number }
    // Walks off the road into the background, to a place its scenery names (`places`), and rests there
    // until another request moves him. `failed` if there is none (any more), or if he is taken on the way.
    | { type: 'visit'; place: string; pace?: Pace }
    | { type: 'face'; direction: Facing }
    // Stops walking and stays still, upright on his feet; ends once he is.
    | { type: 'stand' }
    // Stops where he is, at once.
    | { type: 'stop' }
    | { type: 'pose'; pose: ChosenPose; ms?: number }
    | { type: 'mood'; mood: Mood; ms?: number }
    // His head turns up to a point of the page, or comes back without one, over what he does with the
    // rest of him. An overlay only, and it shows while he stands or sits.
    | { type: 'watch'; at?: Point; ms: number }
    // Scared, he ducks where he is, his hands on his ears: an overlay too, on his feet or seated.
    | { type: 'duck'; ms: number }
    // Walks to a loose piece and lifts it overhead; `failed` if it is pinned, held or carried.
    | { type: 'carry'; piece: number; pace?: Pace }
    // Runs past loose pieces and takes each on the way, into a stack over his head; ends once all
    // are up there. `failed` if he got none, or if something spilled them.
    | { type: 'scoop'; pieces: readonly number[]; pace?: Pace }
    // Walks, carrying, to the piece's home and puts it back there. It answers `done`, his hands
    // free, before the piece is restored and `item.restored` is heard: it is still taken then.
    | { type: 'place'; piece: number; pace?: Pace }
    // Walks to a loose piece, lifts its near edge `lifts` times by `angle` radians in `ms`, and lets it
    // fall back. Cut short, it falls from where it is.
    | {
          type: 'strain';
          piece: number;
          lifts: number;
          angle: number;
          ms: number;
          pace?: Pace;
      }
    // Runs to a loose piece and pulls it along the floor at `pace` until it is under its home: it is
    // then in his hands, for `place`. Cut short, it stays where it is.
    | { type: 'drag'; piece: number; pace?: Pace }
    // Sends pieces home, `gap` ms apart, each flying there by itself: those in his hands, or loose
    // ones from where they lie. `done` once the last has left, not landed; `failed` if none could.
    // `held`: only those still in his hands, and it is over once none is. `lean`: how they end at home,
    // in radians, badly put.
    | {
          type: 'send';
          pieces: readonly number[];
          path: DeliveryPath;
          gap: number;
          lean?: number;
          held?: true;
      }
    // Sends pieces in his hands home the wrong way, `gap` ms apart. `done` once they are all there,
    // `failed` if one is not. Each then goes home by itself after a while, or as soon as it is sent.
    | {
          type: 'misplace';
          pieces: readonly number[];
          how: Misplaced;
          gap: number;
      }
    // Throws the piece in his hands into that side of the page, where it stays planted, over his head.
    // `failed` if he does not hold it or it has no room there.
    | { type: 'plant'; piece: number; side: Facing }
    // Runs past loose pieces and kicks each home on the way. `done` once the last kick is over, not
    // when they land; `failed` if none left.
    | {
          type: 'kick';
          pieces: readonly number[];
          path: DeliveryPath;
          pace?: Pace;
      }
    // Lets what he carries fall.
    | { type: 'drop' }
    // What he carries comes apart over his head for `ms`, then falls on both sides of him; `failed` if
    // he carries nothing.
    | { type: 'topple'; ms: number }
    // Puts him back in the page after he left it by `from`: just under the top for the top, on the
    // floor just inside the edge for a side. Answers `done` at once; he falls or floats from there.
    | { type: 'enter'; from: ExitSide }
    // The cigarette falls from his mouth; `failed` if he has none lit. It also overlays: it is
    // instant, with nothing to end, so a reflex may ask it.
    | { type: 'lose'; cause: CigaretteLoss }
    // Jumps, at this speed in pixels per step, and ends once he is back on his feet; `failed` if
    // he is not on them to begin with, or if gravity goes on the way. With a `reach`, it ends in the
    // air as soon as the cigarette he dropped is within that many px of the top of his head;
    // with `top`, as soon as he goes no higher.
    | { type: 'jump'; vx: number; vy: number; reach?: number; top?: true }
    // Flies at the cigarette he dropped, in the visitor's hand or not, until he is upon it; `failed`
    // if there is none (any more), or if a blast throws him.
    | { type: 'fly' }
    // Takes the cigarette he dropped, which was where he stands: it is in his mouth, not lit.
    // `failed` if none lies.
    | { type: 'pickup' }
    // Gives up on the one he dropped: it is gone, a fresh one is in his mouth, not lit.
    | { type: 'discard' }
    // Lights the cigarette in his mouth (with the pose `light`, which draws it).
    | { type: 'relight' };

export type MonkeyRequestType = MonkeyRequest['type'];
