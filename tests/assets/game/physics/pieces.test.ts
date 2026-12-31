import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { CIGARETTE, MONKEY } from '../../../../assets/game/physics/world';
import {
    cigaretteAt,
    lay,
    loosen,
    place,
    positionOf,
    setup,
    spec,
    TWICE,
    twice,
    withMonkey,
    type Harness,
    type MonkeyHarness,
} from './world_fixture';

describe('placements', () => {
    it('gives the offset and turn of every loose piece from its home', () => {
        const { world, advance } = setup({
            specs: [spec(1, 500, 300), spec(2, 200, 300)],
        });
        loosen(world, 2);
        advance(10);

        const [placement] = world.placements();
        expect(world.placements()).toHaveLength(1);
        expect(placement?.id).toBe(2);
        expect(placement?.dx).toBeCloseTo(0, 3);
        expect(placement?.dy).toBeGreaterThan(5);
        expect(placement?.angle).toBeCloseTo(0, 3);
    });

    it('turns a piece that is struck off centre', () => {
        const { world, advance } = setup();
        world.grab(1, { x: 540, y: 300 });
        world.drag({ x: 540, y: 200 });
        advance(30);

        expect(Math.abs(place(world, 1).angle)).toBeGreaterThan(0.01);
    });
});

// The engine is still pushing piece 1 out from under a held block when the test takes over.
const pressed = (): Harness => {
    const harness = setup({
        specs: [
            spec(1, 150, 150),
            spec(2, 600, 300, { width: 300, height: 200 }),
        ],
    });
    const { world, advance } = harness;
    loosen(world, 1);
    lay(world, 1, { x: 600, y: 660 });
    world.grab(2, { x: 600, y: 300 });
    world.drag({ x: 600, y: 660 });
    advance(2);
    return harness;
};

describe('a push left over from the last step', () => {
    it('does not move a piece that is home again', () => {
        const { world, advance } = pressed();

        world.restore(1);
        advance(60);

        expect(positionOf(world, 1)).toEqual({ x: 150, y: 150 });
    });

    it('does not move a piece the monkey has taken', () => {
        const { world, advance } = pressed();

        world.take(1);
        world.carry(1, { x: 300, y: 300 });
        advance(60);

        expect(positionOf(world, 1)).toEqual({ x: 300, y: 300 });
    });
});

describe('restore', () => {
    it('sends a loose piece home and pins it again', () => {
        const { world, advance, events } = setup();
        loosen(world, 1, { x: 15, y: 0 });
        advance(30);

        world.restore(1);
        advance(30);

        expect(world.placements()).toEqual([]);
        expect(events('item.restored')).toEqual([{ id: 1, kind: 'block' }]);
    });

    it('puts the piece exactly back, without the speed or the spin it had', () => {
        const { world, advance } = setup();
        world.grab(1, { x: 540, y: 300 });
        world.drag({ x: 700, y: 200 });
        advance(30);
        world.release({ x: 12, y: -9 });
        advance(5);

        world.restore(1);
        advance(30);
        loosen(world, 1);
        advance(1);

        const placement = place(world, 1);
        expect(placement.dx).toBeCloseTo(0, 1);
        expect(placement.dy).toBeCloseTo(0.28, 1);
        expect(placement.angle).toBeCloseTo(0, 3);
    });

    it('is not undone by an impact that was waiting for the next step', () => {
        const { world, advance } = setup({
            specs: [spec(1, 500, 660 - 40 - 60), spec(2, 500, 660)],
        });
        loosen(world, 1, { x: 0, y: 12 });
        advance(30);
        world.restore(2);
        advance(5);

        expect(world.placements().map((p) => p.id)).toEqual([1]);
    });

    it('can free the restored piece again', () => {
        const { world, events } = setup();
        loosen(world, 1);
        world.restore(1);

        world.grab(1, { x: 500, y: 300 });

        expect(events('item.freed')).toHaveLength(2);
        expect(world.holding).toBe(true);
    });

    it('lets go of a piece the visitor holds', () => {
        const { world, events } = setup();
        world.grab(1, { x: 500, y: 300 });

        world.restore(1);

        expect(world.holding).toBe(false);
        expect(events('item.dropped')).toEqual([{ id: 1, kind: 'block' }]);
        expect(events('item.restored')).toHaveLength(1);
    });

    it('keeps holding another piece', () => {
        const { world } = setup({
            specs: [spec(1, 500, 300), spec(2, 200, 300)],
        });
        loosen(world, 2);
        world.grab(1, { x: 500, y: 300 });

        world.restore(2);

        expect(world.holding).toBe(true);
    });

    it('ignores an unknown piece and a piece that never moved', () => {
        const { world, log } = setup();

        world.restore(9);
        world.restore(1);

        expect(log).toEqual([]);
    });
});

describe('the centres of the pieces', () => {
    it('lists every piece, pinned, loose or held, where it is now', () => {
        const { world, advance } = setup({
            specs: [spec(1, 500, 300), spec(2, 200, 100), spec(3, 800, 150)],
        });
        world.grab(3, { x: 800, y: 150 });
        world.drag({ x: 700, y: 150 });
        advance(10);

        const centres = world.centres();

        expect(centres).toHaveLength(3);
        expect(centres[0]).toEqual({ x: 500, y: 300 });
        expect(centres[1]).toEqual({ x: 200, y: 100 });
        expect(centres[2]?.x).toBeLessThan(800);
    });
});

describe('the pieces in his way', () => {
    // He stands at (300, 665), 40 by 70, his cigarette falls beside him, and piece 1 lies at (x, y),
    // 100 by 40.
    const ahead = (x: number, y = 680, side: -1 | 1 = 1): number[] => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });
        world.loseCigarette(side, 'hit');
        loosen(world, 1);
        lay(world, 1, { x, y });
        return world.inHisWay();
    };

    it('are those within 4 px of him, on the side of his cigarette', () => {
        expect(ahead(373)).toEqual([1]);
        expect(ahead(375)).toEqual([]);
        expect(ahead(227, 680, -1)).toEqual([1]);
        expect(ahead(225, 680, -1)).toEqual([]);
        expect(ahead(227)).toEqual([]);
        expect(ahead(373, 680, -1)).toEqual([]);
    });

    it('are as near for him when he is twice as big', () => {
        const near = (x: number, y = 1360): boolean => {
            const { world } = withMonkey({
                specs: twice([spec(1, 600, 300)]),
                bounds: TWICE,
                monkeyAt: 600,
            });
            world.loseCigarette(1, 'hit');
            loosen(world, 1);
            lay(world, 1, { x, y });
            return world.inHisWay().length > 0;
        };
        expect(near(747)).toBe(true);
        expect(near(749)).toBe(false);
        // Under his soles, but for 12 px.
        expect(near(680, 1427)).toBe(true);
        expect(near(680, 1429)).toBe(false);
    });

    it('are not the one he stands on, nor one that only brushes his head', () => {
        // His soles are at 700 and the top of his head at 630.
        expect(ahead(340, 713)).toEqual([1]);
        expect(ahead(340, 715)).toEqual([]);
        expect(ahead(340, 617)).toEqual([1]);
        expect(ahead(340, 615)).toEqual([]);
    });

    it('are loose, and in nobody’s hands', () => {
        const { world } = withMonkey({
            specs: [spec(1, 370, 680), spec(2, 370, 680), spec(3, 370, 680)],
        });
        world.loseCigarette(1, 'hit');
        expect(world.inHisWay()).toEqual([]);

        loosen(world, 1);
        loosen(world, 2);
        loosen(world, 3);
        expect(world.inHisWay()).toEqual([1, 2, 3]);
        world.take(1);
        world.grab(2, { x: 370, y: 680 });
        expect(world.inHisWay()).toEqual([3]);
    });

    it('are none unless he is there and his cigarette lies', () => {
        const empty = setup();
        loosen(empty.world, 1);
        expect(empty.world.inHisWay()).toEqual([]);

        const { world } = withMonkey({ specs: [spec(1, 370, 680)] });
        loosen(world, 1);
        expect(world.inHisWay()).toEqual([]);
        world.loseCigarette(1, 'hit');
        expect(world.inHisWay()).toEqual([1]);
        world.grab(CIGARETTE, cigaretteAt(world));
        expect(world.inHisWay()).toEqual([]);
    });
});

describe('a piece the monkey takes', () => {
    // Piece 1 came loose at (600, 300), and he took it.
    const holding = (): MonkeyHarness => {
        const harness = withMonkey({ specs: [spec(1, 600, 300)] });
        loosen(harness.world, 1);
        harness.world.take(1);
        return harness;
    };

    it('says where each piece is, copies that cannot move it', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });

        const info = world.piece(1);

        expect(info).toEqual({
            position: { x: 600, y: 300 },
            angle: 0,
            home: { x: 600, y: 300 },
            width: 100,
            height: 40,
            uprightHeight: 40,
            uprightWidth: 100,
            ink: undefined,
            pinned: true,
            taken: false,
            held: false,
        });
        if (info) {
            info.position.x = 0;
            info.home.x = 0;
        }
        expect(world.piece(1)?.position.x).toBe(600);
        expect(world.piece(1)?.home.x).toBe(600);
        expect(world.piece(7)).toBeUndefined();
    });

    it('says when the visitor holds it, or the monkey has it', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });
        world.grab(1, { x: 600, y: 300 });

        expect(world.piece(1)).toMatchObject({ pinned: false, held: true });
        expect(world.take(1)).toBe(false);

        world.release({ x: 0, y: 0 });
        expect(world.take(1)).toBe(true);
        expect(world.piece(1)).toMatchObject({ taken: true, held: false });
    });

    it('says which roll, and which lie on the floor', () => {
        const { world } = withMonkey({
            specs: [
                spec(1, 600, 300, {
                    traits: traitsOf('block', { shape: 'round' }),
                }),
            ],
        });
        loosen(world, 1);
        lay(world, 1, { x: 600, y: 679 });

        expect(world.loose()).toMatchObject([{ round: true, onFloor: true }]);
    });

    it('says which lie still', () => {
        const { world, advance } = withMonkey({ specs: [spec(1, 600, 300)] });
        loosen(world, 1);
        const calm = (steps: number): unknown => {
            advance(steps);
            return world.loose()[0]?.calm;
        };

        expect(calm(10)).toBe(false);
        expect(calm(200)).toBe(true);
    });

    it('lists the loose pieces he could carry, not those pinned, held or in his hands', () => {
        const { world } = withMonkey({
            specs: [
                spec(1, 600, 300),
                spec(2, 200, 300, {
                    kind: 'letter',
                    traits: traitsOf('letter', {}),
                }),
                spec(3, 800, 300),
            ],
        });
        expect(world.loose()).toEqual([]);

        world.grab(1, { x: 600, y: 300 });
        expect(world.loose()).toEqual([]);
        world.release({ x: 0, y: 0 });
        loosen(world, 2);
        world.grab(3, { x: 800, y: 300 });
        expect(world.loose().map(({ id }) => id)).toEqual([1, 2]);
        lay(world, 2, { x: 250, y: 300 });
        expect(world.loose()).toEqual([
            {
                id: 1,
                x: 600,
                homeX: 600,
                letter: false,
                ofName: false,
                light: false,
                area: expect.closeTo(3941, 0) as number,
                round: false,
                onFloor: false,
                calm: true,
            },
            {
                id: 2,
                x: 250,
                homeX: 200,
                letter: true,
                ofName: false,
                light: true,
                area: expect.closeTo(3941, 0) as number,
                round: false,
                onFloor: false,
                calm: true,
            },
        ]);

        world.take(2);
        expect(world.loose().map(({ id }) => id)).toEqual([1]);
        world.restore(1);
        expect(world.loose()).toEqual([]);
    });

    it('lets go of a piece at rest, or at a speed', () => {
        const { world, advance } = withMonkey({
            specs: [spec(1, 300, 300), spec(2, 600, 300)],
        });
        for (const id of [1, 2]) {
            loosen(world, id);
            world.take(id);
        }

        world.letGo(1);
        world.letGo(2, { x: 3, y: 0 });
        advance(3);

        expect(world.piece(1)?.position.x).toBeCloseTo(300);
        expect(world.piece(2)?.position.x).toBeGreaterThan(602);
    });

    it('says when the visitor has a piece in hand, and only a piece', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });
        expect(world.pieceHeld).toBe(false);

        world.grab(1, { x: 600, y: 300 });
        expect(world.pieceHeld).toBe(true);
        world.release({ x: 0, y: 0 });
        expect(world.pieceHeld).toBe(false);

        world.grab(MONKEY, { x: 300, y: 650 });
        expect(world.monkeyHeld).toBe(true);
        expect(world.pieceHeld).toBe(false);
    });

    it('says when the visitor has any one of the pieces in hand', () => {
        const { world } = withMonkey({
            specs: [spec(1, 600, 300), spec(2, 200, 300)],
        });

        world.grab(2, { x: 200, y: 300 });

        expect(world.pieceHeld).toBe(true);
    });

    it('has every piece home only when none is loose, held or in his hands', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });
        expect(world.allHome()).toBe(true);

        world.grab(1, { x: 600, y: 300 });
        expect(world.allHome()).toBe(false);
        world.release({ x: 0, y: 0 });
        world.take(1);
        expect(world.allHome()).toBe(false);
        world.restore(1);
        expect(world.allHome()).toBe(true);
    });

    it('can only be a loose piece, taken once', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });

        expect(world.take(1)).toBe(false);
        expect(world.take(7)).toBe(false);
        loosen(world, 1);
        expect(world.take(1)).toBe(true);
        expect(world.take(1)).toBe(false);
    });

    it('cannot be taken by the hand any more, and is listed with the loose', () => {
        const { world } = holding();

        expect(world.grab(1, { x: 600, y: 300 })).toBe(false);
        expect(world.placements().map(({ id }) => id)).toEqual([1]);
    });

    it('stays where it is put, and collides with nothing', () => {
        const { world, monkey, advance } = holding();

        world.carry(1, { x: 300, y: 650 });
        advance(60);

        expect(world.piece(1)?.position.x).toBeCloseTo(300);
        expect(world.piece(1)?.position.y).toBeCloseTo(650);
        expect(monkey.position.y).toBeCloseTo(665, 0);
        expect(monkey.position.x).toBeCloseTo(300, 0);
    });

    it('is turned as he is told, upright unless he says', () => {
        const { world } = holding();

        world.carry(1, { x: 300, y: 650 }, 1.5);
        expect(world.piece(1)?.angle).toBe(1.5);
        // Its height is that of the piece upright.
        expect(world.piece(1)?.uprightHeight).toBe(40);
        world.carry(1, { x: 300, y: 650 });
        expect(world.piece(1)?.angle).toBe(0);
    });

    it('is moved only if it is taken', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });

        world.carry(1, { x: 10, y: 10 });
        world.carry(7, { x: 10, y: 10 });

        expect(world.piece(1)?.position).toEqual({ x: 600, y: 300 });
    });

    it('falls again once let go, and is collided with again', () => {
        const { world, advance } = holding();
        world.carry(1, { x: 600, y: 300 });
        advance(60);
        expect(world.piece(1)?.position.y).toBeCloseTo(300);

        world.letGo(1);
        expect(world.resting).toBe(false);
        advance(120);

        expect(world.piece(1)?.taken).toBe(false);
        expect(world.piece(1)?.position.y).toBeGreaterThan(600);
        expect(world.piece(1)?.position.y).toBeLessThan(685);
    });

    it('lets go of nothing that is not his', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });

        world.letGo(1);
        world.letGo(7);

        expect(world.piece(1)?.pinned).toBe(true);
    });

    it('goes home and is pinned there when restored', () => {
        const { world, events } = holding();
        world.carry(1, { x: 100, y: 100 });

        world.restore(1);

        expect(world.piece(1)).toMatchObject({
            pinned: true,
            taken: false,
            position: { x: 600, y: 300 },
        });
        expect(events('item.restored')).toEqual([{ id: 1, kind: 'block' }]);
        expect(world.grab(1, { x: 600, y: 300 })).toBe(true);
    });
});
