import { describe, expect, it } from 'vitest';
import { askedIn } from '../../../../assets/game/tier/version';

describe('askedIn', () => {
    it.each([
        ['?version=light', 'lite'],
        ['?version=full', 'full'],
        ['?from=mail&version=light', 'lite'],
        ['?version=full&from=mail', 'full'],
    ])('reads %s', (search, tier) => {
        expect(askedIn(search)).toBe(tier);
    });

    it.each(['', '?', '?version=', '?version=lighter', '?conversion=full'])(
        'asks for nothing in "%s"',
        (search) => {
            expect(askedIn(search)).toBeUndefined();
        },
    );
});
