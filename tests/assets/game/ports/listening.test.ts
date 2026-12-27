import { expect, it, vi } from 'vitest';
import { stopAll } from '../../../../assets/game/ports/listening';

it('ends every subscription, once it is called', () => {
    const [first, second] = [vi.fn(), vi.fn()];

    const stop = stopAll([first, second]);
    expect(first).not.toHaveBeenCalled();
    stop();

    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
});
