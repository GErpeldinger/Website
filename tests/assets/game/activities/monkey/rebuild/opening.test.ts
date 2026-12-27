import { expect, it } from 'vitest';
import {
    OPENING_LINES,
    openingLine,
    STYLES,
} from '../../../../../../assets/game/activities/monkey/rebuild/opening';
import {
    programme,
    type Programme,
} from '../../../../../../assets/game/activities/monkey/rebuild/programme';

const now = { actor: 'monkey', now: 0 };
const of = (pieces: number): Programme =>
    programme(1, 0, { pieces, openers: [], wreckedAgain: false });

it('opens with a word about what broke the page', () => {
    expect(openingLine({ ...now, wreckedBy: 'bomb' }, of(9))).toBe(
        'rebuildBomb',
    );
    expect(openingLine({ ...now, wreckedBy: 'tornado' }, of(9))).toBe(
        'rebuildStorm',
    );
    expect(openingLine({ ...now, wreckedBy: 'gravity' }, of(9))).toBe(
        'rebuildFloat',
    );
    expect(openingLine(now, of(2))).toBe('back');
});

it('has only one thing to say of a single piece, whatever broke it', () => {
    expect(openingLine({ ...now, wreckedBy: 'bomb' }, of(1))).toBe(
        'rebuildOne',
    );
});

it('shows each style on his face and in a line of its own', () => {
    expect(STYLES).toEqual({
        showman: { mood: 'proud', line: 'styleShowman' },
        foreman: { mood: 'calm', line: 'styleForeman' },
        grump: { mood: 'cross', line: 'styleGrump' },
    });
});

it('lists every line it may have him say', () => {
    expect(OPENING_LINES).toEqual([
        'back',
        'rebuildOne',
        'rebuildBomb',
        'rebuildStorm',
        'rebuildFloat',
        'styleShowman',
        'styleForeman',
        'styleGrump',
    ]);
});
