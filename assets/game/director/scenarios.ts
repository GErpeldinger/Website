import type { Finale, Gag, Point, RebuildWish } from '../events/game_events';
import type { Game } from '../game';
import { catchFlying } from './catch';
import { keepLast } from './last_piece';
import { after, centre, fire, moveBy, nextFrame, now } from './hand';
import { EDGE } from './poses';
import { shows } from './shows';

// What the scenarios call: the game's own actions, so the whole chain runs (physics, events,
// Brain, look).
export type ScenarioGame = Pick<
    Game,
    | 'events'
    | 'engine'
    | 'bomb'
    | 'tornado'
    | 'setZeroGravity'
    | 'restore'
    | 'rebuild'
>;

export interface Scenario {
    label: string;
    // Said under the label when the scenario is not what it says (a stand-in).
    note?: string;
    run: (game: ScenarioGame) => string | undefined;
}

// The Brain's context holds his position, but nothing outside a behaviour can read it, and the
// game has no accessor for the panel's sake: his picture is on the page, so ask the page.
export const monkeyAt = (): Point | undefined => {
    const box = document
        .querySelector('svg[data-pose]')
        ?.getBoundingClientRect();
    return box
        ? {
              x: window.scrollX + box.left + box.width / 2,
              y: window.scrollY + box.top + box.height / 2,
          }
        : undefined;
};

const NOT_FOUND = 'The monkey is not on the page.';

// Bombs and tornadoes are placed relative to him; they say so when they cannot find him.
const nearHim =
    (act: (game: ScenarioGame, at: Point) => void) =>
    (game: ScenarioGame): string | undefined => {
        const at = monkeyAt();
        if (!at) {
            return NOT_FOUND;
        }
        act(game, at);
        return undefined;
    };

// Throws him with the hand, which takes him whatever tool is chosen.
const fling =
    (direction: () => Point, moves: number) => (): string | undefined => {
        const element = document.querySelector('svg[data-pose]');
        if (!element) {
            return NOT_FOUND;
        }
        moveBy(element, direction(), moves);
        return undefined;
    };

// The time the dropped cigarette is given to fall and settle, and the most the hand holds it.
const SETTLE_MS = 700;
const HOLD_MS = 15_000;
// How high above his head (30 px over his centre) the hand holds it, and how fast it rises and
// moves away, in px per ms: 20 and 1 px per frame at 60 Hz, whatever the screen's rate.
const HOLD_ABOVE = 120;
// ... or from the top of the screen, where no jump of his goes.
const HOLD_TOP = 40;
const HEAD = 30;
const RISE = 1.2;
const DRIFT = 0.06;

// The visitor takes the cigarette he dropped, with the hand: knocked off, left to land, then
// pressed on, raised above his head and held there, moving slowly away, until it is no longer on
// the page (he took it back, or gave up on it) or the hand tires. `height` says where to hold it,
// from where he is.
const stealCigarette = (
    game: ScenarioGame,
    height: (him: Point) => number,
): string | undefined => {
    if (!monkeyAt()) {
        return NOT_FOUND;
    }
    const refusal = knockOff(game);
    if (refusal !== undefined) {
        return refusal;
    }
    const grab = (): void => {
        const cigarette = document.querySelector('svg.lost-cigarette');
        const monkey = document.querySelector('svg[data-pose]');
        if (!cigarette || !monkey) {
            return;
        }
        const at = centre(cigarette);
        const him = centre(monkey);
        const aim = { x: at.x, y: height(him) };
        const away = at.x < him.x ? -DRIFT : DRIFT;
        fire(cigarette, 'pointerdown', at);
        const start = now();
        let last = start;
        const step = (): void => {
            const time = now();
            if (!cigarette.isConnected || time - start >= HOLD_MS) {
                fire(window, 'pointerup', at);
                return;
            }
            const rise = aim.y - at.y;
            const lift = Math.min(RISE * (time - last), Math.abs(rise));
            at.y += Math.sign(rise) * lift;
            at.x += at.y === aim.y ? away * (time - last) : 0;
            last = time;
            fire(window, 'pointermove', at);
            nextFrame(step);
        };
        nextFrame(step);
    };
    after(SETTLE_MS, grab);
    return undefined;
};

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

// His picture says when the cigarette is not lit in his mouth (`data-cigarette`): nothing to knock
// off then, and the reflex would report success all the same.
const knockOff = (game: ScenarioGame): string | undefined =>
    document.querySelector<SVGElement>('svg[data-pose]')?.dataset.cigarette ===
    undefined
        ? startKnock(game)
        : 'He has no lit cigarette to lose.';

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

const physical = (): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>('[data-physics]'),
];

// Puts every piece back, but those that stay `loose`: a piece's id is its place among the physics
// elements of the page.
const putBack = (
    game: ScenarioGame,
    loose: (id: number, count: number) => boolean,
): void => {
    const { length } = physical();
    for (let id = 0; id < length; id++) {
        if (!loose(id, length)) {
            game.restore(id);
        }
    }
};

// A rebuild short enough to wait for, with the ending asked for: only the `loose` pieces stay broken.
const rehearse =
    (
        wish: RebuildWish,
        loose: (id: number, count: number) => boolean,
        // Once they have fallen, and before he starts.
        before?: () => void,
    ) =>
    (game: ScenarioGame): undefined => {
        wreck(game);
        putBack(game, loose);
        if (before) {
            after(FALL_MS, before);
        }
        after(before ? 2 * FALL_MS : FALL_MS, () => {
            game.rebuild(wish);
        });
        return undefined;
    };

const finales: Record<Finale, string> = {
    frame: 'he frames the page',
    letter: 'the forgotten letter',
    light: 'he dusts his hands and lights up',
    bow: 'a bow',
};
// The greeting and the first letters of the name.
const FEW = 6;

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
            after(FALL_MS, () => {
                game.rebuild(wish);
            });
        });
    });
    return undefined;
};

export const scenarios: readonly Scenario[] = [
    {
        label: 'Bomb on him',
        run: nearHim((game, at) => {
            game.bomb(at);
        }),
    },
    {
        label: 'Bomb far from him',
        run: nearHim((game, at) => {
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
        run: fling(() => {
            const at = monkeyAt();
            const left =
                at !== undefined &&
                at.x < document.documentElement.clientWidth / 2;
            return { x: left ? -SIDEWAYS : SIDEWAYS, y: 0 };
        }, 10),
    },
    {
        label: 'Tornado over him',
        run: nearHim((game, at) => {
            game.tornado(at);
        }),
    },
    {
        label: 'Zero gravity on',
        run: (game): undefined => {
            game.setZeroGravity(true);
            return undefined;
        },
    },
    {
        label: 'Zero gravity off',
        run: (game): undefined => {
            game.setZeroGravity(false);
            return undefined;
        },
    },
    {
        label: 'Wreck the page',
        note: 'Zero gravity off, on, then off: every piece is freed and falls.',
        run: (game): undefined => {
            wreck(game);
            return undefined;
        },
    },
    {
        label: 'Rebuild',
        run: (game): undefined => {
            game.rebuild();
            return undefined;
        },
    },
    {
        label: 'Rebuild in zero gravity',
        run: (game): undefined => {
            game.setZeroGravity(true);
            after(FLOAT_MS, () => {
                game.rebuild();
            });
            return undefined;
        },
    },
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
                      after(SETTLED_MS, () => {
                          game.rebuild(wish);
                      });
                      return undefined;
                  },
              },
    ),
    {
        label: 'Rebuild while he looks for his cigarette',
        note: 'Wrecks the page and knocks it off, then asks for the rebuild 3 s later: he starts at once, and looks for it again afterwards.',
        run: (game): string | undefined => {
            const refusal = knockOff(game);
            if (refusal === undefined) {
                wreck(game);
                after(LOOKING_MS, () => {
                    game.rebuild();
                });
            }
            return refusal;
        },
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
            return undefined;
        },
    },
    {
        label: 'Rebuild pressed twice',
        note: 'Wrecks the page, asks for the rebuild, and asks again 1.5 s later: he throws everything home. Under reduced motion, he only answers.',
        run: (game): undefined => {
            wreck(game);
            after(FALL_MS, () => {
                game.rebuild();
                after(1500, () => {
                    game.rebuild();
                });
            });
            return undefined;
        },
    },
    ...(Object.keys(gags) as Gag[]).map((gag) => ({
        label: `The board: ${gags[gag]}`,
        note: 'Breaks the board and five pieces, and struggles in full, however few they are.',
        run: rehearse(
            { gag },
            (id, count) => id < FEW - 1 || id === count - 1,
            gag === 'drag' ? pullAside : undefined,
        ),
    })),
    ...(Object.keys(finales) as Finale[]).map((finale) => ({
        label: `Finale: ${finales[finale]}`,
        note: 'Breaks six pieces, and plays it once he has put them back.',
        run: rehearse({ finale }, (id) => id < FEW),
    })),
    {
        label: 'The last piece: given back',
        note: 'Breaks six pieces, and the hand keeps one until he has asked for it for 3 s: he finishes, and bows.',
        run: rehearse(
            { finale: 'bow' },
            (id) => id < FEW,
            () => {
                keepLast(3000);
            },
        ),
    },
    {
        label: 'The last piece: kept',
        note: 'The same, but the hand keeps it for 8 s: he gives up after 6 s, says so, and does not bow.',
        run: rehearse(
            { finale: 'bow' },
            (id) => id < FEW,
            () => {
                keepLast(8000);
            },
        ),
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
            return undefined;
        },
    },
    {
        label: 'Knock his cigarette off',
        note: 'Starts the reflex that makes it fall, ignoring the dice and the conditions.',
        run: knockOff,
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
        run: (game): string | undefined => {
            const at = monkeyAt();
            if (!at) {
                return NOT_FOUND;
            }
            const refusal = knockOff(game);
            if (refusal === undefined) {
                game.tornado(at);
            }
            return refusal;
        },
    },
    {
        label: 'Steal his cigarette',
        note: 'Knocks it off, then grabs it with the hand and holds it 120 px above his head, moving slowly away: he chases it, jumps and snatches it.',
        run: (game) => stealCigarette(game, ({ y }) => y - HEAD - HOLD_ABOVE),
    },
    {
        label: 'Keep his cigarette out of reach',
        note: 'The same, but held near the top of the screen: after 8 s he turns super-monkey and flies at it.',
        run: (game) => stealCigarette(game, () => HOLD_TOP),
    },
    {
        label: 'Piece hits him',
        note: 'Stand-in: fires monkey.hit, there is no way to throw a piece at him.',
        run: ({ events }): undefined => {
            events.emit(
                'monkey.hit',
                { speed: 9, against: 'piece' },
                'director',
            );
            return undefined;
        },
    },
];
