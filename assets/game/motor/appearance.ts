import type { Point } from '../events/game_events';
import { SEATED, turned, type Load } from '../look/load';
import type { Appearance } from '../look/look';
import { own, type CigaretteState, type Climbing } from '../physics/world';
import type {
    ChosenPose,
    CigaretteLook,
    Facing,
    Mood,
    Pace,
    Pose,
} from '../ports/monkey';
import type { Grasped } from './hands';
import type { Outing } from './outing';
import type { Overlay } from './overlays';

const CIGARETTE_LOOKS: Record<CigaretteState, CigaretteLook> = {
    lit: 'lit',
    lying: 'lost',
    unlit: 'unlit',
};
// Poses a line's gesture does not cover: his hands are busy, the gesture would undress him, or the
// pose is over before the line.
const OVER_LINES: ReadonlySet<Pose> = new Set([
    'light',
    'transform',
    'flick',
    'frame',
    'dust',
    'bow',
    'kick',
    'impatient',
    'swat',
    'whistle',
    'gaze',
    'play',
]);

// Poses that he can duck or look elsewhere in.
const AT_EASE: ReadonlySet<Pose> = new Set([
    'stand',
    'smoke',
    'talk',
    'sit',
    'perch',
]);

// How he holds himself, kept until a request changes it. The pace is that of the walk he drives,
// which says how his legs step while he moves.
export interface Stance {
    pose: ChosenPose | 'play';
    // The ends of the row of cards he plays, from his middle, in his own px.
    row?: Appearance['row'];
    mood: Mood;
    facing: Facing;
    pace: Pace;
}

// Everything his looks depend on.
export interface Situation {
    stance: Stance;
    overlay: Overlay;
    body: {
        flying: boolean;
        hanging: boolean;
        grounded: boolean;
        onFloor: boolean;
        tumbling: boolean;
        heading: -1 | 0 | 1;
        away: boolean;
        position: Point;
        angle: number;
        // How many px of the page one of his own is.
        scale: number;
    };
    outing: Pick<Outing, 'cut' | 'limbs' | 'pose' | 'walking'>;
    // The visitor has him in hand.
    held: boolean;
    // He has a piece in his hands.
    carrying: boolean;
    // What his hands are on, or go to.
    grasped: readonly Grasped[];
    cigarette: CigaretteState;
    // Where the one he dropped lies, on the page.
    dropped: Point | undefined;
    // Where his hands hold the page, on it. By himself he hangs by both, as the pose has them.
    hold: Point | undefined;
    // He goes from hold to hold.
    climbing: Climbing | undefined;
    // How far under his soles what he stands or sits on is drawn: only worked out when he does.
    sink: () => number;
}

// Whether he is on his feet on a piece: he sits only in the picture, and what is under him may be gone.
const isUp = ({ grounded, onFloor }: Situation['body']): boolean =>
    grounded && !onFloor;

const poseIn = ({
    stance,
    overlay,
    body,
    outing,
    carrying,
    climbing,
}: Situation): Pose => {
    if (outing.pose) {
        return outing.pose;
    }
    if (climbing) {
        return climbing.pose;
    }
    if (body.flying) {
        return 'fly';
    }
    if (body.hanging) {
        return 'hang';
    }
    const perched = stance.pose === 'perch';
    if (perched ? isUp(body) : OVER_LINES.has(stance.pose)) {
        return stance.pose;
    }
    // A line's gesture would leave what he carries in the air, unheld.
    if (carrying && !body.tumbling) {
        return 'carry';
    }
    const own = perched ? 'stand' : stance.pose;
    return overlay.pose ?? (body.tumbling ? 'tumble' : own);
};

// A point as he sees it, all in his own px: from his middle, turned as he is.
const fromHim = (
    { position, angle, scale }: Situation['body'],
    at: Point,
): Point => {
    const him = own(position, scale);
    return turned({ x: at.x - him.x, y: at.y - him.y }, -angle);
};

// How far under his body he is drawn: his soles are on what the page draws, not on its box. What he carries
// stays over his head, and he with it.
const sinkIn = ({
    body,
    held,
    carrying,
    climbing,
    sink,
}: Situation): number | undefined => {
    if (climbing) {
        return climbing.posture.sink;
    }
    const stands = !held && !body.hanging && !body.tumbling && !body.away;
    return stands && !body.flying && !body.onFloor && !carrying
        ? sink()
        : undefined;
};

const limbsOf = ({
    body,
    climbing,
    outing,
}: Situation): Appearance['limbs'] => {
    if (!climbing) {
        return outing.limbs;
    }
    const { hands, feet, sink } = climbing.posture;
    const drawn = ({ x, y }: Point): Point => fromHim(body, { x, y: y - sink });
    return {
        hands: [drawn(hands[0]), drawn(hands[1])],
        feet: [drawn(feet[0]), drawn(feet[1])],
    };
};

// A piece in his hands as it is drawn, which for a letter is its ink.
const loadOf = (
    body: Situation['body'],
    { piece, how, gone }: Grasped,
    sink: number,
): Load => {
    const { angle, ink, position, uprightHeight, uprightWidth } = piece;
    const {
        top,
        bottom,
        left = -uprightWidth / 2,
        right = uprightWidth / 2,
    } = ink ?? { top: -uprightHeight / 2, bottom: uprightHeight / 2 };
    const middle = turned(
        { x: (left + right) / 2, y: (top + bottom) / 2 },
        angle,
    );
    const { x, y } = fromHim(
        body,
        own({ x: position.x + middle.x, y: position.y + middle.y }, body.scale),
    );
    return {
        x,
        y: y - sink,
        width: (right - left) / body.scale,
        height: (bottom - top) / body.scale,
        angle: angle - body.angle,
        how,
        ...(gone !== undefined && { gone }),
    };
};

// His cigarette on the ground, once he is near enough to hold out a hand to it.
const PICKS_UP = 34;
const droppedOf = (
    { body, dropped }: Situation,
    sink: number,
): Load | undefined => {
    const at = dropped && fromHim(body, own(dropped, body.scale));
    return at && !body.tumbling && !body.away && Math.abs(at.x) < PICKS_UP
        ? {
              x: at.x,
              y: at.y - sink,
              width: 0,
              height: 0,
              angle: 0,
              how: 'takes',
          }
        : undefined;
};

// What his hands do with the pieces, unless they are on the page. A pose that follows a throw has it in it, and
// one that flies turns him over: his hands are not where his body has them.
const loadsOf = (
    situation: Situation,
    pose: Pose,
    sink = 0,
): readonly Load[] => {
    const { body, climbing, grasped } = situation;
    if (climbing || body.hanging || pose === 'fly') {
        return [];
    }
    // As far as the Look brings him down in all.
    const down = sink + (SEATED[pose] ?? 0);
    const loads = grasped
        .filter(
            ({ how }) =>
                how === 'holds' || how === 'moves' || !OVER_LINES.has(pose),
        )
        .map((each) => loadOf(body, each, down));
    const dropped =
        loads.length === 0 && !OVER_LINES.has(pose)
            ? droppedOf(situation, down)
            : undefined;
    return dropped ? [dropped] : loads;
};

// What the Look is told to show of him.
export const appearanceIn = (situation: Situation): Appearance => {
    const { stance, overlay, body, outing, held, cigarette, hold } = situation;
    const steps =
        outing.walking ||
        (!held &&
            !body.tumbling &&
            !body.flying &&
            !body.hanging &&
            body.heading !== 0);
    const pose = poseIn(situation);
    const atEase = !steps && AT_EASE.has(pose);
    const sink = sinkIn(situation);
    const loads = loadsOf(situation, pose, sink);
    return {
        pose,
        mood: overlay.mood ?? stance.mood,
        facing: stance.facing,
        gait: steps ? stance.pace : undefined,
        held,
        behind: body.away,
        cut: outing.cut,
        cigarette: CIGARETTE_LOOKS[cigarette],
        reach: held && hold ? fromHim(body, own(hold, body.scale)) : undefined,
        watch: atEase ? overlay.watch : undefined,
        sink,
        ...(loads.length > 0 && { loads }),
        limbs: limbsOf(situation),
        row: stance.row,
        ducking: atEase && overlay.duck === true,
    };
};
