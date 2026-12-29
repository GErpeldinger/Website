import type { Finale, Gag, Point, RebuildWish } from '../events/game_events';
import type { Game } from '../game';
import { catchFlying } from './catch';
import { climbs, type ClimbGame } from './climbs';
import { blockHisWay } from './in_his_way';
import { keepLast } from './last_piece';
import { after, centre, moveBy } from './hand';
import { holdCigarette } from './hold_up';
import { planes, sendJetOnceCrooked } from './planes';
import { EDGE } from './poses';
import { putBesideHim, putOnName } from './put_down';
import { shows } from './shows';
import { squirrel } from './squirrel';

// What the scenarios call: the game's own actions, so the whole chain runs (physics, events,
// Brain, look).
export type ScenarioGame = ClimbGame &
    Pick<
        Game,
        | 'events'
        | 'engine'
        | 'tornado'
        | 'setZeroGravity'
        | 'restore'
        | 'rebuild'
        | 'inBackground'
    >;

export interface Scenario {
    label: string;
    // Said under the label when the scenario is not what it says (a stand-in).
    note?: string;
    run: (game: ScenarioGame) => string | undefined;
}

// The Brain's context holds his position, but nothing outside a behaviour can read it, and the
// game has no accessor for the panel's sake: his picture is on the page, so ask the page.
const picture = (): SVGElement | null =>
    document.querySelector<SVGElement>('svg[data-pose]');

export const monkeyAt = (): Point | undefined => {
    const him = picture();
    if (!him) {
        return undefined;
    }
    const { x, y } = centre(him);
    return { x: window.scrollX + x, y: window.scrollY + y };
};

// Bombs and tornadoes are placed relative to him, and the hand goes to him: they say so when they
// cannot find him.
const nearHim =
    (act: (game: ScenarioGame, at: Point) => string | undefined) =>
    (game: ScenarioGame): string | undefined => {
        const at = monkeyAt();
        return at ? act(game, at) : 'The monkey is not on the page.';
    };

// Throws him with the hand, which takes him whatever tool is chosen.
const fling = (
    direction: (at: Point) => Point,
    moves: number,
): Scenario['run'] =>
    nearHim((_, at): undefined => {
        const him = picture();
        if (him) {
            moveBy(him, direction(at), moves);
        }
    });

// The time the dropped cigarette is given to fall and settle.
const SETTLE_MS = 700;
// How high above his head (30 px over his centre) the hand holds it...
const HOLD_ABOVE = 120;
// ... or from the top of the screen, where no jump of his goes.
const HOLD_TOP = 40;
const HEAD = 30;

// Starts one of his behaviours by the usual rules of priority, as the Behaviours tab does, and
// says why when it does not start.
const makeHim =
    (id: string, refusal: string) =>
    (game: ScenarioGame): string | undefined =>
        game.engine.brain('monkey')?.start(id) === true ? undefined : refusal;

const startKnock = makeHim(
    'monkey/lose_cig',
    'He has no Brain, or the reflex is already running.',
);

// His picture says when his cigarette is not lit in his mouth (`data-cigarette`): nothing to knock off
// then, and the reflex would report success all the same.
const hasNone = (): string | undefined =>
    picture()?.dataset.cigarette === undefined
        ? undefined
        : 'He has no lit cigarette to lose.';

// Knocks it off, then goes on.
const knockOff = (
    game: ScenarioGame,
    then?: () => void,
): string | undefined => {
    const refusal = hasNone() ?? startKnock(game);
    if (refusal === undefined) {
        then?.();
    }
    return refusal;
};

// Heavy pieces in front of him, on a whole page, and his cigarette beyond them. `first` comes before
// he loses it.
const blockIt =
    (first?: (game: ScenarioGame) => void): Scenario['run'] =>
    (game) => {
        const refusal = hasNone();
        if (refusal !== undefined) {
            return refusal;
        }
        game.setZeroGravity(false);
        putBack(game, () => false);
        return blockHisWay((then) => {
            first?.(game);
            knockOff(game, then);
        });
    };

// On a whole page, the hand puts his cigarette down on a piece of it.
const putItDown =
    (on: typeof putOnName): Scenario['run'] =>
    (game) => {
        const refusal = hasNone();
        if (refusal !== undefined) {
            return refusal;
        }
        game.setZeroGravity(false);
        putBack(game, () => false);
        return on((then) => knockOff(game, then));
    };

// The visitor steals it: knocked off, left to land, then taken. `height` says where to hold it,
// from where he is.
const stealCigarette = (height: (him: Point) => number): Scenario['run'] =>
    nearHim((game) =>
        knockOff(game, () => {
            after(SETTLE_MS, () => {
                holdCigarette(height);
            });
        }),
    );

// How long things float before the rebuild of the scenario that has him swim.
const FLOAT_MS = 1500;
// He has noticed that his cigarette is gone, and looks about.
const LOOKING_MS = 3000;
const UP: Point = { x: 0, y: -70 };
const SIDEWAYS = 140;

// How long the pieces of a rehearsal are given to fall, and those of the whole page to settle.
const FALL_MS = 1200;
const SETTLED_MS = 2500;

// `true` does nothing when it is already on: start from off.
const wreck = (game: ScenarioGame): void => {
    game.setZeroGravity(false);
    game.setZeroGravity(true);
    game.setZeroGravity(false);
};

const rebuildAfter = (
    game: ScenarioGame,
    ms: number,
    wish?: RebuildWish,
): void => {
    after(ms, () => {
        game.rebuild(wish);
    });
};

const physical = (): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>('[data-physics]'),
];

// Which pieces stay broken: a piece's id is its place among the `count` physics elements of the page.
type Loose = (id: number, count: number) => boolean;

// Puts every piece back, but the loose ones.
const putBack = (game: ScenarioGame, loose: Loose): void => {
    physical().forEach((_, id, { length }) => {
        if (!loose(id, length)) {
            game.restore(id);
        }
    });
};

// A rebuild short enough to wait for, with the ending asked for: only the `loose` pieces stay broken.
const rehearse =
    (
        wish: RebuildWish,
        loose: Loose,
        // Once they have fallen, and before he starts.
        before?: () => void,
    ) =>
    (game: ScenarioGame): undefined => {
        wreck(game);
        putBack(game, loose);
        if (before) {
            after(FALL_MS, before);
        }
        rebuildAfter(game, before ? 2 * FALL_MS : FALL_MS, wish);
    };

const finales: Record<Finale, string> = {
    frame: 'he frames the page',
    letter: 'the forgotten letter',
    light: 'he dusts his hands and lights up',
    bow: 'a bow',
};
// The greeting and the first letters of the name.
const FEW = 6;
const few: Loose = (id) => id < FEW;

const gags: Record<Gag, string> = {
    drag: 'he drags it',
    fail: 'he heaves it and fails',
    count: 'he counts to three',
};

// The board is the last piece of the page, and falls under its home: the hand pulls it aside, for
// him to have it to drag back.
const pullAside = (): void => {
    const board = physical().at(-1);
    if (board) {
        moveBy(board, { x: -10, y: -4 }, 30);
    }
};

// The photo lands on what lies under it, and rolls only from the floor: they fall together, the hand
// drags it off them, and the rest goes home before he starts.
const rollPhoto = (
    game: ScenarioGame,
    wish: RebuildWish,
): string | undefined => {
    const elements = physical();
    const id = elements.findIndex(({ dataset }) => dataset.shape === 'round');
    const photo = elements[id];
    if (!photo) {
        return 'There is no photo on the page.';
    }
    wreck(game);
    putBack(game, (each) => each >= id);
    after(FALL_MS, () => {
        moveBy(photo, { x: -7, y: 10 }, 30);
        after(FALL_MS, () => {
            putBack(game, (each) => each === id);
            rebuildAfter(game, FALL_MS, wish);
        });
    });
    return undefined;
};

export const scenarios: readonly Scenario[] = [
    {
        label: 'Bomb on him',
        run: nearHim((game, at): undefined => {
            game.bomb(at);
        }),
    },
    {
        label: 'Bomb far from him',
        run: nearHim((game, at): undefined => {
            const width = document.documentElement.clientWidth;
            game.bomb({
                x: at.x < width / 2 ? width - EDGE : EDGE,
                y: at.y,
            });
        }),
    },
    {
        label: 'Fling him off the top',
        note: 'Real throw with the hand: eight moves up, then a release.',
        run: fling(() => UP, 8),
    },
    {
        label: 'Fling him off a side',
        note: 'Real throw with the hand towards the nearer edge: ten moves, then a release.',
        run: fling(({ x }) => {
            const left = x < document.documentElement.clientWidth / 2;
            return { x: left ? -SIDEWAYS : SIDEWAYS, y: 0 };
        }, 10),
    },
    {
        label: 'Tornado over him',
        run: nearHim((game, at): undefined => {
            game.tornado(at);
        }),
    },
    {
        label: 'Zero gravity on',
        run: (game): undefined => {
            game.setZeroGravity(true);
        },
    },
    {
        label: 'Zero gravity off',
        run: (game): undefined => {
            game.setZeroGravity(false);
        },
    },
    {
        label: 'Wreck the page',
        note: 'Zero gravity off, on, then off: every piece is freed and falls.',
        run: (game): undefined => {
            wreck(game);
        },
    },
    {
        label: 'Rebuild',
        run: (game): undefined => {
            game.rebuild();
        },
    },
    {
        label: 'Rebuild in zero gravity',
        run: (game): undefined => {
            game.setZeroGravity(true);
            rebuildAfter(game, FLOAT_MS);
        },
    },
    ...climbs.map(({ label, note, run }) => ({
        label,
        note,
        run: (game: ScenarioGame): string | undefined => {
            putBack(game, () => false);
            return run(game);
        },
    })),
    ...shows.map(({ label, wish }) =>
        wish.opener === 'roll'
            ? {
                  label,
                  note: 'Drags the photo to the floor, alone, away from its home. On a wide page: a phone has no room for it under the board.',
                  run: (game: ScenarioGame) => rollPhoto(game, wish),
              }
            : {
                  label,
                  note: `Wrecks the page, then wishes for ${JSON.stringify(wish)} once it has settled.`,
                  run: (game: ScenarioGame): undefined => {
                      wreck(game);
                      rebuildAfter(game, SETTLED_MS, wish);
                  },
              },
    ),
    {
        label: 'Rebuild while he looks for his cigarette',
        note: 'Wrecks the page and knocks it off, then asks for the rebuild 3 s later: he starts at once, and looks for it again afterwards.',
        run: (game) =>
            knockOff(game, () => {
                wreck(game);
                rebuildAfter(game, LOOKING_MS);
            }),
    },
    {
        label: 'Catch pieces in the air',
        note: 'Wrecks the page, asks for the rebuild, then the hand catches four pieces on their way home: he answers three times, then lets it go.',
        run: (game): undefined => {
            wreck(game);
            after(FALL_MS, () => {
                game.rebuild();
                catchFlying(game.events, 4);
            });
        },
    },
    {
        label: 'Rebuild pressed twice',
        note: 'Wrecks the page, asks for the rebuild, and asks again 1.5 s later: he throws everything home. Under reduced motion, he only answers.',
        run: (game): undefined => {
            wreck(game);
            after(FALL_MS, () => {
                game.rebuild();
                rebuildAfter(game, 1500);
            });
        },
    },
    ...(Object.keys(gags) as Gag[]).map((gag) => ({
        label: `The board: ${gags[gag]}`,
        note: 'Without the hologram, which projects the board: breaks the board and five pieces, and struggles in full, however few they are.',
        run: rehearse(
            { gag },
            (id, count) => id < FEW - 1 || id === count - 1,
            gag === 'drag' ? pullAside : undefined,
        ),
    })),
    ...(Object.keys(finales) as Finale[]).map((finale) => ({
        label: `Finale: ${finales[finale]}`,
        note: 'Breaks six pieces, and plays it once he has put them back.',
        run: rehearse({ finale }, few),
    })),
    {
        label: 'The last piece: given back',
        note: 'Breaks six pieces, and the hand keeps one until he has asked for it for 3 s: he finishes, and bows.',
        run: rehearse({ finale: 'bow' }, few, () => {
            keepLast(3000);
        }),
    },
    {
        label: 'The last piece: kept',
        note: 'The same, but the hand keeps it for 8 s: he gives up after 6 s, says so, and does not bow.',
        run: rehearse({ finale: 'bow' }, few, () => {
            keepLast(8000);
        }),
    },
    {
        label: 'He hopes nobody saw',
        note: 'Starts the line of a piece he knocks loose himself, ignoring the dice and the conditions.',
        run: makeHim('monkey/oops', 'He has no Brain.'),
    },
    {
        label: 'Lazy rebuild now',
        note: 'Fires visitor.idle instead of waiting 15 s.',
        run: ({ events }): undefined => {
            events.emit('visitor.idle', undefined, 'director');
        },
    },
    {
        label: 'He goes and sits down',
        note: 'What he does half of the time once he has tidied up by himself: he walks to the armchair of the hologram and smokes there for 90 s, or until something calls him. With no hologram, he only says so.',
        run: makeHim('monkey/sit', 'He is at something more important.'),
    },
    {
        label: 'Knock his cigarette off',
        note: 'Starts the reflex that makes it fall, ignoring the dice and the conditions.',
        run: knockOff,
    },
    {
        label: 'Pieces between him and his cigarette',
        note: 'Puts the page back, lays the links in front of him, and the board where it fits, then throws his cigarette over them: he throws home the ones he meets.',
        run: blockIt(),
    },
    {
        label: 'The same, and he misses every throw',
        note: 'Where the page has room, he plants them in its side; elsewhere, and under reduced motion, they go home.',
        run: blockIt((game) => {
            game.events.emit('misses.wished', { how: 'planted' }, 'director');
        }),
    },
    {
        label: 'The same, and he puts them back badly',
        note: 'Upside down, then crooked, by turns, but where one would hang over his head. They stay so until Rebuild, or until he tidies up by himself.',
        run: blockIt((game) => {
            game.events.emit('misses.wished', { how: 'turned' }, 'director');
        }),
    },
    {
        label: 'Sneeze now',
        note: 'Starts the sneeze: it only fills idle time (smoking is), so he must not be doing anything else.',
        run: makeHim(
            'monkey/sneeze',
            'He is busy: a sneeze only comes in idle time.',
        ),
    },
    {
        label: 'Cigarette up high',
        note: 'Knocks it off, then a tornado over him sweeps it up for 5 s, so he jumps for it while it flies. The pieces fly too.',
        run: nearHim((game, at) =>
            knockOff(game, () => {
                game.tornado(at);
            }),
        ),
    },
    {
        label: 'Steal his cigarette',
        note: 'Knocks it off, then grabs it with the hand and holds it 120 px above his head, moving slowly away: he chases it, jumps and snatches it.',
        run: stealCigarette(({ y }) => y - HEAD - HOLD_ABOVE),
    },
    {
        label: 'Keep his cigarette out of reach',
        note: 'The same, but held near the top of the screen: after 8 s he turns super-monkey and flies at it.',
        run: stealCigarette(() => HOLD_TOP),
    },
    {
        label: 'His cigarette on the name',
        note: 'Puts the page back, knocks it off, and the hand sets it down on the first letter: he looks up at it, jumps, grumbles, and after 8 s turns super-monkey.',
        run: putItDown(putOnName),
    },
    {
        label: 'His cigarette on a piece beside him',
        note: 'Puts the page back, lays a link beside him and sets his cigarette down on it: he takes it from there, and leaves the link.',
        run: putItDown(putBesideHim),
    },
    ...planes,
    {
        label: 'A jet over a crooked page',
        note: 'Has him put the pieces between him and his cigarette back badly, then sends the jet: each that hangs badly falls six times in ten. By day only.',
        run: blockIt((game) => {
            game.events.emit('misses.wished', { how: 'turned' }, 'director');
            sendJetOnceCrooked(game.events);
        }),
    },
    ...squirrel,
    {
        label: 'Piece hits him',
        note: 'Stand-in: fires monkey.hit, there is no way to throw a piece at him.',
        run: ({ events }): undefined => {
            events.emit(
                'monkey.hit',
                { speed: 9, against: 'piece' },
                'director',
            );
        },
    },
];
