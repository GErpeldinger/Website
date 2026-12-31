// Every event the physics layer puts on the bus, with its payload. Positions are in page
// coordinates (CSS pixels from the top left of the document), whatever the scroll or the screen.
export interface Point {
    x: number;
    y: number;
}

// A rectangle of the page, in the same coordinates.
export interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

// The tools of the dock: the one the visitor's presses use.
export type Tool = 'grab' | 'bomb' | 'tornado';

export type PieceKind = 'letter' | 'block' | 'link';

export type FreedBy = 'impact' | 'grab' | 'bomb' | 'tornado' | 'gravity';

// What becomes of a throw of his that goes wrong: stuck in a side of the page, or home but badly put.
export type Miss = 'planted' | 'turned';

export type HitAgainst = 'piece' | 'bomb' | 'floor' | 'wall' | 'monkey';

// Where the monkey left the page: over its top, or past one of its sides.
export type ExitSide = 'top' | 'left' | 'right';
// What opened his hands: the visitor pulled him off, or the piece with him, something struck him, a bomb
// blew, or the edge is no hold any more.
export type SlipCause = 'pulled' | 'broke' | 'hit' | 'blast' | 'gone';

// Why he is not where he was going: nothing leads there, something took him from his way, it lasted too long,
// what he went for is elsewhere, or something stood in his way.
export type LostWay = 'no way' | 'taken' | 'too long' | 'moved' | 'blocked';

// Why his cigarette left his mouth: something hit him, he sneezed, a jet scared him, or the visitor took it.
export type CigaretteLoss = 'hit' | 'sneeze' | 'fright' | 'taken';

// How a hurried rebuild ends: he frames the page with his hands, flicks in a letter he had
// forgotten, dusts his hands and lights up, or takes a bow.
export type Finale = 'frame' | 'letter' | 'light' | 'bow';

// A number of the monkey's rebuild, and the style he plays it in (docs/rebuild.md).
export type RebuildNumber =
    'stomp' | 'armful' | 'kick' | 'roll' | 'throw' | 'carry';
// What only happens now and then in a rebuild: something goes wrong, on purpose and never for long, or
// a rare number.
export type Surprise = 'typo' | 'crooked' | 'topple' | 'whistle';
export type RebuildStyle = 'showman' | 'foreman' | 'grump';

// Why the page has the still picture of the hologram: a device that struggles, a visitor who asked for it, no
// graphics card, no WebGL2, or a hologram that didn't start.
export type StillCause = 'slow' | 'asked' | 'card' | 'webgl' | 'failed';

export type PlaneKind = 'airliner' | 'jet';

// A plane the director sends over: that of a seed and a turn (from 0), or the page's next one.
interface PlaneWish {
    kind: PlaneKind;
    seed?: number;
    turn?: number;
}

// What a rebuild is asked to be, by the director panel: that of a seed and a number (from 0), which
// are the page's own when not said, and any part of it by name. Otherwise its turn decides.
export interface RebuildWish {
    seed?: number;
    count?: number;
    style?: RebuildStyle;
    opener?: RebuildNumber;
    finale?: Finale;
    surprise?: Surprise;
}

export type BehaviourKind = 'reflex' | 'activity' | 'ambient' | 'line';

// How a behaviour ended: it finished, a stronger one took its place, it threw, or the Brain stopped.
export type EndedBy = 'done' | 'interrupted' | 'failed' | 'stopped';

export interface GameEvents {
    // A pinned piece came loose.
    'item.freed': { id: number; kind: PieceKind; by: FreedBy };
    // `ofName`: it is of the owner's name, one of its letters or half of an i.
    'item.grabbed': {
        id: number;
        kind: PieceKind;
        at: Point;
        ofName: boolean;
    };
    // ... and it was flying home: the visitor caught it in the air. Said just before `item.grabbed`.
    'item.caught': { id: number; kind: PieceKind };
    // Let go slowly: put down rather than thrown.
    'item.dropped': { id: number; kind: PieceKind };
    // Let go fast; `speed` is the release speed in pixels per 60 Hz step.
    'item.thrown': { id: number; kind: PieceKind; speed: number };
    // A pinned piece struck too softly to come loose: it gives, and stays where it is. `velocity` is
    // that of what struck it, in pixels per step.
    'item.bumped': { id: number; kind: PieceKind; velocity: Point };
    // A hard collision; `speed` is the relative speed of the two bodies, in pixels per step.
    'item.hit': {
        id: number;
        kind: PieceKind;
        speed: number;
        against: HitAgainst;
    };
    // Thrown into a side of the page, it is stuck there: `at` is the middle of what the side cuts of it,
    // `span` px high.
    'item.planted': { id: number; kind: PieceKind; at: Point; span: number };
    // ... and something took it out.
    'item.uprooted': { id: number; kind: PieceKind };
    // Moved back to its home and pinned again.
    'item.restored': { id: number; kind: PieceKind };
    // The visitor took the monkey; `at` is where, on the page.
    'monkey.grabbed': { at: Point };
    // Let go slowly: put down rather than thrown.
    'monkey.dropped': undefined;
    // Let go fast; `speed` is the release speed in pixels per step.
    'monkey.thrown': { speed: number };
    // Back on his feet after a fall; `speed` is how fast he came down, in pixels per step.
    'monkey.landed': { speed: number };
    // His hands closed on the edge of a piece: the visitor drags him past it, or he goes down by it.
    'monkey.gripped': { id: number; by: 'drag' | 'fall' };
    // On his way onto a roof of the picture he gets on this object of the scene, by a hop or a leap.
    'monkey.stepped': { on: string };
    // They opened, and not by themselves.
    'monkey.slipped': { cause: SlipCause };
    // A hard collision: a loose piece or a bomb at 7 px per step or more, a fall on the floor at 10.
    // The walls are no obstacle to him, so `against` is never 'wall'.
    'monkey.hit': { speed: number; against: HitAgainst };
    // He has been out of the page (his whole body past an edge) for 1.5 s, not held by the
    // visitor. Said again every 1.5 s while he is still out: who heard it may have been busy.
    'monkey.left': { side: ExitSide };
    // A bomb's blast reached him, a bit further than it reaches a piece; `bomb` is its id. Said
    // right after `bomb.exploded`.
    'monkey.blasted': { bomb: number };
    // His cigarette fell from his mouth, and lies at `at` until he picks it up. `taken`, it is in the visitor's
    // hand, and no `cig.grabbed` follows.
    'cig.lost': { cause: CigaretteLoss; at: Point };
    // He gave up on the cigarette that lay at `at`: it is gone, and he will light another.
    'cig.discarded': { at: Point };
    // The visitor took the dropped cigarette in hand, at `at`.
    'cig.grabbed': { at: Point };
    // It has been where no jump of his gets it for 8 s without a break, in the visitor's hand or on a piece.
    // Said again every 8 s while it lasts: who heard it may have been busy.
    'cig.withheld': undefined;
    // He gave up going somewhere.
    'go.failed': { reason: LostWay };
    // He took it back from the visitor's hand, and it is in his mouth again, unlit.
    'cig.snatched': undefined;
    // The cigarette is lit and in his mouth again.
    'cig.lit': undefined;
    // The visitor chose a tool in the dock (Grab included, and again on the one already chosen).
    'tool.selected': { tool: Tool };
    'bomb.placed': { id: number; at: Point };
    // A rebuild of the page put the bomb out before it blew.
    'bomb.cancelled': { id: number };
    'bomb.exploded': { id: number; at: Point; radius: number; freed: number[] };
    'tornado.started': { x: number };
    'tornado.ended': undefined;
    'gravity.changed': { zero: boolean };
    // The layout changed: every piece is pinned again, where the page now has it. None is said restored,
    // as none was put back.
    'page.measured': undefined;
    // The visitor pressed Rebuild (the dock, the director panel): the monkey tidies up in a hurry.
    // Only the panel wishes for anything.
    'rebuild.requested': RebuildWish | undefined;
    // A hurried rebuild brought every piece home, and there were enough of them to end on a show: this
    // one.
    'rebuild.finished': { finale: Finale };
    // He has put everything back by himself, and will go and rest.
    'chores.finished': undefined;
    // Robbed twice, he is up where he meant to smoke in peace, with it lit.
    'retreat.reached': undefined;
    // The director wishes the monkey to miss each throw of the search that comes. Nothing else says it.
    'misses.wished': { how: Miss };
    // An airliner is well in sight.
    'airliner.passing': undefined;
    // A fighter jet, or two, is right over the page, at `at`.
    'jet.passing': { at: Point };
    // The director sends a plane over the page. Nothing else says it.
    'plane.wished': PlaneWish;
    // The squirrel of the hologram stops in sight, at `at`.
    'squirrel.passing': { at: Point };
    // The page has the still picture of the hologram, and not the hologram. Said once, by the page.
    'picture.stilled': { cause: StillCause };
    // The director has it come out, on the run of that name or on any. Nothing else says it.
    'squirrel.wished': { run?: string };
    // The director runs a jolt along the power line, from the box by the road or from the edge of the page, or has
    // that many visitors on it: null for those who are there. Nothing else says it.
    'line.wished': { jolt?: 'box' | 'edge'; online?: number | null };
    // The director panel sends the monkey up to the first of these points he has a way to, onto a roof by the one
    // that is said.
    'climb.wished': { to: readonly Point[]; by?: string | undefined };
    // The game has started on a page that has just been opened: once, and not when it is measured again.
    'visitor.arrived': undefined;
    // The visitor has touched nothing for a while: the monkey may tidy up on his own. Said again a while after a
    // piece comes loose, if he still has not.
    'visitor.idle': undefined;
    // The Brain started a behaviour; `resumed` when an interrupted activity went on.
    'behaviour.started': {
        actor: string;
        id: string;
        kind: BehaviourKind;
        resumed: boolean;
    };
    'behaviour.ended': {
        actor: string;
        id: string;
        kind: BehaviourKind;
        by: EndedBy;
    };
    // An actor says a line, already in the page's language. The Voice draws it.
    'line.said': { actor: string; key: string; text: string };
}

// What a behaviour may put on the bus itself. The rest is for the world, the visitor and the Brain.
export type Announcement =
    'rebuild.finished' | 'chores.finished' | 'retreat.reached';
