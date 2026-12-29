import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { stayIn } from '../../../../assets/game/physics/in_page';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { MONKEY } from '../../../../assets/game/physics/world';
import { put, withMonkey } from './world_fixture';

// How fast he goes after it, from there at that speed.
const after = (
    x: number,
    speed: number,
    ready: (monkey: MonkeyBody) => void = () => undefined,
): number => {
    const { monkey, advance } = withMonkey();
    advance(5);
    put(monkey, { x, y: monkey.position.y });
    ready(monkey);
    Body.setVelocity(monkey.body, { x: speed, y: 0.1 });
    stayIn(monkey, 1000);
    expect(monkey.body.velocity.y).toBeCloseTo(0.1);
    return Math.round(monkey.body.velocity.x * 100) / 100;
};

describe('his own moves', () => {
    it('end at the sides of the page', () => {
        expect(after(30, -20)).toBe(-10);
        expect(after(970, 20)).toBe(10);
        expect(after(20, -5)).toBe(0);
        expect(after(500, 20)).toBe(20);
        expect(after(30, -10)).toBe(-10);
    });

    it('bring him back in no faster than he went out', () => {
        expect(after(10, -3)).toBe(-3);
        expect(after(10, -10)).toBe(-10);
        expect(after(10, -11)).toBe(10);
        expect(after(990, 3)).toBe(3);
    });

    it('end there in a jump too, not on the road where he is sent out', () => {
        const jumps = (monkey: MonkeyBody): void => {
            monkey.launch(0, -5);
        };
        const goes = (monkey: MonkeyBody): void => {
            monkey.goTo(-200, 3);
        };
        expect(after(30, -20, jumps)).toBe(-10);
        expect(after(30, -20, goes)).toBe(-20);
    });

    it('are not those of a blast, nor those of who is away', () => {
        const flies = (monkey: MonkeyBody): void => {
            monkey.fly({ x: 0, y: 0 });
        };
        const leaves = (monkey: MonkeyBody): void => {
            monkey.launch(0, -5);
            monkey.recede(monkey.position, 0.5);
        };
        expect(after(30, -20, flies)).toBe(-20);
        expect(after(30, -20, leaves)).toBe(-20);
    });
});

describe('at each step of the world', () => {
    it('he slides no further than the side of the page, but the hand takes him over it', () => {
        const { world, monkey, advance } = withMonkey();
        advance(5);
        put(monkey, { x: 24, y: monkey.position.y });
        Body.setVelocity(monkey.body, { x: -6, y: 0 });
        advance(3);
        expect(monkey.position.x).toBeGreaterThan(19);

        world.grab(MONKEY, monkey.position);
        world.drag({ x: -30, y: monkey.position.y });
        advance(20);
        expect(monkey.position.x).toBeLessThan(10);
    });
});
