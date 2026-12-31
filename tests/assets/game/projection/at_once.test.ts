import { expect, it } from 'vitest';
import { atOnce } from '../../../../assets/game/projection/at_once';

it('goes through every pause, to what the work gives', () => {
    const done: number[] = [];
    const work = function* (): Generator<void, string> {
        for (const step of [1, 2, 3]) {
            done.push(step);
            yield;
        }
        return 'picture';
    };
    expect(atOnce(work())).toBe('picture');
    expect(done).toEqual([1, 2, 3]);
});
