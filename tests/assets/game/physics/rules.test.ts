import { describe, expect, it } from 'vitest';
import {
    canCatch,
    blastRadius,
    exitSide,
    LEFT_AFTER,
    outOfArm,
    outOfJump,
    WITHHELD_AFTER,
    isCalm,
    holdsUp,
    hurtsMonkey,
    isGrounded,
    isHardHit,
    isOnFloor,
    isStride,
    isThrow,
    Stillness,
} from '../../../../assets/game/physics/rules';

// Each rule is a threshold: its boundary is tested on both sides.
const PAGE = { width: 1000, floor: 700 };

describe('isHardHit', () => {
    it('counts a relative speed of 7 px per step and more', () => {
        expect(isHardHit(6.99)).toBe(false);
        expect(isHardHit(7)).toBe(true);
    });
});

describe('hurtsMonkey', () => {
    it('counts a hit of 7 px per step and more, like any piece', () => {
        expect(hurtsMonkey(6.99, false, 1)).toBe(false);
        expect(hurtsMonkey(7, false, 1)).toBe(true);
    });

    it('counts the floor, or a pinned piece, only from a fall of 10 px per step', () => {
        expect(hurtsMonkey(9.99, true, 1)).toBe(false);
        expect(hurtsMonkey(10, true, 1)).toBe(true);
        expect(hurtsMonkey(7, true, 1)).toBe(false);
    });
});

describe('isGrounded', () => {
    // The soles of his feet are at 700 on a page whose floor is 700.
    it('holds on the floor, neither falling nor rising', () => {
        expect(isGrounded(0, 700, 700, false)).toBe(true);
        expect(isGrounded(0.79, 700, 700, false)).toBe(true);
        expect(isGrounded(-0.79, 700, 700, false)).toBe(true);
        expect(isGrounded(0.8, 700, 700, false)).toBe(false);
        expect(isGrounded(-0.8, 700, 700, false)).toBe(false);
    });

    it('holds within 6 px of the floor', () => {
        expect(isGrounded(0, 694, 700, false)).toBe(true);
        expect(isGrounded(0, 693.9, 700, false)).toBe(false);
    });

    it('holds higher up only when something holds him up, never at the top of a hop', () => {
        expect(isGrounded(0, 500, 700, true)).toBe(true);
        expect(isGrounded(0, 500, 700, false)).toBe(false);
        expect(isGrounded(1, 500, 700, true)).toBe(false);
    });
});

describe('isStride', () => {
    it.each([
        [3, 3, true],
        [-3, 0, true],
        [3.1, 0, false],
        [-3.1, 0, false],
        [0, 3.1, false],
        [0, -9, true],
        [0, -9.1, false],
    ])('of his legs at 3, his hop at 9: %d along, %d down: %s', (x, y, is) => {
        expect(isStride({ x, y }, 3, -9)).toBe(is);
    });
});

describe('holdsUp', () => {
    it('needs a push steeper than 45 degrees, up or down as the sides are named', () => {
        expect(holdsUp(0.71, 700, 600)).toBe(true);
        expect(holdsUp(-0.71, 700, 600)).toBe(true);
        expect(holdsUp(0.7, 700, 600)).toBe(false);
        expect(holdsUp(0.2, 700, 600)).toBe(false);
    });

    it('needs the other body below his centre, not level with it or above', () => {
        expect(holdsUp(1, 600.1, 600)).toBe(true);
        expect(holdsUp(1, 600, 600)).toBe(false);
        expect(holdsUp(1, 500, 600)).toBe(false);
    });
});

describe('isThrow', () => {
    it('counts a release speed of 4 px per step and more', () => {
        expect(isThrow(3.99)).toBe(false);
        expect(isThrow(4)).toBe(true);
    });
});

describe('canCatch', () => {
    it('is under 13 px per step: the end of a long drag, not a throw', () => {
        expect(canCatch(12.99)).toBe(true);
        expect(canCatch(13)).toBe(false);
    });
});

describe('isCalm', () => {
    it('needs both the speed and the spin below their limits', () => {
        expect(isCalm(0.19, 0.019)).toBe(true);
        expect(isCalm(0.2, 0.019)).toBe(false);
        expect(isCalm(0.19, 0.02)).toBe(false);
        expect(isCalm(0.2, 0.02)).toBe(false);
    });
});

describe('Stillness', () => {
    it('holds from the start, so a page nobody touched costs no frame', () => {
        expect(new Stillness(3).holds).toBe(true);
    });

    it('holds again after the required number of calm steps in a row', () => {
        const stillness = new Stillness(3);
        stillness.disturb();

        stillness.observe(true);
        stillness.observe(true);
        expect(stillness.holds).toBe(false);
        stillness.observe(true);
        expect(stillness.holds).toBe(true);
    });

    it('starts counting again after a step that was not calm', () => {
        const stillness = new Stillness(3);
        stillness.disturb();
        stillness.observe(true);
        stillness.observe(true);

        stillness.observe(false);
        stillness.observe(true);
        stillness.observe(true);
        expect(stillness.holds).toBe(false);
        stillness.observe(true);
        expect(stillness.holds).toBe(true);
    });

    it('is disturbed by anything that moves a body outside a step', () => {
        const stillness = new Stillness(2);
        stillness.disturb();
        expect(stillness.holds).toBe(false);
    });
});

describe('blastRadius', () => {
    it('is 30% of the page width, kept between 220 and 340 px', () => {
        expect(blastRadius(500)).toBe(220);
        expect(blastRadius(733)).toBe(220);
        expect(blastRadius(1000)).toBe(300);
        expect(blastRadius(1134)).toBe(340);
        expect(blastRadius(3000)).toBe(340);
    });
});

describe('the cigarette out of his reach', () => {
    it('is more than 285 px over his head, standing 70 px tall on the floor', () => {
        expect(outOfJump(345, PAGE)).toBe(false);
        expect(outOfJump(344.9, PAGE)).toBe(true);
    });

    it('is more than 30 px over it where a piece stops his jump', () => {
        expect(outOfArm(600, PAGE)).toBe(false);
        expect(outOfArm(599.9, PAGE)).toBe(true);
    });

    it('is withheld after 8 s of game time', () => {
        expect(WITHHELD_AFTER).toBe(8000);
    });
});

describe('exitSide', () => {
    it('is undefined while any of him is inside the sides, or half of him under the top', () => {
        expect(exitSide({ x: 500, y: 300 }, PAGE)).toBeUndefined();
        expect(exitSide({ x: -20, y: 300 }, PAGE)).toBeUndefined();
        expect(exitSide({ x: 1020, y: 300 }, PAGE)).toBeUndefined();
        expect(exitSide({ x: 500, y: 0 }, PAGE)).toBeUndefined();
    });

    it('is the side his whole body went past, or the top once half of it did', () => {
        expect(exitSide({ x: -20.1, y: 300 }, PAGE)).toBe('left');
        expect(exitSide({ x: 1020.1, y: 300 }, PAGE)).toBe('right');
        expect(exitSide({ x: 500, y: -0.1 }, PAGE)).toBe('top');
    });

    it('prefers a side to the top, as he falls beyond the floor’s end', () => {
        expect(exitSide({ x: -25, y: -50 }, PAGE)).toBe('left');
        expect(exitSide({ x: 1025, y: -50 }, PAGE)).toBe('right');
    });

    it('waits 1.5 s of game time before he is said to have left', () => {
        expect(LEFT_AFTER).toBe(1500);
    });
});

describe('isOnFloor', () => {
    it('counts a piece whose lowest point is 8 px over the floor at most', () => {
        expect(isOnFloor(692, 700)).toBe(true);
        expect(isOnFloor(691.9, 700)).toBe(false);
        expect(isOnFloor(700.5, 700)).toBe(true);
    });
});

describe('for one twice as big', () => {
    const BIG = { ...PAGE, scale: 2 };

    it('is out of his jump, or his arm, twice as high', () => {
        expect(outOfJump(700 - 710, BIG)).toBe(false);
        expect(outOfJump(700 - 710.1, BIG)).toBe(true);
        expect(outOfArm(700 - 200, BIG)).toBe(false);
        expect(outOfArm(700 - 200.1, BIG)).toBe(true);
    });

    it('is out of the page once he is whole: 40 px on each side', () => {
        expect(exitSide({ x: -40, y: 600 }, BIG)).toBeUndefined();
        expect(exitSide({ x: -40.1, y: 600 }, BIG)).toBe('left');
        expect(exitSide({ x: 1040, y: 600 }, BIG)).toBeUndefined();
        expect(exitSide({ x: 1040.1, y: 600 }, BIG)).toBe('right');
    });

    it('is hurt by the floor from a fall as high for him', () => {
        expect(hurtsMonkey(14.1, true, Math.SQRT2)).toBe(false);
        expect(hurtsMonkey(14.2, true, Math.SQRT2)).toBe(true);
        // What the page throws at him is what it is.
        expect(hurtsMonkey(7, false, Math.SQRT2)).toBe(true);
    });
});
