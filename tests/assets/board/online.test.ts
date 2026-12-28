import { expect, it } from 'vitest';
import { onlineIn } from '../../../assets/board/online';

it('reads how many visitors are online', () => {
    expect(onlineIn({ bombs: 3, online: 12 })).toBe(12);
});

it('counts at least the visitor who reads it', () => {
    expect(onlineIn({ online: 0 })).toBe(1);
});

it.each([null, '12'])('does not know when the server says %j', (online) => {
    expect(onlineIn({ online })).toBeNull();
});

it.each([null, undefined, 3, 'online', [], { bombs: 3 }])(
    'is told nothing by %j',
    (nothing) => {
        expect(onlineIn(nothing)).toBeUndefined();
    },
);
