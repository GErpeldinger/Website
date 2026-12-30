import { afterEach, describe, expect, it, vi } from 'vitest';
import { handOf } from '../../../../assets/game/input/hand';
import type { InputHooks } from '../../../../assets/game/input/input';
import { measurePieces } from '../../../../assets/game/page/page';
import { CIGARETTE } from '../../../../assets/game/physics/world';
import { byId, rect } from '../dom';

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

const HIM = 77;
const world = {
    cigaretteNear: vi.fn(),
    grab: vi.fn(),
    drag: vi.fn(),
    release: vi.fn(),
    aim: vi.fn(),
};
const monkey = { pick: vi.fn() };
const wake = vi.fn();
const after = vi.fn();
const at = { x: 30, y: 40 };

const hand = (): InputHooks => {
    vi.resetAllMocks();
    monkey.pick.mockReturnValue(HIM);
    world.cigaretteNear.mockReturnValue(false);
    document.body.innerHTML = `<b id="piece" data-physics="letter">a</b>
        <b id="locked" data-physics="letter" data-grabbable="false">b</b>
        <a id="link" data-physics="link">c</a>
        <button id="control"></button><p id="plain"></p>`;
    const measured = measurePieces(document.body, { x: 0, y: 0 });
    return handOf({ scene: () => ({ measured, world }), monkey, wake, after });
};

describe('what the hand takes', () => {
    it('is the piece under the press, if it can be taken', () => {
        const hooks = hand();

        expect(hooks.pick(byId('piece'), at, 'mouse')).toBe(0);
        expect(hooks.pick(byId('locked'), at, 'mouse')).toBeUndefined();
        expect(monkey.pick).not.toHaveBeenCalled();
    });

    it('is him, or what is on him, where there is no piece', () => {
        const hooks = hand();

        expect(hooks.pick(byId('plain'), at, 'touch')).toBe(HIM);
        expect(monkey.pick).toHaveBeenCalledExactlyOnceWith(
            byId('plain'),
            at,
            'touch',
        );
    });

    it('is nothing on a control', () => {
        const hooks = hand();
        world.cigaretteNear.mockReturnValue(true);

        expect(hooks.pick(byId('control'), at)).toBeUndefined();
    });

    it('is first of all the cigarette on the ground', () => {
        const hooks = hand();
        world.cigaretteNear.mockReturnValue(true);

        expect(hooks.pick(byId('piece'), at)).toBe(CIGARETTE);
        expect(world.cigaretteNear).toHaveBeenCalledWith(at);
        // The browser's own drag says no place.
        expect(hooks.pick(byId('piece'))).toBe(0);
    });
});

describe('what the hand does', () => {
    it('is done by the physics', () => {
        const hooks = hand();
        world.grab.mockReturnValue(true);

        expect(hooks.grab(0, at)).toBe(true);
        expect(world.grab).toHaveBeenCalledWith(0, at);
        hooks.drag(at);
        expect(world.drag).toHaveBeenCalledWith(at);
        hooks.release(at);
        expect(world.release).toHaveBeenCalledWith(at);
        hooks.aim(3);
        expect(world.aim).toHaveBeenCalledWith(3);
        hooks.wake();
        expect(wake).toHaveBeenCalledOnce();
    });

    it('knows a link, whose press can be a click', () => {
        const hooks = hand();

        expect(hooks.isLink(2)).toBe(true);
        expect(hooks.isLink(0)).toBe(false);
        expect(hooks.isLink(CIGARETTE)).toBe(false);
    });

    it('waits by the clock of the game', () => {
        const hooks = hand();
        const then = vi.fn();

        hooks.after(500, then);
        expect(after).toHaveBeenCalledExactlyOnceWith(500, then);
    });

    it('takes an open card by its place', () => {
        const hooks = hand();
        const piece = byId('piece');
        piece.innerHTML = '<i id="face"></i>';
        piece.dataset.state = 'pinned';
        byId('face').getBoundingClientRect = (): DOMRect => rect(0, 0, 90, 44);

        hooks.grab(0, { x: 50, y: 0 });
        expect(world.grab).toHaveBeenCalledWith(0, { x: 5, y: 0 });
    });
});
