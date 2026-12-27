import { expect, it } from 'vitest';
import { landed } from '../../../../../../assets/game/activities/monkey/super/landed';
import { acting, play } from '../acting';

const look = { type: 'wait', ms: 100 };

it('waits for nothing on his feet', () => {
    expect(play(landed(acting({ grounded: true }))).asked).toEqual([]);
});

it('looks every 100 ms until he is on them', () => {
    let looks = 0;
    const falling = {
        get grounded(): boolean {
            return ++looks > 3;
        },
    };

    expect(play(landed(acting(falling))).asked).toEqual([look, look, look]);
});

it('gives up after 2 s, or when nobody says', () => {
    expect(play(landed(acting({ grounded: false }))).asked).toHaveLength(20);
    expect(play(landed(acting())).asked).toHaveLength(20);
});
