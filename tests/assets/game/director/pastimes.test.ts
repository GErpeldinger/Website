import { describe, expect, it, vi } from 'vitest';
import { pastimes } from '../../../../assets/game/director/pastimes';
import type { ScenarioGame } from '../../../../assets/game/director/scenarios';

const run = (label: string, starts: boolean | undefined): unknown[] => {
    const start = vi.fn(() => starts);
    const brain = vi.fn(() => (starts === undefined ? undefined : { start }));
    const game = { engine: { brain } } as unknown as ScenarioGame;
    const said = pastimes.find((each) => each.label === label)?.run(game);
    expect(brain).toHaveBeenCalledExactlyOnceWith('monkey');
    return [said, ...start.mock.calls.flat()];
};

describe('what he does by himself', () => {
    it.each([
        [
            'He goes and sits down',
            'monkey/sit',
            'He is at something more important.',
        ],
        [
            'He plays the cards',
            'monkey/play',
            'He is busy: he only plays in idle time.',
        ],
    ])('is started by its own rules: %s', (label, id, refusal) => {
        expect(run(label, true)).toEqual([undefined, id]);
        expect(run(label, false)).toEqual([refusal, id]);
        expect(run(label, undefined)).toEqual([refusal]);
    });
});
