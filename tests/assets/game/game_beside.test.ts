import { describe, expect, it } from 'vitest';
import back from '../../../assets/game/activities/monkey/back';
import loseCig from '../../../assets/game/activities/monkey/lose_cig';
import perch from '../../../assets/game/activities/monkey/perch';
import search from '../../../assets/game/activities/monkey/search';
import superMonkey from '../../../assets/game/activities/monkey/super';
import type { Point } from '../../../assets/game/events/game_events';
import { byId, lift, move, press, rect, select } from './dom';
import { monkey, monkeys, moved, play, type Playing } from './game_fixture';

// A line of text at 280, and another whose foot comes down to 250, over the left half of it.
const onThePage = (): Playing => {
    const playing = play({
        behaviours: monkeys({
            back,
            lose_cig: loseCig,
            perch,
            search,
            super: superMonkey,
        }),
        random: (): number => 0,
    });
    byId('block').getBoundingClientRect = (): DOMRect =>
        rect(250, 280, 500, 40);
    byId('locked').getBoundingClientRect = (): DOMRect =>
        rect(250, 210, 260, 40);
    playing.resize({ width: 1001 });
    playing.run(2);
    return playing;
};

const lying = (): Point | undefined => {
    const it = document.querySelector<HTMLElement>('svg.lost-cigarette');
    return it ? { x: moved(it).x + 8, y: moved(it).y + 20 } : undefined;
};

// The visitor carries it there in 45 frames, stays a moment and lets go.
const carry = (
    { run, browser }: Playing,
    target: Element,
    from: Point,
    to: Point,
): void => {
    const time = (): number => browser.time;
    press(target, { ...from, time: time() });
    for (let step = 1; step <= 45; step++) {
        move({
            x: from.x + ((to.x - from.x) * step) / 45,
            y: from.y + ((to.y - from.y) * step) / 45,
            time: time(),
        });
        run(1);
    }
    run(20);
    lift({ ...to, time: time() });
};

// His cigarette on the line, laid there by the visitor.
const layIt = (playing: Playing): Point => {
    const { game, run } = playing;
    // Far from it, or he would snatch it from the visitor's hand.
    playing.ask({ type: 'go', to: { x: 950 }, pace: 'run' });
    run(200);
    game.events.emit('monkey.hit', { speed: 9, against: 'piece' });
    run(30);
    carry(playing, select('main'), lying() ?? { x: 0, y: 0 }, {
        x: 500,
        y: 268,
    });
    run(20);
    const { x = 0, y = 0 } = lying() ?? {};
    expect(y).toBeGreaterThan(260);
    expect(y).toBeLessThan(281);
    return { x, y };
};

// The visitor puts him down `dx` px from it, `over` px over the line: he takes it, and stays up there.
const expectTaken = (
    playing: Playing,
    { x }: Point,
    dx: number,
    over: number,
): void => {
    const { heard, run } = playing;
    const { x: hisX, y: hisY } = moved(monkey());
    let lowest = 0;
    let poses: (string | undefined)[] = [];

    carry(
        playing,
        monkey(),
        { x: hisX + 28, y: hisY + 36 },
        { x: x + dx, y: 280 - 35 - over },
    );
    for (let step = 0; step < 600; step++) {
        if (!playing.browser.pending) {
            playing.browser.fireTimeout();
        }
        run(1);
        poses = [...poses.slice(-60), monkey().dataset.pose];
        lowest = Math.max(lowest, step > 30 ? moved(monkey()).y : 0);
    }

    expect(lying()).toBeUndefined();
    expect(heard('cig.lit')).toHaveLength(1);
    expect(heard('cig.withheld')).toEqual([]);
    expect(heard('item.freed')).toEqual([]);
    expect(lowest).toBeLessThan(250);
    // He gets up now and then.
    expect(poses).toContain('perch');
};

describe('put down beside his cigarette, which lies on the page', () => {
    it.each(
        [-150, -80, -30, 0, 30, 80, 150].flatMap((dx) =>
            [2, 30, 50].map((over): [number, number] => [dx, over]),
        ),
    )('takes it from there, %i px away and let go %i px up', (dx, over) => {
        const playing = onThePage();
        expectTaken(playing, layIt(playing), dx, over);
    });

    it.each([-30, 0, 20])(
        'takes it too when he was on his way back into the page, %i px away',
        (dx) => {
            const playing = onThePage();
            const at = layIt(playing);
            playing.game.events.emit('monkey.left', { side: 'left' });
            playing.run(20);

            expectTaken(playing, at, dx, 20);
        },
    );
});
