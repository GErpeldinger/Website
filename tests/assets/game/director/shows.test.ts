import { expect, it } from 'vitest';
import { shows } from '../../../../assets/game/director/shows';

it('orders a rebuild for each opener, each style and each surprise', () => {
    expect(shows).toEqual([
        { label: 'Rebuild opening with a stomp', wish: { opener: 'stomp' } },
        {
            label: 'Rebuild opening with an armful',
            wish: { opener: 'armful' },
        },
        {
            label: 'Rebuild opening with a kick run',
            wish: { opener: 'kick' },
        },
        {
            label: 'Rebuild opening with the photo rolled home',
            wish: { opener: 'roll' },
        },
        { label: 'Rebuild opening with a throw', wish: { opener: 'throw' } },
        {
            label: 'Rebuild opening with a plain carry',
            wish: { opener: 'carry' },
        },
        { label: 'Rebuild as a showman', wish: { style: 'showman' } },
        { label: 'Rebuild as a foreman', wish: { style: 'foreman' } },
        { label: 'Rebuild as a grump', wish: { style: 'grump' } },
        {
            label: 'Rebuild with a typo in the name',
            wish: { surprise: 'typo' },
        },
        {
            label: 'Rebuild with a crooked letter',
            wish: { surprise: 'crooked' },
        },
        {
            label: 'Rebuild with a stack that topples',
            wish: { surprise: 'topple' },
        },
        {
            label: 'Rebuild with a whistle',
            wish: { surprise: 'whistle' },
        },
    ]);
});
