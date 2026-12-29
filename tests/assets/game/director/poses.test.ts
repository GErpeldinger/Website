import { describe, expect, it } from 'vitest';
import { poseGroups } from '../../../../assets/game/director/poses';

describe('the pose buttons', () => {
    it('has a group of poses, of moods and of walks', () => {
        expect(poseGroups.map(({ name }) => name)).toEqual([
            'Poses',
            'Moods',
            'Walks',
        ]);
        expect(
            poseGroups.map(({ buttons }) => buttons.map(({ label }) => label)),
        ).toEqual([
            [
                'Stand',
                'Smoke',
                'Talk',
                'Light',
                'Transform',
                'Flick',
                'Frame the page',
                'Dust his hands',
                'Bow',
                'Kick',
                'Impatient',
                'Swat',
                'Whistle',
                'Look up',
                'Slip',
                'Perch, up on a piece',
            ],
            ['Calm', 'Scared', 'Cross', 'Proud', 'Burnt'],
            [
                'Walk left',
                'Walk right',
                'Run left',
                'Run right',
                'Chase left',
                'Chase right',
            ],
        ]);
    });

    it('asks for what its label says, and walks near the edges of the page', () => {
        const requests = poseGroups.flatMap(({ buttons }) =>
            buttons.map(({ request }) => request(1000)),
        );

        expect(requests).toEqual(
            expect.arrayContaining([
                { type: 'pose', pose: 'smoke', ms: 3000 },
                { type: 'pose', pose: 'light', ms: 3000 },
                { type: 'pose', pose: 'transform', ms: 3000 },
                { type: 'mood', mood: 'proud', ms: 3000 },
                { type: 'mood', mood: 'burnt', ms: 3000 },
                { type: 'go', to: { x: 80 }, pace: 'run' },
                { type: 'go', to: { x: 920 }, pace: 'walk' },
            ]),
        );
    });
});
