import { expect, it } from 'vitest';
import { armfulThat } from '../../../../../../assets/game/activities/monkey/rebuild/armful';
import { slip } from '../../../../../../assets/game/activities/monkey/rebuild/slip';
import { piece } from '../stage';
import { playing } from './playing';

const letters = [1, 2, 3].map((id) =>
    piece(id, 400 + id, { homeX: 400 + id, light: true, letter: true }),
);
const clumsy = armfulThat((act) =>
    slip(act, { pieces: [3], how: 'crooked', gap: 10 }, function* () {
        yield { type: 'stand' };
    }),
);
const misplace = { type: 'misplace', pieces: [3], how: 'crooked', gap: 10 };

it('notices the misplaced letter, then sends it home with a swing of the arm', () => {
    expect(playing(clumsy, letters)?.slice(-5)).toEqual([
        misplace,
        { type: 'stand' },
        { type: 'send', pieces: [3], path: 'arc', gap: 0 },
        { type: 'pose', pose: 'swat', ms: 200 },
        3,
    ]);
});

it('has nothing to put right when it could not be misplaced', () => {
    expect(
        playing(clumsy, letters, { failing: ['misplace'] })?.slice(-2),
    ).toEqual([misplace, 2]);
});

it('sends it straight home when gravity goes off as he notices', () => {
    expect(playing(clumsy, letters, { weightless: 'stand' })).toContainEqual({
        type: 'send',
        pieces: [3],
        path: 'straight',
        gap: 0,
    });
});
