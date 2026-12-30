import { describe, expect, it, vi } from 'vitest';
import { byId, move, select, selectAll } from './dom';
import { play, start } from './game_fixture';

describe('the bomb', () => {
    it('blows after its fuse, frees what is near, marks the page and shakes it', () => {
        const { game, heard, run } = play();

        game.bomb({ x: 640, y: 330 });
        expect(heard('bomb.placed')).toHaveLength(1);
        run(88);
        expect(heard('bomb.exploded')).toEqual([]);
        run(4);

        expect(heard('bomb.exploded')).toHaveLength(1);
        // The bomb fell to the floor beside the link, 185 px under it and 485 under the block.
        expect(byId('link').dataset.state).toBe('loose');
        expect(byId('block').dataset.state).toBe('pinned');
        expect(selectAll('[data-scorch]')).toHaveLength(1);
        expect(select('main').style.translate).not.toBe('');
    });

    it('lets the shake die down before the loop stops', () => {
        const { game, browser, run } = play();
        game.bomb({ x: 500, y: 330 });

        run();

        expect(browser.pending).toBe(false);
        expect(select('main').style.translate).toBe('');
    });

    it.each([
        ['on the lite tier', { tier: 'lite' }],
        ['under reduced motion', { reducedMotion: true }],
    ] as const)('does not shake %s, but still blows', (_when, options) => {
        const { game, heard, run } = play(options);

        game.bomb({ x: 500, y: 330 });
        run(100);

        expect(heard('bomb.exploded')).toHaveLength(1);
        expect(select('main').style.translate).toBe('');
        expect(selectAll('[data-scorch]')).toHaveLength(1);
    });

    it('leaves its mark in the scene, outside what the shake moves', () => {
        const { game, run } = play();

        game.bomb({ x: 500, y: 330 });
        run(100);

        const layer = select('[data-scorch]').parentElement;
        expect(layer?.parentElement?.id).toBe('scene');
    });

    it('has it gone by itself, the loop asleep meanwhile', () => {
        const { game, run, finish } = play();
        game.bomb({ x: 500, y: 330 });
        run(92);
        expect(selectAll('[data-scorch]')).toHaveLength(1);
        finish();
        expect(selectAll('[data-scorch]')).toHaveLength(0);
    });

    it('keeps at most 12 marks, and wipes them on request', () => {
        const { game, run } = play();
        for (let i = 0; i < 3; i++) {
            for (const x of [100, 300, 500, 700, 900]) {
                game.bomb({ x, y: 100 });
            }
            run(100);
        }
        expect(selectAll('[data-scorch]')).toHaveLength(12);

        game.clearScorches();

        expect(selectAll('[data-scorch]')).toHaveLength(0);
    });
});

describe('the bomb drawn', () => {
    it('shows each bomb in the scene, at its body, burning down its fuse', () => {
        const { game, run } = play();

        game.bomb({ x: 500, y: 330 });
        run(30);

        expect(selectAll('[data-bomb]')).toHaveLength(1);
        const bomb = select('[data-bomb]');
        expect(bomb.parentElement?.id).toBe('scene');
        expect(bomb.style.transform).toMatch(/^translate\(/);
        expect(Number(bomb.style.getPropertyValue('--fuse-left'))).toBeLessThan(
            0.7,
        );
    });

    it('takes the bomb away as it blows, and shows the blast in its place', () => {
        const { game, run } = play();
        game.bomb({ x: 500, y: 330 });

        run(93);

        expect(selectAll('[data-bomb]')).toHaveLength(0);
        expect(selectAll('[data-blast]')).toHaveLength(1);
        expect(selectAll('[data-part="ring"]')).toHaveLength(1);
        // The blast's radius is 30% of the page, 300 px here.
        expect(select('[data-part="ring"]').style.width).toBe('600px');
        expect(selectAll('[data-part="flash"]')).toHaveLength(1);
    });

    it('removes the blast once it is over, and lets the loop sleep', () => {
        const { game, browser, finish } = play();
        game.bomb({ x: 500, y: 330 });

        finish();

        expect(selectAll('[data-blast]')).toHaveLength(0);
        expect(browser.pending).toBe(false);
    });

    it('takes a bomb the rebuild put out away, without a blast', () => {
        const { game, run, resize } = play();
        game.bomb({ x: 900, y: 100 });
        run(5);
        expect(selectAll('[data-bomb]')).toHaveLength(1);

        resize({ width: 700 });
        run();

        expect(selectAll('[data-bomb]')).toHaveLength(0);
        expect(selectAll('[data-blast]')).toHaveLength(0);
    });

    it('wipes the bombs and blasts when the game stops', () => {
        const { game, run } = play();
        game.bomb({ x: 900, y: 100 });
        game.bomb({ x: 800, y: 100 });
        run(93);
        game.bomb({ x: 700, y: 100 });
        run(5);
        expect(selectAll('[data-blast]')).toHaveLength(2);

        game.stop();

        expect(selectAll('[data-bomb]')).toHaveLength(0);
        expect(selectAll('[data-blast]')).toHaveLength(0);
    });

    it('draws a still spark and a lone glow under reduced motion', () => {
        const { game, run } = play({ reducedMotion: true });
        game.bomb({ x: 500, y: 330 });
        run(30);

        expect(select('[data-bomb]').hasAttribute('data-still')).toBe(true);

        run(63);
        expect(selectAll('[data-part="fade"]')).toHaveLength(1);
        expect(selectAll('[data-part="ring"]')).toHaveLength(0);
        expect(selectAll('[data-part="flash"]')).toHaveLength(0);
        expect(selectAll('[data-part="ember"]')).toHaveLength(0);
    });
});

describe('aim', () => {
    it('answers the centre of the piece nearest the middle of the view', () => {
        const { game } = play();

        expect(game.aim({ x: 0, y: 0, width: 1000, height: 800 })).toEqual({
            x: 500,
            y: 300,
        });
    });

    it('answers the middle of the view when no piece is in it', () => {
        const { game } = play();

        expect(game.aim({ x: 0, y: 5000, width: 1000, height: 800 })).toEqual({
            x: 500,
            y: 5400,
        });
    });

    it('lets a tornado fired there reach the piece, with no pointer to follow', () => {
        const { game, run } = play();

        game.tornado(game.aim({ x: 0, y: 0, width: 1000, height: 800 }));
        run(100);

        expect(byId('block').dataset.state).toBe('loose');
    });
});

describe('the tornado', () => {
    it('sweeps the page for 5.2 s, then lets it settle', () => {
        const { game, heard, browser, run } = play({ tier: 'full' });

        game.tornado({ x: 500, y: 300 });
        expect(heard('tornado.started')).toEqual([{ x: 500 }]);
        run(280);
        expect(heard('tornado.ended')).toEqual([]);
        expect(byId('block').dataset.state).toBe('loose');
        run(60);

        expect(heard('tornado.ended')).toEqual([undefined]);
        run();
        expect(browser.pending).toBe(false);
    });

    it('draws a funnel in the scene while it sweeps, and takes it away after', () => {
        const { game, run, finish } = play();

        game.tornado({ x: 500, y: 300 });
        run(30);
        expect(selectAll('[data-tornado]')).toHaveLength(1);
        const funnel = select('[data-tornado]');
        expect(funnel.parentElement?.id).toBe('scene');
        expect(funnel.style.transform).toMatch(/^translate\(/);
        expect(funnel.hasAttribute('data-ending')).toBe(false);

        run(300);
        expect(funnel.hasAttribute('data-ending')).toBe(true);

        finish();
        expect(selectAll('[data-tornado]')).toHaveLength(0);
    });

    it('wipes the funnel when the game stops', () => {
        const { game, run } = play();
        game.tornado({ x: 500, y: 300 });
        run(30);

        game.stop();

        expect(selectAll('[data-tornado]')).toHaveLength(0);
    });

    it('follows the pointer', () => {
        const { game, run } = play();
        game.tornado({ x: 100, y: 300 });
        move({ x: 480, y: 300 });

        run(200);

        expect(byId('link').dataset.state).toBe('loose');
    });

    it.each([
        ['on the lite tier', { tier: 'lite' }],
        ['under reduced motion', { reducedMotion: true }],
    ] as const)('does not blow %s', (_when, options) => {
        const { game, heard, browser, run } = play(options);

        game.tornado({ x: 500, y: 300 });

        expect(heard('tornado.started')).toEqual([]);
        expect(byId('block').dataset.state).toBe('pinned');
        expect(browser.pending).toBe(true);
        run(30);
        expect(selectAll('[data-tornado]')).toHaveLength(0);
    });

    it('reads the reduced motion preference of the browser by default', () => {
        document.body.innerHTML = '<main></main>';
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
        } as MediaQueryList);
        const game = start();
        const started = vi.fn();
        game.events.on('tornado.started', started);

        game.tornado({ x: 500, y: 300 });

        expect(started).not.toHaveBeenCalled();
    });
});

describe('zero gravity', () => {
    it('frees and floats the pieces, with the real random by default', () => {
        document.body.innerHTML =
            '<main><p id="a" data-physics="block">a</p></main>';
        const game = start({ reducedMotion: false });
        const changed = vi.fn();
        game.events.on('gravity.changed', changed);

        game.setZeroGravity(true);

        expect(changed).toHaveBeenCalledExactlyOnceWith({ zero: true }, 'game');
        expect(byId('a').dataset.state).toBe('loose');
    });

    it('keeps the loop alive while it floats and stops it when it ends', () => {
        const { game, browser, run } = play();
        game.setZeroGravity(true);
        run(200);
        expect(browser.pending).toBe(true);

        game.setZeroGravity(false);
        run();

        expect(browser.pending).toBe(false);
    });
});
