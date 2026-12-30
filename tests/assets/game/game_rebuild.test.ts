import { describe, expect, it } from 'vitest';
import hurry from '../../../assets/game/activities/monkey/hurry';
import lazyRebuild from '../../../assets/game/activities/monkey/lazy_rebuild';
import lazyStop from '../../../assets/game/activities/monkey/lazy_stop';
import rebuild from '../../../assets/game/activities/monkey/rebuild';
import {
    wait,
    type Behaviour,
    type Run,
} from '../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import { byId, press, selectAll } from './dom';
import {
    dropBlock,
    dropLink,
    monkey,
    monkeys,
    play,
    type Playing,
} from './game_fixture';

describe('the rebuild', () => {
    const behaviours = monkeys({ rebuild, lazy_rebuild: lazyRebuild });

    it('is asked for by the page, wipes the marks and brings every piece home', () => {
        const { game, heard, run } = play({ behaviours });
        game.bomb({ x: 900, y: 100 });
        run(100);
        dropBlock();
        dropLink();
        run();
        expect(selectAll('[data-scorch]')).toHaveLength(1);

        game.rebuild();

        expect(heard('rebuild.requested')).toEqual([undefined]);
        expect(selectAll('[data-scorch]')).toHaveLength(0);
        run();
        expect(heard('item.restored')).toHaveLength(2);
        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('link').dataset.state).toBe('pinned');
    });

    it('has him push the pieces home in zero gravity, and says so once they are all there', () => {
        const { game, heard, run, browser } = play({ behaviours });
        // How many pieces were home each time he said he was done.
        const homeWhenDone: number[] = [];
        game.events.on('line.said', ({ key }) => {
            if (key === 'done') {
                homeWhenDone.push(heard('item.restored').length);
            }
        });
        game.setZeroGravity(true);
        run(60);

        game.rebuild();
        for (let i = 0; i < 4000 && homeWhenDone.length === 0; i++) {
            // Once the last flight has landed, all may be at rest while he waits: a timer wakes him.
            if (!browser.pending) {
                browser.fireTimeout();
            }
            run(1);
        }

        expect(homeWhenDone).toEqual([3]);
        expect(byId('block').dataset.state).toBe('pinned');
        expect(byId('locked').dataset.state).toBe('pinned');
    });

    it('does nothing once the game has stopped', () => {
        const { game, heard } = play({ behaviours });
        game.stop();

        game.rebuild();

        expect(heard('rebuild.requested')).toEqual([]);
    });

    it('wipes the marks when the last piece is home, whoever put it there', () => {
        const { game, run } = play();
        dropBlock();
        dropLink();
        game.bomb({ x: 900, y: 100 });
        run(100);
        expect(byId('link').dataset.state).toBe('loose');
        expect(selectAll('[data-scorch]')).toHaveLength(1);

        game.restore(0);
        expect(selectAll('[data-scorch]')).toHaveLength(1);
        game.restore(2);

        expect(selectAll('[data-scorch]')).toHaveLength(0);
    });

    it('keeps the loop awake only while he carries, not while he rests between pieces', () => {
        const resting: Behaviour = {
            id: 'monkey/resting',
            actor: 'monkey',
            kind: 'activity',
            priority: 40,
            triggers: ['visitor.idle'],
            canStart: () => true,
            *run(): Run<MonkeyRequest> {
                yield { type: 'carry', piece: 0 };
                yield { type: 'place', piece: 0 };
                yield wait(2000);
                yield { type: 'carry', piece: 2 };
                yield { type: 'place', piece: 2 };
            },
        };
        const { game, heard, browser, run } = play({ behaviours: [resting] });
        dropBlock();
        dropLink();
        run();

        game.events.emit('visitor.idle', undefined);
        run();

        // One piece is home and he rests: a game timer is all that is left, not a frame a tick.
        expect(heard('item.restored')).toHaveLength(1);
        expect(browser.pending).toBe(false);
        const [rest] = [...browser.timeouts.values()];
        expect(rest?.delay).toBeGreaterThan(0);
        expect(rest?.delay).toBeLessThanOrEqual(2000);

        browser.fireTimeout();
        run();
        expect(heard('item.restored')).toHaveLength(2);
        expect(browser.pending).toBe(false);
    });

    it('brings every piece home when a hurry cuts a lazy rebuild short, carrying', () => {
        const { game, heard, run } = play({
            behaviours: [
                ...behaviours,
                ...monkeys({ hurry, lazy_stop: lazyStop }),
            ],
        });
        dropBlock();
        dropLink();
        run();
        game.events.emit('visitor.idle', undefined);
        for (let i = 0; i < 2000 && monkey().dataset.pose !== 'carry'; i++) {
            run(1);
        }

        game.rebuild();
        run();

        expect(heard('item.restored')).toHaveLength(2);
    });
});

describe('the visitor’s silence', () => {
    // The Brain's own idle timer comes first, every 5 s: lets the game time go by, 5 timers at most.
    const untilSilence = ({ browser, heard, run }: Playing): void => {
        run();
        for (let i = 0; i < 5 && heard('visitor.idle').length === 0; i++) {
            browser.fireTimeout();
            run();
        }
    };

    it('is told fifteen seconds after the last key or press', () => {
        const playing = play();

        window.dispatchEvent(new KeyboardEvent('keydown'));
        untilSilence(playing);

        const { game, heard } = playing;
        expect(heard('visitor.idle')).toEqual([undefined]);
        expect(game.engine.clock.now()).toBeGreaterThanOrEqual(15_000);
        expect(game.engine.clock.now()).toBeLessThan(15_100);
    });

    it('counts a press, even one the page stops from bubbling', () => {
        const playing = play();
        byId('plain').addEventListener('pointerdown', (event) => {
            event.stopPropagation();
        });

        press(byId('plain'), { x: 10, y: 10 });
        untilSilence(playing);

        const { game, heard } = playing;
        expect(heard('visitor.idle')).toEqual([undefined]);
        expect(game.engine.clock.now()).toBeGreaterThanOrEqual(15_000);
    });

    it('is not told of a visitor who never touched anything', () => {
        const { game, heard, finish } = play();

        finish();

        expect(game.engine.clock.now()).toBeGreaterThan(15_000);
        expect(heard('visitor.idle')).toEqual([]);
    });

    it('has him bring home what falls in it, fifteen seconds later', () => {
        const playing = play({
            behaviours: monkeys({ lazy_rebuild: lazyRebuild }),
        });
        const { game, heard, browser, run } = playing;
        const { clock } = game.engine;
        const fell: number[] = [];
        const told: number[] = [];
        game.events.on('item.freed', () => {
            fell.push(clock.now());
        });
        game.events.on('visitor.idle', () => {
            told.push(clock.now());
        });
        window.dispatchEvent(new KeyboardEvent('keydown'));
        untilSilence(playing);
        expect(told).toHaveLength(1);

        // Asked of the game: no press of the visitor's.
        game.bomb({ x: 500, y: 250 });
        for (let i = 0; i < 10 && told.length === 1; i++) {
            run();
            browser.fireTimeout();
        }

        const [first = NaN] = fell;
        expect(told[1]).toBeGreaterThanOrEqual(first + 15_000);
        expect(told[1]).toBeLessThan(first + 15_100);
        run();
        expect(heard('item.restored')).toHaveLength(fell.length);
    });

    it('is measured from the real time of the press, not from where a sleeping clock stood', () => {
        const { heard, browser, run } = play();
        run();
        // The real time each timeout was set at, to measure the wait it asks for.
        const setAt = new Map<number, number>();
        const original = browser.timeout.bind(browser);
        browser.timeout = (callback, delay): number => {
            const handle = original(callback, delay);
            setAt.set(handle, browser.time);
            return handle;
        };
        // 4 s of real time go by while the loop sleeps, then a key.
        browser.time += 4000;
        const keyAt = browser.time;
        window.dispatchEvent(new KeyboardEvent('keydown'));
        run();
        for (let i = 0; i < 10 && heard('visitor.idle').length === 0; i++) {
            const [entry] = [...browser.timeouts];
            if (!entry) {
                break;
            }
            const [handle, timeout] = entry;
            browser.time = Math.max(
                browser.time,
                (setAt.get(handle) ?? 0) + timeout.delay,
            );
            browser.fireTimeout();
            run();
        }

        expect(heard('visitor.idle')).toEqual([undefined]);
        expect(browser.time - keyAt).toBeGreaterThanOrEqual(15_000);
    });
});
