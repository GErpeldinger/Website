import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import smoke from '../../../assets/game/activities/monkey/smoke';
import type { Outcome } from '../../../assets/game/ports/motor';
import type { Spot } from '../../../assets/game/ports/scenery';
import { visitorActions } from '../../../assets/game/ports/visitor_actions';
import { byId, lift, move, press, select, selectAll, take } from './dom';
import {
    dropBlock,
    dropLink,
    monkey,
    monkeys,
    play,
    type Playing,
} from './game_fixture';

describe('starting', () => {
    it('pins every piece and costs no frame while nothing happens', () => {
        const { browser } = play();

        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('locked').dataset.state).toBe('pinned');
        expect(byId('link').dataset.state).toBe('pinned');
        expect(byId('plain').hasAttribute('data-state')).toBe(false);
        expect(browser.requested).toBe(0);
    });

    it('runs one frame, then sleeps until the Brain’s idle timer, so he can smoke on a still page', () => {
        const { browser, game } = play({
            settle: false,
            behaviours: monkeys({ smoke }),
        });

        expect(browser.pending).toBe(true);
        browser.frame(16);
        expect(browser.pending).toBe(false);
        expect([...browser.timeouts.values()].map((t) => t.delay)).toEqual([
            5000 - 16,
        ]);
        expect(monkey().dataset.pose).not.toBe('smoke');

        browser.fireTimeout();

        expect(game.engine.clock.now()).toBe(5000);
        expect(monkey().dataset.pose).toBe('smoke');
        expect(byId('block').dataset.state).toBe('pinned');
    });
});

describe('a word that comes apart', () => {
    const word =
        '<b data-split="block" data-physics="block"><span>w</span></b>';
    const pieces = (): string[] =>
        selectAll('b, b span').flatMap(({ dataset: { physics, state } }) =>
            physics ? [`${physics} ${String(state)}`] : [],
        );

    it('is one piece or its letters by the size of the page, measured again with it', () => {
        const { run, resize } = play({ more: word });
        expect(pieces()).toEqual(['letter pinned']);

        const { innerWidth } = window;
        onTestFinished(() => {
            window.innerWidth = innerWidth;
        });
        window.innerWidth = 700;
        resize({ width: 700 });
        run();

        expect(pieces()).toEqual(['block pinned']);
    });

    it('is whole again once the game stops', () => {
        const { game } = play({ more: word });

        game.stop();

        expect(pieces()).toEqual(['block undefined']);
    });
});

describe('an unknown piece', () => {
    it('is ignored by the page updates', () => {
        const { game } = play();

        game.events.emit('item.freed', { id: 99, kind: 'block', by: 'grab' });
        game.events.emit('item.restored', { id: 99, kind: 'block' });

        expect(byId('block').dataset.state).toBe('pinned');
    });
});

describe('resizing', () => {
    it('measures the page again once a new width settles', () => {
        const { browser, run, resize } = play();
        dropBlock();
        run();
        expect(byId('block').dataset.state).toBe('loose');

        resize({ width: 700 });
        expect(browser.pending).toBe(true);
        run(8);
        expect(byId('block').dataset.state).toBe('loose');
        run();

        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('block').style.transform).toBe('');
        expect(browser.pending).toBe(false);
    });

    it('waits for the resizing to stop', () => {
        const { run, resize } = play();
        dropBlock();
        run();
        resize({ width: 700 });
        run(8);
        resize({ width: 650 });
        run(8);

        expect(byId('block').dataset.state).toBe('loose');
        run();
        expect(byId('block').dataset.state).toBe('pinned');
    });

    it('lets go of what is held, and wipes the marks, on the new layout', () => {
        const { game, heard, run, resize } = play();
        game.bomb({ x: 900, y: 100 });
        run();
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        resize({ width: 700 });
        run();

        expect(selectAll('[data-scorch]')).toHaveLength(0);
        expect(heard('item.dropped')).toHaveLength(1);
        expect(byId('block').dataset.state).toBe('pinned');
    });

    it('leaves nothing to repair, so a Rebuild counts no repair', () => {
        const { game, heard, run, resize } = play();
        const counted: string[] = [];
        visitorActions(game.events, (action) => counted.push(action));
        game.setZeroGravity(true);
        run(60);
        expect(heard('item.freed')).not.toHaveLength(0);

        resize({ width: 700 });
        run();
        game.rebuild();
        run();

        expect(heard('page.measured')).toHaveLength(1);
        expect(counted).toEqual([]);
    });

    it('listens to the resize until the game stops', () => {
        const listen = vi.spyOn(window, 'addEventListener');

        play();

        const calls = listen.mock.calls.filter(([type]) => type === 'resize');
        // The game's own, and the monkey's for his bubble.
        expect(calls).toHaveLength(2);
        for (const call of calls) {
            const options = call[2] as AddEventListenerOptions | undefined;
            expect(options?.signal).toBeInstanceOf(AbortSignal);
        }
    });

    it('measures again when only the height changed and the ground moved with it', () => {
        const { run, resize } = play();
        dropBlock();
        run();

        resize({ floor: 600 });
        run();

        expect(byId('block').dataset.state).toBe('pinned');
    });

    it('owes no rebuild once the layout is back to the built one', () => {
        const { browser, run, resize } = play();
        dropBlock();
        run();

        resize({ floor: 600 });
        run(3);
        resize({ floor: 800 });
        run();

        expect(byId('block').dataset.state).toBe('loose');
        expect(browser.pending).toBe(false);
    });

    it('ends a bomb the rebuild put out, and leaves the hand free', () => {
        const { game, heard, run, resize } = play();
        game.bomb({ x: 900, y: 100 });
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });

        resize({ width: 700 });
        run();

        expect(heard('bomb.cancelled')).toEqual([{ id: 1 }]);
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });
        expect(heard('item.grabbed')).toHaveLength(2);
    });

    describe('when the page asks for other pieces', (): void => {
        const without = (id: string) => (): void => {
            byId(id).removeAttribute('data-physics');
        };

        it('measures it at once while it is whole', (): void => {
            const { game, browser, heard, run } = play();
            game.reshape(without('locked'));
            run();

            expect(heard('page.measured')).toHaveLength(1);
            expect(browser.pending).toBe(false);
            game.setZeroGravity(true);
            run(60);
            expect(byId('locked').dataset.state).toBeUndefined();
            expect(byId('block').dataset.state).toBe('loose');
        });

        it('measures it at once while the monkey is in the background', (): void => {
            const { game, heard, run, ask } = play();
            game.showScenery({
                names: ['bench'],
                place: () => ({
                    length: 100,
                    at: (): Spot => ({ x: 300, y: 700, size: 0.5 }),
                    rest: { x: 300, y: 600, size: 0.5 },
                    pose: 'sit',
                }),
            });
            expect(game.inBackground).toBe(false);
            ask({ type: 'visit', place: 'bench' });
            run();
            expect(game.inBackground).toBe(true);
            game.reshape(without('locked'));
            run();

            expect(heard('page.measured')).toHaveLength(1);
            expect(monkey().dataset.pose).toBe('sit');
        });

        it('waits until every piece is home', (): void => {
            const { game, heard, run } = play();
            dropLink();
            run();
            const change = vi.fn();
            game.reshape(change);
            run();
            expect(change).not.toHaveBeenCalled();
            expect(heard('page.measured')).toEqual([]);

            game.restore(2);
            run();
            expect(change).toHaveBeenCalledTimes(1);
            expect(heard('page.measured')).toHaveLength(1);
        });

        it.each<[string, (playing: Playing) => void]>([
            [
                'a bomb',
                ({ game }): void => {
                    game.bomb({ x: 900, y: 100 });
                },
            ],
            [
                'a tornado',
                ({ game }): void => {
                    game.tornado({ x: 900, y: 100 });
                },
            ],
            [
                'the hand',
                (): void => {
                    take(monkey(), { x: 64, y: 760 }, { x: 90, y: 700 });
                },
            ],
            [
                'zero gravity',
                ({ game }): void => {
                    game.setZeroGravity(true);
                    // Home again, each piece stays there, with nothing to hold it.
                    for (const id of [0, 1, 2]) {
                        game.restore(id);
                    }
                },
            ],
            [
                'the monkey in the air',
                ({ ask }): void => {
                    ask({ type: 'jump', vx: 0, vy: -8 });
                },
            ],
            [
                'the monkey on a piece',
                ({ run }): void => {
                    // Lowered until his soles are just over the block, then let go, still.
                    press(monkey(), { x: 64, y: 760 });
                    move({ x: 64, y: 180, time: 90 });
                    run(120);
                    move({ x: 500, y: 180, time: 2090 });
                    run(120);
                    for (let y = 180; y <= 236; y += 4) {
                        move({ x: 500, y, time: 4090 });
                        run(10);
                    }
                    lift({ x: 500, y: 236, time: 8090 });
                    run();
                    expect(byId('block').dataset.state).not.toBe('loose');
                },
            ],
            [
                'the monkey out of the page',
                ({ run }): void => {
                    // Slowly: he slides past the edge and stands there.
                    press(monkey(), { x: 64, y: 760 });
                    move({ x: 0, y: 750, time: 90 });
                    lift({ x: 0, y: 750, time: 90 });
                    run();
                },
            ],
            [
                'his cigarette',
                ({ ask }): void => {
                    ask({ type: 'lose', cause: 'hit' });
                },
            ],
        ])('waits for %s', (_what, start) => {
            const playing = play();
            start(playing);
            const change = vi.fn();
            playing.game.reshape(change);
            playing.run(5);
            expect(change).not.toHaveBeenCalled();
        });

        it('only does the last thing asked', (): void => {
            const { game, run } = play();
            dropLink();
            run();
            const first = vi.fn();
            const last = vi.fn();
            game.reshape(first);
            game.reshape(last);
            game.restore(2);
            run();
            expect(first).not.toHaveBeenCalled();
            expect(last).toHaveBeenCalledTimes(1);
        });
    });

    describe('when the device is turned over, its notch on the other side', () => {
        const { style } = document.documentElement;
        const notch = (left: string, right: string): void => {
            style.setProperty('--safe-left', left);
            style.setProperty('--safe-right', right);
        };
        const turn = (): void => {
            screen.orientation.dispatchEvent(new Event('change'));
        };
        afterEach(() => {
            document.documentElement.removeAttribute('style');
        });

        it('measures the page again, whose size is the same', () => {
            notch('40px', '0px');
            const { browser, heard, run } = play();
            dropBlock();
            run();

            turn();
            // The browser may only say after it where the notch is.
            run(3);
            notch('0px', '40px');
            run();

            expect(byId('block').dataset.state).toBe('pinned');
            expect(heard('page.measured')).toHaveLength(1);
            expect(browser.pending).toBe(false);
        });

        it('still does when a resize that changes nothing comes in between', () => {
            notch('40px', '0px');
            const { heard, run, resize } = play();
            turn();
            resize({});
            notch('0px', '40px');
            run();
            expect(heard('page.measured')).toHaveLength(1);

            // It owes nothing after that.
            resize({});
            notch('40px', '0px');
            run();
            expect(heard('page.measured')).toHaveLength(1);
        });

        it('leaves it as it is when the notch covers as much of each side', () => {
            notch('40px', '40px');
            const { browser, heard, run } = play();
            dropBlock();
            run();

            turn();
            run();

            expect(byId('block').dataset.state).toBe('loose');
            expect(heard('page.measured')).toEqual([]);
            expect(browser.pending).toBe(false);
        });

        it('measures it once when its size changes too', () => {
            const { heard, run, resize } = play();
            resize({ width: 700 });
            turn();
            run();
            expect(heard('page.measured')).toHaveLength(1);

            turn();
            resize({ width: 1000 });
            run();
            expect(heard('page.measured')).toHaveLength(2);
        });

        it('listens to it until the game stops', () => {
            const listen = vi.spyOn(screen.orientation, 'addEventListener');
            const { game, browser } = play();
            const signal = (
                listen.mock.calls[0]?.[2] as AddEventListenerOptions
            ).signal;
            expect(signal?.aborted).toBe(false);

            game.stop();
            turn();

            expect(signal?.aborted).toBe(true);
            expect(browser.requested).toBe(0);
        });
    });

    it('ignores a resize that changes neither the width nor the floor', () => {
        const { browser, run, resize } = play();
        dropBlock();
        run();

        resize({});

        expect(browser.pending).toBe(false);
        expect(byId('block').dataset.state).toBe('loose');
    });
});

describe('stopping', () => {
    it('hands the page back as the server rendered it', () => {
        const { game, browser, run } = play();
        take(byId('block'), { x: 500, y: 300 }, { x: 560, y: 300 });
        game.bomb({ x: 900, y: 100 });
        run(100);

        game.stop();

        for (const id of ['block', 'locked', 'link']) {
            expect(byId(id).hasAttribute('data-state')).toBe(false);
            expect(byId(id).style.transform).toBe('');
        }
        expect(select('main').style.translate).toBe('');
        expect(selectAll('[data-scorch]')).toHaveLength(0);
        expect(browser.pending).toBe(false);
        expect(browser.watching).toBe(false);
    });

    it('detaches the pointer, the resize and the effects', () => {
        const { game, browser, log, resize } = play();
        game.stop();
        log.length = 0;

        press(byId('block'), { x: 500, y: 300 });
        move({ x: 560, y: 300 });
        resize({ width: 700 });
        game.bomb({ x: 500, y: 300 });
        game.tornado({ x: 500, y: 300 });
        game.setZeroGravity(true);
        game.restore(0);
        game.rebuild();

        expect(log).toEqual([]);
        expect(browser.requested).toBe(0);
    });

    it('stops listening to its own events, so a late event touches nothing', () => {
        const { game } = play();
        game.stop();

        game.events.emit('item.freed', { id: 0, kind: 'block', by: 'grab' });
        game.events.emit('bomb.exploded', {
            id: 1,
            at: { x: 1, y: 1 },
            radius: 1,
            freed: [],
        });

        expect(byId('block').hasAttribute('data-state')).toBe(false);
        expect(selectAll('[data-scorch]')).toHaveLength(0);
    });

    it('can be stopped twice', () => {
        const { game } = play();
        game.stop();

        expect(() => {
            game.stop();
        }).not.toThrow();
    });

    it('ends what was going on, for the systems that listen', () => {
        const { game, log } = play();
        game.tornado({ x: 500, y: 300 });
        game.setZeroGravity(true);
        log.length = 0;

        game.stop();

        expect(log.map((entry) => entry.name)).toEqual([
            'tornado.ended',
            'gravity.changed',
        ]);
    });
});

describe('climbing', () => {
    it('is asked for by its points, and the way if there is one to go by', () => {
        const { game, heard } = play();
        const to = [{ x: 500, y: 280 }];
        game.climb(to);
        game.climb(to, 'pipe');
        expect(heard('climb.wished')).toEqual([
            { to, by: undefined },
            { to, by: 'pipe' },
        ]);
    });

    it('is no higher than twice himself under reduced motion', () => {
        const goes = (reducedMotion: boolean): Outcome[] => {
            const { ask, resize, run } = play({ reducedMotion });
            resize({ floor: 870 });
            run();
            const outcomes = ask({
                type: 'go',
                to: { rest: { x: 500, y: 590 } },
            });
            run(20);
            return outcomes;
        };
        expect(goes(false)).toEqual([]);
        expect(goes(true)).toEqual(['failed']);
    });
});
