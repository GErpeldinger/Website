import { describe, expect, it } from 'vitest';
import repertoire from '../../../../../../assets/game/activities/monkey/rebuild/repertoire.json';
import {
    SURPRISE_LINES,
    surprises,
} from '../../../../../../assets/game/activities/monkey/rebuild/surprises';

describe('the surprises', () => {
    it('are all drawn, and none that does not exist', () => {
        expect(
            [...new Set(repertoire.surprise.slots)]
                .filter((slot) => slot !== '')
                .toSorted(),
        ).toEqual(Object.keys(surprises).toSorted());
    });

    it('go wrong late, but for the rare number, which comes at once', () => {
        expect(
            Object.entries(surprises)
                .filter(([, { isMishap }]) => isMishap)
                .map(([name]) => name),
        ).toEqual(['typo', 'crooked', 'topple']);
    });

    it('have each their line', () => {
        expect(SURPRISE_LINES).toEqual([
            'typo',
            'crooked',
            'topple',
            'whistle',
        ]);
    });
});
