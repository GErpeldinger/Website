import { describe, expect, it, vi, type Mock } from 'vitest';
import {
    monkeyAt,
    scenarios,
    type ScenarioGame,
} from '../../../../assets/game/director/scenarios';
import { climbs } from '../../../../assets/game/director/climbs';
import { shows } from '../../../../assets/game/director/shows';
import { squirrel } from '../../../../assets/game/director/squirrel';
import type { Engine } from '../../../../assets/game/brain/engine';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { rect } from '../dom';
import {
    cleanUpAfterEach,
    framesEvery,
    place,
    pointerLog,
    type Seen,
} from './hand_fixture';

// The Brain of the monkey, which the scenarios start behaviours on; `starts` is what it answers.
const setup = (
    starts = true,
): {
    game: ScenarioGame;
    events: EventBus<GameEvents>;
    start: Mock;
} => {
    const events = new EventBus<GameEvents>();
    const start = vi.fn(() => starts);
    return {
        events,
        start,
        game: {
            events,
            engine: {
                brain: (actor: string) =>
                    actor === 'monkey' ? { start } : undefined,
            } as unknown as Engine,
            bomb: vi.fn(),
            tornado: vi.fn(),
            setZeroGravity: vi.fn(),
            restore: vi.fn(),
            rebuild: vi.fn(),
            inBackground: false,
            perches: [],
            climb: vi.fn(),
        },
    };
};

// His picture, 56 by 72, with its centre at the page point given (the page not scrolled).
const monkeyAtCentre = (x: number, y: number): SVGElement => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.dataset.pose = 'stand';
    svg.getBoundingClientRect = (): DOMRect => rect(x - 28, y - 36, 56, 72);
    document.body.append(svg);
    return svg;
};

const run = (label: string, game: ScenarioGame): string | undefined => {
    const scenario = scenarios.find((each) => each.label === label);
    if (!scenario) {
        throw new Error(`No scenario ${label}.`);
    }
    return scenario.run(game);
};

const pageWidth = (width: number): void => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
        width,
    );
};

cleanUpAfterEach();

describe('where the monkey is', () => {
    it('is the centre of his picture, in page coordinates', () => {
        monkeyAtCentre(300, 650);
        vi.stubGlobal('scrollX', 10);
        vi.stubGlobal('scrollY', 200);

        expect(monkeyAt()).toEqual({ x: 310, y: 850 });
    });

    it('is unknown when his picture is not on the page', () => {
        expect(monkeyAt()).toBeUndefined();
    });
});

describe('the scenarios that place something by him', () => {
    it('drops a bomb on him', () => {
        const { game } = setup();
        monkeyAtCentre(300, 650);

        expect(run('Bomb on him', game)).toBeUndefined();

        expect(game.bomb).toHaveBeenCalledExactlyOnceWith({ x: 300, y: 650 });
    });

    it('drops a bomb at the far edge when he is in the left half', () => {
        const { game } = setup();
        pageWidth(1000);
        monkeyAtCentre(499, 650);

        run('Bomb far from him', game);

        expect(game.bomb).toHaveBeenCalledExactlyOnceWith({ x: 920, y: 650 });
    });

    it('drops it at the near edge when he is in the right half, or in the middle', () => {
        const { game } = setup();
        pageWidth(1000);
        monkeyAtCentre(500, 650);

        run('Bomb far from him', game);

        expect(game.bomb).toHaveBeenCalledExactlyOnceWith({ x: 80, y: 650 });
    });

    it('puts the page back, then slides him into a hole in the name', () => {
        const { game } = setup();
        framesEvery(100);
        const seen = pointerLog('pointerdown');
        place({ physics: 'block' });
        place({ physics: 'letter' }, rect(100, 100, 60, 80));
        monkeyAtCentre(300, 650);

        expect(run('Slide him into a hole in the name', game)).toBeUndefined();

        expect(game.restore).toHaveBeenCalledTimes(2);
        expect(seen).toEqual([['pointerdown', 130, 140]]);
    });

    it('raises a tornado over him', () => {
        const { game } = setup();
        monkeyAtCentre(300, 650);

        run('Tornado over him', game);

        expect(game.tornado).toHaveBeenCalledExactlyOnceWith({
            x: 300,
            y: 650,
        });
    });

    // Plays the scenario to its end: the press on his picture, then what the window gets.
    const thrown = (
        label: string,
    ): { press: [number, number][]; rest: Seen } => {
        const { game } = setup();
        const frames = framesEvery(20);
        const press: [number, number][] = [];
        document
            .querySelector('svg')
            ?.addEventListener('pointerdown', (event) => {
                expect(event.bubbles).toBe(true);
                // A touch would move further before it takes him: the hand has to see a mouse.
                expect(event.pointerType).toBe('mouse');
                press.push([event.clientX, event.clientY]);
            });
        const rest = pointerLog('pointermove', 'pointerup');

        expect(run(label, game)).toBeUndefined();
        expect(rest).toEqual([]);
        while (frames.pending() > 0) {
            frames.step(1);
        }
        return { press, rest };
    };

    it('throws him up with the hand: a press on him, eight moves of 70 px, a release', () => {
        monkeyAtCentre(300, 650);

        const { press, rest } = thrown('Fling him off the top');

        expect(press).toEqual([[300, 650]]);
        expect(rest).toEqual([
            ...Array.from({ length: 8 }, (_, i): [string, number, number] => [
                'pointermove',
                300,
                650 - 70 * (i + 1),
            ]),
            ['pointerup', 300, 90],
        ]);
    });

    it('throws him sideways towards the nearer edge: ten moves of 140 px', () => {
        pageWidth(1000);
        monkeyAtCentre(499, 650);
        const left = thrown('Fling him off a side');
        expect(left.press).toEqual([[499, 650]]);
        expect(left.rest).toHaveLength(11);
        expect(left.rest[0]).toEqual(['pointermove', 499 - 140, 650]);
        expect(left.rest.at(-1)).toEqual(['pointerup', 499 - 1400, 650]);

        document.body.innerHTML = '';
        monkeyAtCentre(500, 650);
        const right = thrown('Fling him off a side');
        expect(right.rest[0]).toEqual(['pointermove', 640, 650]);
        expect(right.rest.at(-1)).toEqual(['pointerup', 1900, 650]);
    });

    it.each([
        'Bomb on him',
        'Bomb far from him',
        'Fling him off the top',
        'Fling him off a side',
        'Tornado over him',
    ])('says so, and does nothing, when %s cannot find him', (label) => {
        const { game } = setup();

        expect(run(label, game)).toBe('The monkey is not on the page.');

        expect(game.bomb).not.toHaveBeenCalled();
        expect(game.tornado).not.toHaveBeenCalled();
    });
});

describe('the scenarios that act on the world', () => {
    it('turns the gravity off, and on again', () => {
        const { game } = setup();

        expect(run('Zero gravity on', game)).toBeUndefined();
        expect(game.setZeroGravity).toHaveBeenLastCalledWith(true);
        expect(run('Zero gravity off', game)).toBeUndefined();

        expect(game.setZeroGravity).toHaveBeenNthCalledWith(1, true);
        expect(game.setZeroGravity).toHaveBeenNthCalledWith(2, false);
    });

    it('wrecks the page: zero gravity off, on, then off', () => {
        const { game } = setup();

        expect(run('Wreck the page', game)).toBeUndefined();

        expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
        expect(game.setZeroGravity).toHaveBeenNthCalledWith(1, false);
        expect(game.setZeroGravity).toHaveBeenNthCalledWith(2, true);
        expect(game.setZeroGravity).toHaveBeenNthCalledWith(3, false);
    });

    it('asks for the rebuild', () => {
        const { game } = setup();

        expect(run('Rebuild', game)).toBeUndefined();

        expect(game.rebuild).toHaveBeenCalledOnce();
    });

    it('rebuilds in zero gravity: switches it on at once, and lets things float for 1.5 s before', () => {
        const { game } = setup();
        const frames = framesEvery(100);

        expect(run('Rebuild in zero gravity', game)).toBeUndefined();

        expect(game.setZeroGravity).toHaveBeenCalledExactlyOnceWith(true);
        frames.step(14);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        expect(game.rebuild).toHaveBeenCalledOnce();
        frames.step(3);
        expect(game.rebuild).toHaveBeenCalledOnce();
    });

    it('replays a show: wrecks the page, and orders it 2.5 s later', () => {
        const { game } = setup();
        const frames = framesEvery(100);

        expect(run('Rebuild as a grump', game)).toBeUndefined();

        expect(vi.mocked(game.setZeroGravity).mock.calls).toEqual([
            [false],
            [true],
            [false],
        ]);
        frames.step(24);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({
            style: 'grump',
        });
        expect(frames.pending()).toBe(0);
    });
});

describe('the rehearsals', () => {
    // A page of `count` pieces, the scenario played, and the ids put back at once.
    const rehearse = (
        label: string,
        count: number,
    ): { game: ScenarioGame; back: number[] } => {
        const { game } = setup();
        const frames = framesEvery(100);
        for (let id = 0; id < count; id++) {
            place({ physics: 'letter' });
        }
        const back: number[] = [];
        vi.mocked(game.restore).mockImplementation((id) => {
            expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
            back.push(id);
        });

        expect(run(label, game)).toBeUndefined();

        frames.step(11);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        return { game, back };
    };

    it.each([
        ['Finale: he frames the page', 'frame'],
        ['Finale: the forgotten letter', 'letter'],
        ['Finale: he dusts his hands and lights up', 'light'],
        ['Finale: a bow', 'bow'],
    ])(
        '%s: breaks the page, puts all but six pieces back, and asks for it once they fell',
        (label, finale) => {
            const { game, back } = rehearse(label, 9);

            expect(back).toEqual([6, 7, 8]);
            expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({ finale });
        },
    );

    it.each([
        ['The board: he heaves it and fails', 'fail'],
        ['The board: he counts to three', 'count'],
    ])('%s: keeps the board and five pieces broken', (label, gag) => {
        const { game, back } = rehearse(label, 9);

        expect(back).toEqual([5, 6, 7]);
        expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({ gag });
    });

    it('The board: he drags it: has the hand pull it aside first', () => {
        const { game } = setup();
        const frames = framesEvery(100);
        place({ physics: 'block' }, rect(0, 0, 20, 20));
        place({ physics: 'block' }, rect(100, 0, 20, 20));
        place({ physics: 'block' }, rect(400, 200, 200, 100));
        const seen = pointerLog('pointerdown', 'pointermove', 'pointerup');

        run('The board: he drags it', game);
        frames.step(11);
        expect(seen).toEqual([]);
        frames.step(12);
        expect(seen[0]).toEqual(['pointerdown', 500, 250]);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({ gag: 'drag' });
        frames.step(30);

        expect(seen.filter(([type]) => type === 'pointermove')).toHaveLength(
            30,
        );
        expect(seen.at(-1)).toEqual(['pointerup', 200, 130]);
    });

    it('Rebuild opening with the photo rolled home: has the hand drag it to the floor, alone', () => {
        const { game } = setup();
        const frames = framesEvery(100);
        const elements = [{}, {}, { shape: 'round' }, {}, {}].map((data) =>
            place({ physics: 'block', ...data }),
        );
        const taken: number[] = [];
        for (const [id, element] of elements.entries()) {
            element.addEventListener('pointerdown', () => taken.push(id));
        }
        const moves = pointerLog('pointermove', 'pointerup');
        const restored = (): number[] =>
            vi.mocked(game.restore).mock.calls.map(([id]) => id);

        expect(
            run('Rebuild opening with the photo rolled home', game),
        ).toBeUndefined();

        // What lies under it falls too, or it would stay up there.
        expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
        expect(restored()).toEqual([0, 1]);
        for (let i = 0; i < 200; i++) {
            frames.step(frames.pending());
        }
        expect(taken).toEqual([2]);
        expect(moves.at(-1)).toEqual(['pointerup', -210, 300]);
        expect(restored()).toEqual([0, 1, 0, 1, 3, 4]);
        expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({
            opener: 'roll',
        });
    });

    it('Rebuild opening with the photo rolled home: says when there is no photo', () => {
        const { game } = setup();

        expect(run('Rebuild opening with the photo rolled home', game)).toBe(
            'There is no photo on the page.',
        );
        expect(game.setZeroGravity).not.toHaveBeenCalled();
    });

    it('The board: he drags it: does without a board', () => {
        const { game } = setup();
        const frames = framesEvery(100);

        run('The board: he drags it', game);
        frames.step(24);

        expect(game.rebuild).toHaveBeenCalledOnce();
    });
});

it('Rebuild pressed twice: asks for it once they fell, and again 1.5 s later', () => {
    const { game } = setup();
    const frames = framesEvery(100);

    expect(run('Rebuild pressed twice', game)).toBeUndefined();

    expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
    frames.step(11);
    expect(game.rebuild).not.toHaveBeenCalled();
    frames.step(1);
    expect(game.rebuild).toHaveBeenCalledOnce();
    frames.step(14);
    expect(game.rebuild).toHaveBeenCalledOnce();
    frames.step(1);
    expect(game.rebuild).toHaveBeenCalledTimes(2);
});

describe('the hand on the last piece', () => {
    it.each([
        ['The last piece: given back', 30],
        ['The last piece: kept', 80],
    ])('%s: takes it before he starts', (label, looks) => {
        const { game } = setup();
        const frames = framesEvery(100);
        const back: number[] = [];
        vi.mocked(game.restore).mockImplementation((id) => {
            back.push(id);
        });
        for (let id = 0; id < 9; id++) {
            place({ physics: 'letter', state: 'loose' });
        }
        const him = place({});
        const seen = pointerLog('pointerdown', 'pointerup');

        expect(run(label, game)).toBeUndefined();

        expect(back).toEqual([6, 7, 8]);
        frames.step(12);
        expect(seen).toHaveLength(1);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(12);
        expect(game.rebuild).toHaveBeenCalledExactlyOnceWith({ finale: 'bow' });
        him.dataset.pose = 'impatient';
        frames.step(looks);
        expect(seen).toHaveLength(1);
        frames.step(1);
        expect(seen).toHaveLength(2);
    });
});

describe('the hand among his rebuild', () => {
    // A letter that rises for as long as it is not in the hand, as one flying home does.
    const letter = (events: EventBus<GameEvents>): void => {
        const element = place({ state: 'loose' });
        let y = 500;
        element.getBoundingClientRect = (): DOMRect =>
            rect(100, (y -= 5), 20, 20);
        element.addEventListener('pointerdown', () => {
            events.emit('item.caught', { id: 0, kind: 'letter' });
        });
    };

    it('catches four pieces in the air, once he has started on a wrecked page', () => {
        const { game, events } = setup();
        const frames = framesEvery(100);
        letter(events);
        const seen = pointerLog('pointerdown', 'pointerup');

        expect(run('Catch pieces in the air', game)).toBeUndefined();

        expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
        frames.step(11);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        expect(game.rebuild).toHaveBeenCalledOnce();
        expect(seen).toEqual([]);
        frames.step(100);
        expect(seen.map(([type]) => type)).toEqual(
            Array.from({ length: 4 }, () => [
                'pointerdown',
                'pointerup',
            ]).flat(),
        );
        expect(frames.pending()).toBe(0);
    });
});

describe('the scenarios that fire an event', () => {
    it('fires visitor.idle, as the director’s, for the lazy rebuild', () => {
        const { game, events } = setup();
        const heard = vi.fn();
        events.on('visitor.idle', heard);

        expect(run('Lazy rebuild now', game)).toBeUndefined();

        expect(heard).toHaveBeenCalledExactlyOnceWith(undefined, 'director');
    });

    it('fires monkey.hit against a piece, as a stand-in for a throw', () => {
        const { game, events } = setup();
        const heard = vi.fn();
        events.on('monkey.hit', heard);

        expect(run('Piece hits him', game)).toBeUndefined();

        expect(heard).toHaveBeenCalledExactlyOnceWith(
            { speed: 9, against: 'piece' },
            'director',
        );
    });
});

describe('the armchair', () => {
    it('has him go there by starting the activity', () => {
        const { game, start } = setup();

        expect(run('He goes and sits down', game)).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/sit');
        expect(run('He goes and sits down', setup(false).game)).toBe(
            'He is at something more important.',
        );
    });
});

describe('the cigarette scenarios', () => {
    it('knocks his cigarette off by starting the reflex on his Brain', () => {
        const { game, start } = setup();

        expect(run('Knock his cigarette off', game)).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');
    });

    it('has him knock something loose by starting the line', () => {
        const { game, start } = setup();

        expect(run('He hopes nobody saw', game)).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/oops');
        expect(run('He hopes nobody saw', setup(false).game)).toBe(
            'He has no Brain.',
        );
    });

    it('asks for the rebuild 3 s after his cigarette fell, on a wrecked page', () => {
        const { game, start } = setup();
        const frames = framesEvery(100);

        expect(
            run('Rebuild while he looks for his cigarette', game),
        ).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');
        expect(game.setZeroGravity).toHaveBeenCalledTimes(3);
        frames.step(29);
        expect(game.rebuild).not.toHaveBeenCalled();
        frames.step(1);
        expect(game.rebuild).toHaveBeenCalledOnce();
    });

    it('asks for no rebuild when he has no cigarette to look for', () => {
        const { game } = setup(false);
        const frames = framesEvery(100);

        expect(run('Rebuild while he looks for his cigarette', game)).toBe(
            'He has no Brain, or the reflex is already running.',
        );

        expect(game.setZeroGravity).not.toHaveBeenCalled();
        expect(frames.pending()).toBe(0);
    });

    it('says when the reflex did not start', () => {
        const { game } = setup(false);

        expect(run('Knock his cigarette off', game)).toBe(
            'He has no Brain, or the reflex is already running.',
        );
    });

    it('says when he has no Brain at all', () => {
        const { game } = setup();
        const lonely = {
            ...game,
            engine: { brain: () => undefined } as unknown as Engine,
        };

        expect(run('Knock his cigarette off', lonely)).toBe(
            'He has no Brain, or the reflex is already running.',
        );
    });

    it('says he has no lit cigarette to lose, and starts nothing, when his picture says so', () => {
        for (const state of ['lost', 'unlit']) {
            const { game, start } = setup();
            monkeyAtCentre(300, 650).dataset.cigarette = state;

            expect(run('Knock his cigarette off', game)).toBe(
                'He has no lit cigarette to lose.',
            );

            expect(start).not.toHaveBeenCalled();
            document.body.innerHTML = '';
        }
    });

    it('lays pieces between him and it on a whole page with gravity, then knocks it off', () => {
        const { game, start } = setup();
        const frames = framesEvery(100);
        pageWidth(1000);
        place({ physics: 'link' }, rect(100, 400, 100, 40));
        monkeyAtCentre(300, 650);

        expect(
            run('Pieces between him and his cigarette', game),
        ).toBeUndefined();

        expect(game.setZeroGravity).toHaveBeenCalledExactlyOnceWith(false);
        expect(game.restore).toHaveBeenCalledExactlyOnceWith(0);
        expect(start).not.toHaveBeenCalled();
        frames.step(40);
        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');
    });

    it('has every throw go wrong only when that is the show', () => {
        const wished = (label: string): unknown[] => {
            const { game, events } = setup();
            const frames = framesEvery(100);
            pageWidth(1000);
            place({ physics: 'link' }, rect(100, 400, 100, 40));
            monkeyAtCentre(300, 650);
            const heard: unknown[] = [];
            events.on('misses.wished', ({ how }, origin) => {
                heard.push(how, origin);
            });
            run(label, game);
            expect(heard).toEqual([]);
            frames.step(40);
            document.body.innerHTML = '';
            return heard;
        };

        expect(wished('Pieces between him and his cigarette')).toEqual([]);
        expect(wished('The same, and he misses every throw')).toEqual([
            'planted',
            'director',
        ]);
        expect(wished('The same, and he puts them back badly')).toEqual([
            'turned',
            'director',
        ]);
    });

    it('sends a jet once he has put one of them back badly', () => {
        const { game, events } = setup();
        const frames = framesEvery(100);
        pageWidth(1000);
        const link = place({ physics: 'link' }, rect(100, 400, 100, 40));
        monkeyAtCentre(300, 650);
        const heard = vi.fn();
        events.on('misses.wished', heard);
        events.on('plane.wished', heard);

        run('A jet over a crooked page', game);
        frames.step(40);
        expect(heard.mock.calls).toEqual([[{ how: 'turned' }, 'director']]);
        link.style.transform = 'translate(0px, 0px) rotate(0.3rad)';
        frames.step(50);

        expect(heard).toHaveBeenLastCalledWith({ kind: 'jet' }, 'director');
    });

    it('touches nothing for them when he has none to lose', () => {
        const { game } = setup();
        monkeyAtCentre(300, 650).dataset.cigarette = 'lost';

        expect(run('Pieces between him and his cigarette', game)).toBe(
            'He has no lit cigarette to lose.',
        );
        expect(game.setZeroGravity).not.toHaveBeenCalled();
        expect(game.restore).not.toHaveBeenCalled();
    });

    it.each([
        ['His cigarette on the name', 'letter'],
        ['His cigarette on a piece beside him', 'link'],
    ])(
        '%s: on a whole page with gravity, unless he has none',
        (label, physics) => {
            const { game, start } = setup();
            const frames = framesEvery(100);
            place({ physics }, rect(100, 400, 100, 40));
            const him = monkeyAtCentre(300, 650);

            expect(run(label, game)).toBeUndefined();
            frames.step(40);

            expect(game.setZeroGravity).toHaveBeenCalledExactlyOnceWith(false);
            expect(game.restore).toHaveBeenCalledExactlyOnceWith(0);
            expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');

            him.dataset.cigarette = 'lost';
            expect(run(label, game)).toBe('He has no lit cigarette to lose.');
            expect(game.restore).toHaveBeenCalledOnce();
        },
    );

    it('raises no tornado for the cigarette up high when he has none to lose', () => {
        const { game } = setup();
        monkeyAtCentre(300, 650).dataset.cigarette = 'lost';

        expect(run('Cigarette up high', game)).toBe(
            'He has no lit cigarette to lose.',
        );

        expect(game.tornado).not.toHaveBeenCalled();
    });

    it('sneezes by starting the ambient behaviour, which only fills idle time', () => {
        const { game, start } = setup();

        expect(run('Sneeze now', game)).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/sneeze');
    });

    it('says he is busy when the sneeze did not start', () => {
        const { game } = setup(false);

        expect(run('Sneeze now', game)).toBe(
            'He is busy: a sneeze only comes in idle time.',
        );
    });

    it('sweeps the cigarette up with a tornado over him once it has fallen', () => {
        const { game, start } = setup();
        monkeyAtCentre(300, 650);

        expect(run('Cigarette up high', game)).toBeUndefined();

        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');
        expect(game.tornado).toHaveBeenCalledExactlyOnceWith({
            x: 300,
            y: 650,
        });
    });

    it('raises no tornado when the cigarette did not fall', () => {
        const { game } = setup(false);
        monkeyAtCentre(300, 650);

        expect(run('Cigarette up high', game)).toBe(
            'He has no Brain, or the reflex is already running.',
        );

        expect(game.tornado).not.toHaveBeenCalled();
    });

    it('says when he is not on the page, and does nothing', () => {
        const { game, start } = setup();

        expect(run('Cigarette up high', game)).toBe(
            'The monkey is not on the page.',
        );

        expect(start).not.toHaveBeenCalled();
        expect(game.tornado).not.toHaveBeenCalled();
    });
});

describe('stealing his cigarette', () => {
    const STEAL = 'Steal his cigarette';

    // His picture is centred at (300, 650), and his cigarette falls: `lands` puts it on the page,
    // centred at (x, 690). A frame every 20 ms is a 50 Hz screen.
    const play = (
        label = STEAL,
        frame = 20,
    ): ReturnType<typeof framesEvery> & {
        seen: Seen;
        cigarette: SVGElement;
        start: Mock;
        lands: (x?: number) => void;
    } => {
        const { game, start } = setup();
        const frames = framesEvery(frame);
        monkeyAtCentre(300, 650);
        const cigarette = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        cigarette.classList.add('lost-cigarette');
        const seen = pointerLog('pointerdown', 'pointermove', 'pointerup');
        expect(run(label, game)).toBeUndefined();
        return {
            ...frames,
            seen,
            cigarette,
            start,
            lands: (x = 330): void => {
                cigarette.getBoundingClientRect = (): DOMRect =>
                    rect(x - 20, 670, 40, 40);
                document.body.append(cigarette);
            },
        };
    };

    // The hand has just pressed on it, 700 ms after it fell.
    const taken = (x?: number, label?: string): ReturnType<typeof play> => {
        const hand = play(label);
        hand.lands(x);
        hand.step(35);
        return hand;
    };

    it('knocks it off first, and says why it cannot', () => {
        const { start } = play();
        expect(start).toHaveBeenCalledExactlyOnceWith('monkey/lose_cig');

        document.body.innerHTML = '';
        const none = setup();
        expect(run(STEAL, none.game)).toBe('The monkey is not on the page.');
        expect(none.start).not.toHaveBeenCalled();

        const monkey = monkeyAtCentre(300, 650);
        monkey.dataset.cigarette = 'lost';
        expect(run(STEAL, none.game)).toBe('He has no lit cigarette to lose.');
        const refused = setup(false);
        delete monkey.dataset.cigarette;
        expect(run(STEAL, refused.game)).toBe(
            'He has no Brain, or the reflex is already running.',
        );
    });

    it('presses nothing for 700 ms while it falls, then takes what lies on the page', () => {
        const hand = play();
        hand.lands();

        hand.step(34);
        expect(hand.seen).toEqual([]);
        hand.step(1);

        expect(hand.seen).toEqual([['pointerdown', 330, 690]]);
    });

    it('does nothing when the cigarette is not on the page by then', () => {
        const hand = play();

        hand.step(35);

        expect(hand.seen).toEqual([]);
        expect(hand.pending()).toBe(0);
    });

    it('raises it 1.2 px per ms to 120 px above his head, then moves it away 0.06 px per ms', () => {
        const hand = taken();

        // His head is at 650 - 30, so it is held at 500. From 690 it rises 24 px a frame.
        hand.step(7);
        const rise = hand.seen.slice(1);
        expect(rise.map(([type]) => type)).toEqual(
            Array(7).fill('pointermove'),
        );
        expect(rise.map(([, , y]) => y)).toEqual([
            666, 642, 618, 594, 570, 546, 522,
        ]);
        expect(new Set(rise.map(([, x]) => x))).toEqual(new Set([330]));

        // The frame that arrives moves away too, and so does each one after it.
        hand.step(3);
        const [arrived, ...drifting] = hand.seen.slice(-3);
        expect(arrived?.[2]).toBe(500);
        expect(arrived?.[1]).toBeCloseTo(331.2);
        expect(drifting.map(([, x]) => x)).toEqual([
            expect.closeTo(332.4) as number,
            expect.closeTo(333.6) as number,
        ]);
    });

    it('raises it to 40 px from the top of the screen to keep it out of his reach', () => {
        const hand = taken(330, 'Keep his cigarette out of reach');

        // 650 px at 24 a frame.
        hand.step(27);
        expect(hand.seen.at(-1)?.[2]).toBe(42);
        hand.step(2);

        expect(hand.seen.at(-1)?.[2]).toBe(40);
    });

    it('moves as fast in time on a faster screen: 10 ms frames, half the rise per frame', () => {
        const hand = play(STEAL, 10);
        hand.lands();
        hand.step(70);

        hand.step(1);

        expect(hand.seen.at(-1)).toEqual(['pointermove', 330, 678]);
    });

    it('moves away to the left from a monkey on its right', () => {
        const hand = taken(230);

        hand.step(12);

        expect(hand.seen.at(-1)?.[1]).toBeCloseTo(230 - 1.2 * 5);
        expect(hand.seen.at(-1)?.[2]).toBe(500);
    });

    it('moves away to the right from a monkey right above it', () => {
        const hand = taken(300);

        hand.step(12);

        expect(hand.seen.at(-1)?.[1]).toBeCloseTo(300 + 1.2 * 5);
    });

    it('lets go once it is no longer on the page', () => {
        const hand = taken();
        hand.step(10);

        hand.cigarette.remove();
        hand.step(1);

        expect(hand.seen.at(-1)?.[0]).toBe('pointerup');
        expect(hand.pending()).toBe(0);
    });

    it('lets go after 15 s of holding it', () => {
        const hand = taken();

        // 15 s from the press, which was at 700 ms.
        hand.step(749);
        expect(hand.seen.at(-1)?.[0]).toBe('pointermove');
        hand.step(1);

        expect(hand.seen.at(-1)?.[0]).toBe('pointerup');
        expect(hand.pending()).toBe(0);
    });
});

describe('the list', () => {
    it('labels every scenario, and says which are not what they seem', () => {
        expect(
            scenarios.map(({ label, note }) => [label, note !== undefined]),
        ).toEqual([
            ['Bomb on him', false],
            ['Bomb far from him', false],
            ['Fling him off the top', true],
            ['Fling him off a side', true],
            ['Tornado over him', false],
            ['Zero gravity on', false],
            ['Zero gravity off', false],
            ['Wreck the page', true],
            ['Rebuild', false],
            ['Rebuild in zero gravity', false],
            ...climbs.map(({ label }) => [label, true]),
            ...shows.map(({ label }) => [label, true]),
            ['Rebuild while he looks for his cigarette', true],
            ['Catch pieces in the air', true],
            ['Rebuild pressed twice', true],
            ['The board: he drags it', true],
            ['The board: he heaves it and fails', true],
            ['The board: he counts to three', true],
            ['Finale: he frames the page', true],
            ['Finale: the forgotten letter', true],
            ['Finale: he dusts his hands and lights up', true],
            ['Finale: a bow', true],
            ['The last piece: given back', true],
            ['The last piece: kept', true],
            ['He hopes nobody saw', true],
            ['Lazy rebuild now', true],
            ['He goes and sits down', true],
            ['Knock his cigarette off', true],
            ['Pieces between him and his cigarette', true],
            ['The same, and he misses every throw', true],
            ['The same, and he puts them back badly', true],
            ['Sneeze now', true],
            ['Cigarette up high', true],
            ['Steal his cigarette', true],
            ['Keep his cigarette out of reach', true],
            ['His cigarette on the name', true],
            ['His cigarette on a piece beside him', true],
            ['An airliner passes', true],
            ['A fighter jet passes', true],
            ['A jet over a crooked page', true],
            ['A squirrel passes', true],
            ['A squirrel is scared off', true],
            ['Piece hits him', true],
        ]);
        expect(scenarios.flatMap(({ note }) => (note ? [note] : []))).toEqual([
            'Real throw with the hand: eight moves up, then a release.',
            'Real throw with the hand towards the nearer edge: ten moves, then a release.',
            'Zero gravity off, on, then off: every piece is freed and falls.',
            ...climbs.map(({ note }) => note),
            'Wrecks the page, then wishes for {"opener":"stomp"} once it has settled.',
            ...shows.slice(1).map(() => expect.any(String) as string),
            'Wrecks the page and knocks it off, then asks for the rebuild 3 s later: he starts at once, and looks for it again afterwards.',
            'Wrecks the page, asks for the rebuild, then the hand catches four pieces on their way home: he answers three times, then lets it go.',
            'Wrecks the page, asks for the rebuild, and asks again 1.5 s later: he throws everything home. Under reduced motion, he only answers.',
            ...Array.from(
                { length: 3 },
                () =>
                    'Without the hologram, which projects the board: breaks the board and five pieces, and struggles in full, however few they are.',
            ),
            ...Array.from(
                { length: 4 },
                () =>
                    'Breaks six pieces, and plays it once he has put them back.',
            ),
            'Breaks six pieces, and the hand keeps one until he has asked for it for 3 s: he finishes, and bows.',
            'The same, but the hand keeps it for 8 s: he gives up after 6 s, says so, and does not bow.',
            'Starts the line of a piece he knocks loose himself, ignoring the dice and the conditions.',
            'Fires visitor.idle instead of waiting 15 s.',
            'What he does half of the time once he has tidied up by himself: he walks to the armchair of the hologram and smokes there for 90 s, or until something calls him. With no hologram, he only says so.',
            'Starts the reflex that makes it fall, ignoring the dice and the conditions.',
            'Puts the page back, lays the links in front of him, and the board where it fits, then throws his cigarette over them: he throws home the ones he meets.',
            'Where the page has room, he plants them in its side; elsewhere, and under reduced motion, they go home.',
            'Upside down, then crooked, by turns, but where one would hang over his head. They stay so until Rebuild, or until he tidies up by himself.',
            'Starts the sneeze: it only fills idle time (smoking is), so he must not be doing anything else.',
            'Knocks it off, then a tornado over him sweeps it up for 5 s, so he jumps for it while it flies. The pieces fly too.',
            'Knocks it off, then grabs it with the hand and holds it 120 px above his head, moving slowly away: he chases it, jumps and snatches it.',
            'The same, but held near the top of the screen: after 8 s he turns super-monkey and flies at it.',
            'Puts the page back, knocks it off, and the hand sets it down on the first letter: he looks up at it, jumps, grumbles, and after 8 s turns super-monkey.',
            'Puts the page back, lays a link beside him and sets his cigarette down on it: he takes it from there, and leaves the link.',
            'High in the sky, at the top of the page: about 38 s on a wide one. Well in sight, he may look up, if he is doing nothing. None under reduced motion.',
            'Low and fast: watch the page tremble, the hologram and the monkey. One, or two together. By day only, and none under reduced motion or on a weak device.',
            'Has him put the pieces between him and his cigarette back badly, then sends the jet: each that hangs badly falls six times in ten. By day only.',
            ...squirrel.map(({ note }) => note),
            'Stand-in: fires monkey.hit, there is no way to throw a piece at him.',
        ]);
    });
});
