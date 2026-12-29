import type { Scenario } from './scenarios';

// The planes come by themselves, minutes apart: these send the next one now.
export const planes: readonly Scenario[] = [
    {
        label: 'An airliner passes',
        note: 'High in the sky, at the top of the page: about 38 s on a wide one. Well in sight, he may look up, if he is doing nothing. None under reduced motion.',
        run: ({ events }): undefined => {
            events.emit('plane.wished', { kind: 'airliner' }, 'director');
        },
    },
];
