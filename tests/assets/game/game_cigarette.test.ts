import { describe, expect, it } from 'vitest';
import cigFace from '../../../assets/game/activities/monkey/cig_face';
import cigTheft from '../../../assets/game/activities/monkey/cig_theft';
import flinch from '../../../assets/game/activities/monkey/flinch';
import loseCig from '../../../assets/game/activities/monkey/lose_cig';
import rebuild from '../../../assets/game/activities/monkey/rebuild';
import search from '../../../assets/game/activities/monkey/search';
import superMonkey from '../../../assets/game/activities/monkey/super';
import type {
    GameEvents,
    Miss,
    Point,
} from '../../../assets/game/events/game_events';
import type { GameOptions } from '../../../assets/game/game';
import { byId, lift, move, press, rect, select, selectAll, take } from './dom';
import {
    dropBlock,
    monkey,
    monkeys,
    moved,
    play,
    type Playing,
} from './game_fixture';

// Everything he does about his cigarette, with the least of every draw.
const playSmoker = (options: Partial<GameOptions> = {}): Playing =>
    play({
        behaviours: monkeys({
            lose_cig: loseCig,
            cig_face: cigFace,
            cig_theft: cigTheft,
            search,
            rebuild,
            super: superMonkey,
            flinch,
        }),
        random: (): number => 0,
        ...options,
    });

const knock = ({ game }: Playing): void => {
    game.events.emit('monkey.hit', { speed: 9, against: 'piece' });
};

const dropped = (): HTMLElement[] => selectAll('svg.lost-cigarette');

// Where the drawn cigarette lies: its art is placed 8 px left of and 20 px above its centre.
const lying = (): Point => {
    const { x, y } = moved(dropped()[0]);
    return { x: x + 8, y: y + 20 };
};

// Knocks it out of his mouth, and gives where it is a second later, on the floor.
const fallen = (playing: Playing): Point => {
    knock(playing);
    playing.run(60);
    return lying();
};

describe('the cigarette', () => {
    it('falls on a hit: gone from his mouth, drawn on the floor, and he cries out', () => {
        const playing = playSmoker();

        knock(playing);
        playing.run(5);

        expect(playing.heard('cig.lost')).toHaveLength(1);
        expect(monkey().dataset.cigarette).toBe('lost');
        expect(dropped()).toHaveLength(1);
        expect(select('[role="status"]').textContent).toBe('lostCig');
    });

    it('is lost once: a second hit while it lies is a flinch, not another fall', () => {
        const playing = playSmoker();
        knock(playing);
        playing.log.length = 0;

        knock(playing);

        const started = (
            playing.heard(
                'behaviour.started',
            ) as GameEvents['behaviour.started'][]
        ).map(({ id }) => id);
        expect(started).toContain('monkey/flinch');
        expect(started).not.toContain('monkey/lose_cig');
    });

    it('is searched for, found, and lit again, with nothing left on the floor', () => {
        const playing = playSmoker();

        knock(playing);
        playing.finish();

        expect(playing.heard('cig.lost')).toHaveLength(1);
        expect(playing.heard('cig.lit')).toEqual([undefined]);
        expect(dropped()).toHaveLength(0);
        expect(monkey().hasAttribute('data-cigarette')).toBe(false);
        expect(monkey().dataset.pose).toBe('stand');
    });

    // A block lies against him, who stands at 64, between him and his cigarette.
    const blocked = (random: number, wished?: Miss): Playing => {
        const playing = playSmoker({ random: () => random });
        take(byId('block'), { x: 500, y: 300 }, { x: 139, y: 770 });
        playing.run(60);
        lift({ x: 139, y: 770, time: 2000 });
        playing.run(60);
        knock(playing);
        if (wished) {
            playing.game.events.emit('misses.wished', { how: wished });
        }
        playing.run(20);
        const at = lying();
        take(select('main'), at, { x: 980, y: 780 });
        playing.run(5);
        lift({ x: 980, y: 780, time: 3000 });
        playing.finish();
        expect(playing.heard('cig.discarded')).toEqual([]);
        expect(playing.heard('cig.lit')).toEqual([undefined]);
        return playing;
    };
    const said = (playing: Playing): string[] =>
        (playing.heard('line.said') as { key: string }[]).map(({ key }) => key);

    it('has the piece in his way thrown home first, with a word about it', () => {
        const playing = blocked(0.4);

        expect(playing.heard('item.restored')).toEqual([
            { id: 0, kind: 'block' },
        ]);
        expect(said(playing)).toContain('inTheWay');
    });

    it.each<[string, number, Miss | undefined]>([
        ['now and then', 0, undefined],
        ['when the director wishes it', 0.4, 'planted'],
    ])(
        'has it planted in the side of the page %s, where it stays',
        (_when, random, wished) => {
            const playing = blocked(random, wished);

            expect(playing.heard('item.restored')).toEqual([]);
            expect(playing.heard('item.planted')).toHaveLength(1);
            expect(selectAll('[data-cracks]')).toHaveLength(1);
            expect(said(playing)).toContain('missed');
            expect(said(playing)).not.toContain('inTheWay');
            const block = byId('block');
            expect(block.dataset.state).toBe('loose');
            expect(block.style.transform).toContain('rotate(');

            playing.game.restore(0);
            expect(selectAll('[data-cracks]')).toHaveLength(0);
        },
    );

    it('takes the cracks of what he planted away when the page is measured again', () => {
        const playing = blocked(0);
        playing.resize({ width: 700 });
        playing.finish();

        expect(selectAll('[data-cracks]')).toHaveLength(0);
        expect(byId('block').style.transform).toBe('');
    });

    it('has the piece put back upside down now and then, until he puts it straight', () => {
        const playing = blocked(0.4, 'turned');
        const { style } = byId('block');
        expect(style.transform).toContain('rotate(3.14');
        expect(playing.heard('item.restored')).toEqual([]);

        playing.game.events.emit('rebuild.requested', {});
        playing.finish();
        expect(playing.heard('item.restored')).toHaveLength(1);
        expect(style.transform).toBe('');
    });

    it('is jumped for from the floor when it is held over him while he stands on a piece', () => {
        const playing = playSmoker();
        // Onto the block, whose top is at 280, round the link under it.
        take(monkey(), { x: 64, y: 765 }, { x: 350, y: 200 });
        playing.run(60);
        move({ x: 500, y: 230, time: 1000 });
        playing.run(60);
        lift({ x: 500, y: 230, time: 3000 });
        playing.run(60);

        // The visitor holds it over his head before he has gone after it, passing beside him.
        knock(playing);
        playing.run(20);
        const { x, y } = lying();
        take(select('main'), { x, y }, { x: 600, y });
        playing.run(5);
        move({ x: 600, y: 610, time: 3100 });
        playing.run(8);
        move({ x: 500, y: 610, time: 3200 });
        playing.run(300);

        const said = playing.heard('line.said') as { key: string }[];
        expect(said.map(({ key }) => key)).toContain('jump');
    });

    it('is the world’s own cigarette again when the page is measured again, with none left over', () => {
        const playing = playSmoker();
        knock(playing);
        playing.run(5);
        expect(dropped()).toHaveLength(1);

        playing.resize({ width: 700 });
        playing.finish();

        expect(dropped()).toHaveLength(0);
        expect(monkey().hasAttribute('data-cigarette')).toBe(false);
    });

    it('is taken by a press within 22 px of it, over the piece under the pointer', () => {
        const playing = playSmoker();
        const { x, y } = fallen(playing);

        // 20 px off, and in the middle of the page where the block sits.
        take(byId('block'), { x: x + 20, y }, { x: x + 60, y: y - 80 });

        expect(playing.heard('cig.grabbed')).toEqual([
            { at: { x: x + 20, y } },
        ]);
        expect(playing.heard('item.grabbed')).toEqual([]);
    });

    it('is not taken by a press 23 px from it', () => {
        const playing = playSmoker();
        const { x, y } = fallen(playing);

        take(byId('block'), { x: x + 23, y }, { x: x + 60, y: y - 80 });

        expect(playing.heard('cig.grabbed')).toEqual([]);
    });

    it('is thrown when let go', () => {
        // Alone, or he would snatch it.
        const playing = playSmoker({
            behaviours: monkeys({ lose_cig: loseCig }),
        });
        const { x, y } = fallen(playing);
        take(byId('block'), { x, y }, { x: x + 40, y: y - 120 });
        playing.run(10);
        const held = lying();

        lift({ x: x + 40, y: y - 120, time: 8 });
        playing.run(30);

        expect(held.y).toBeLessThan(y);
        expect(dropped()).toHaveLength(1);
    });

    it('is snatched from the hand within reach of his head, and the hand is free again', () => {
        const playing = playSmoker();
        const at = fallen(playing);

        // He stands at x = 64 with his head at about y = 730: the cigarette is brought there.
        take(byId('block'), at, { x: 64, y: 735 });
        playing.finish();

        expect(playing.heard('cig.snatched')).toEqual([undefined]);
        expect(dropped()).toHaveLength(0);
        // The press ended with the snatch: a hand that still held something would take nothing else.
        take(byId('block'), { x: 500, y: 300 }, { x: 540, y: 300 });
        expect(playing.heard('item.grabbed')).toHaveLength(1);
    });

    it('is taken back by super-monkey after 8 s in a hand held out of his reach, then lit', () => {
        const playing = playSmoker();
        const { heard, run, finish } = playing;
        take(byId('block'), fallen(playing), { x: 900, y: 20 });

        run(470);
        expect(heard('cig.withheld')).toEqual([]);
        run(60);
        expect(heard('cig.withheld')).toHaveLength(1);
        run(5);
        expect(monkey().dataset.pose).toBe('transform');
        run(60);
        expect(monkey().dataset.pose).toBe('fly');
        finish();

        expect(heard('cig.snatched')).toEqual([undefined]);
        expect(heard('cig.discarded')).toEqual([]);
        expect(heard('cig.lit')).toHaveLength(1);
        expect(monkey().hasAttribute('data-cigarette')).toBe(false);
        expect(playing.browser.pending).toBe(false);
    });

    it('leaves the piece he holds overhead behind when super-monkey takes off', () => {
        const playing = playSmoker();
        const { run, ask } = playing;
        dropBlock();
        run();
        ask({ type: 'carry', piece: 0 });
        run();
        take(byId('plain'), fallen(playing), { x: 900, y: 20 });

        // Into the flight, well above the floor.
        for (let i = 0; i < 700 && monkey().dataset.pose !== 'fly'; i++) {
            run(1);
        }
        run(35);

        expect(monkey().dataset.pose).toBe('fly');
        // Its home is at y = 280: still overhead, it would be up with him.
        expect(moved(byId('block')).y).toBeGreaterThan(300);
    });

    it('is given up on after 12 s in a hand held out of his reach on a weak device, which is free again', () => {
        const playing = playSmoker({ tier: 'lite' });
        const { heard, run, finish } = playing;
        take(byId('block'), fallen(playing), { x: 900, y: 20 });

        run(600);
        expect(heard('cig.discarded')).toEqual([]);
        run(300);

        expect(heard('cig.discarded')).toHaveLength(1);
        expect(heard('cig.snatched')).toEqual([]);
        finish();
        expect(playing.browser.pending).toBe(false);
        take(byId('block'), { x: 500, y: 300 }, { x: 540, y: 300 });
        expect(heard('item.grabbed')).toHaveLength(1);
    });

    it('leaves a press that has not taken hold alone when he gives up on a cigarette', () => {
        const { game, heard, run } = playSmoker();
        press(byId('block'), { x: 500, y: 300, pointerType: 'touch' });

        game.events.emit('cig.discarded', { at: { x: 300, y: 700 } });
        run(60);
        move({ x: 540, y: 300, pointerType: 'touch' });

        expect(heard('item.grabbed')).toHaveLength(1);
    });

    it('leaves a piece in hand alone when he gives up on a cigarette', () => {
        const { game, heard } = playSmoker();
        take(byId('block'), { x: 500, y: 300 }, { x: 540, y: 300 });

        game.events.emit('cig.snatched', undefined);
        lift({ x: 540, y: 300, time: 16 });

        expect([
            ...heard('item.dropped'),
            ...heard('item.thrown'),
        ]).toHaveLength(1);
    });

    it.each([
        ['goes up in a puff of smoke', { reducedMotion: false }, 1],
        [
            'goes up in no puff under reduced motion,',
            { reducedMotion: true },
            0,
        ],
    ])('%s when he gives up on it', (_what, options, puffs) => {
        const { game } = playSmoker(options);

        game.events.emit('cig.discarded', { at: { x: 300, y: 700 } });

        expect(selectAll('[data-blast]')).toHaveLength(puffs);
    });

    it('is drawn without its smoke under reduced motion', () => {
        const playing = playSmoker({ reducedMotion: true });

        knock(playing);
        playing.run(5);

        expect(dropped()[0]?.hasAttribute('data-still')).toBe(true);
    });

    it('is no longer on the page once the game stops', () => {
        const playing = playSmoker();
        knock(playing);
        playing.run(5);

        playing.game.stop();

        expect(dropped()).toHaveLength(0);
    });

    it('does not fall to a hit while the Rebuild has him tidying', () => {
        const playing = playSmoker({
            behaviours: monkeys({ lose_cig: loseCig, rebuild }),
        });
        playing.game.setZeroGravity(true);
        playing.game.setZeroGravity(false);
        playing.game.rebuild();
        playing.run(5);

        knock(playing);

        expect(playing.heard('cig.lost')).toEqual([]);
    });
});

describe('taking the cigarette from him', () => {
    // Drawn with its middle at (80, 760), aslant: happy-dom lays nothing out.
    const smoking = (options: Partial<GameOptions> = {}): Playing => {
        const playing = playSmoker(options);
        draw(rect(74, 758, 12, 4), rect(72, 754, 4, 4));
        return playing;
    };
    const draw = (paper: DOMRect, filter = paper): void => {
        const parts = Object.entries({ '.paper': paper, '.filter': filter });
        for (const [part, box] of parts) {
            select(`.cig > ${part}`).getBoundingClientRect = (): DOMRect => box;
        }
    };
    const grip = (): HTMLElement => select('.cig > .cig-grip');

    it('waits for the mouse to move, then has it in hand where it was, gone from him in the same frame', () => {
        const playing = smoking();
        press(grip(), { x: 82, y: 759 });
        expect(playing.heard('cig.lost')).toEqual([]);

        move({ x: 88, y: 759, time: 8 });
        playing.run(1);

        expect(playing.heard('monkey.grabbed')).toEqual([]);
        expect(playing.heard('cig.lost')).toEqual([
            { cause: 'taken', at: { x: 80, y: 760 } },
        ]);
        expect(monkey().dataset.cigarette).toBe('lost');
        expect(dropped()).toHaveLength(1);
        expect(Math.hypot(lying().x - 80, lying().y - 760)).toBeLessThan(5);
        expect(select('[role="status"]').textContent).toBe('robbed');
    });

    it('is what the hand has though he walked on with it before the mouse moved', () => {
        const playing = smoking();
        press(grip(), { x: 82, y: 759 });
        draw(rect(114, 758, 12, 4));

        move({ x: 88, y: 759, time: 250 });

        expect(playing.heard('cig.lost')).toEqual([
            { cause: 'taken', at: { x: 120, y: 760 } },
        ]);
        expect(playing.heard('monkey.grabbed')).toEqual([]);
    });

    it('takes him if he shows none any more by the time the mouse moves', () => {
        const playing = smoking();
        press(grip(), { x: 82, y: 759 });
        draw(rect(0, 0, 0, 0));

        move({ x: 88, y: 759, time: 250 });

        expect(playing.heard('monkey.grabbed')).toHaveLength(1);
        expect(playing.heard('cig.lost')).toEqual([]);
    });

    it('takes him by a finger, on the cigarette too', () => {
        const playing = smoking();
        const pointerType = 'touch';
        press(grip(), { x: 82, y: 759, pointerType });

        move({ x: 120, y: 720, time: 100, pointerType });

        expect(playing.heard('monkey.grabbed')).toHaveLength(1);
        expect(playing.heard('cig.lost')).toEqual([]);
    });

    it('takes him by any other part', () => {
        const playing = smoking();

        take(select('.face'), { x: 82, y: 759 }, { x: 100, y: 700 });

        expect(playing.heard('monkey.grabbed')).toHaveLength(1);
        expect(playing.heard('cig.lost')).toEqual([]);
    });

    it('leaves the visitor the time to carry it off, then he goes and gets it, and lights it', () => {
        const playing = smoking();
        take(grip(), { x: 82, y: 759 }, { x: 90, y: 740 });
        playing.run(50);
        expect(playing.heard('cig.snatched')).toEqual([]);

        move({ x: 600, y: 700, time: 900 });
        playing.run(20);
        lift({ x: 600, y: 700, time: 2000 });
        playing.finish();

        expect(playing.heard('cig.lit')).toEqual([undefined]);
        expect(monkey().hasAttribute('data-cigarette')).toBe(false);
    });

    it('works the same under reduced motion and on a weak device', () => {
        const playing = smoking({ reducedMotion: true, tier: 'lite' });

        take(grip(), { x: 82, y: 759 }, { x: 300, y: 600 });

        expect(playing.heard('cig.lost')).toHaveLength(1);
    });
});
