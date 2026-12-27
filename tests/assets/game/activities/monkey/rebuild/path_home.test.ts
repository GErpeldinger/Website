import { expect, it } from 'vitest';
import { pathHome } from '../../../../../../assets/game/activities/monkey/rebuild/path_home';

const now = { actor: 'monkey', now: 0 };

it('is the one he meant, or straight where nothing weighs', () => {
    expect(pathHome('arc', { ...now, zeroGravity: false })).toBe('arc');
    expect(pathHome('arc', now)).toBe('arc');
    expect(pathHome('arc', { ...now, zeroGravity: true })).toBe('straight');
});
