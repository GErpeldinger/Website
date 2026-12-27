import { describe, expect, it } from 'vitest';
import { flick } from '../../../../../../assets/game/activities/monkey/rebuild/flick';
import type { Act } from '../../../../../../assets/game/brain/behaviour';
import { piece, type LiveContext } from '../stage';

const acting = (world: LiveContext & { now: number }): Act => ({
    say: () => true,
    emit: () => undefined,
    context: () => ({ actor: 'monkey', ...world }),
});
const letter = piece(3, 50, { homeX: 500, light: true });

describe('flicking the forgotten letter in', () => {
    it('picks it up, turns his back to its home, lets it go, and holds the pose until it lands', () => {
        const world = {
            now: 0,
            monkeyX: 60,
            reducedMotion: false,
            flyingPieces: [] as number[],
        };
        const steps = flick(acting(world), letter);

        expect(steps.next().value).toEqual({
            type: 'carry',
            piece: 3,
            pace: 'run',
        });
        expect(steps.next('done').value).toEqual({
            type: 'face',
            direction: 'left',
        });
        expect(steps.next('done').value).toEqual({
            type: 'pose',
            pose: 'flick',
            ms: 200,
        });
        expect(steps.next('done').value).toEqual({
            type: 'send',
            pieces: [3],
            path: 'disc',
            gap: 0,
        });
        world.flyingPieces = [3];
        expect(steps.next('done').value).toEqual({
            type: 'pose',
            pose: 'flick',
            ms: 100,
        });
        world.flyingPieces = [4];
        expect(steps.next('done')).toEqual({ done: true, value: 'done' });
    });

    it('turns right when home is on his left', () => {
        const turned = (
            monkeyX: number | undefined,
            homeX: number,
        ): unknown => {
            const steps = flick(
                acting({
                    now: 0,
                    ...(monkeyX === undefined ? {} : { monkeyX }),
                }),
                {
                    ...letter,
                    homeX,
                },
            );
            steps.next();
            return steps.next('done').value;
        };

        expect(turned(501, 500)).toEqual({ type: 'face', direction: 'right' });
        expect(turned(500, 500)).toEqual({ type: 'face', direction: 'left' });
        expect(turned(undefined, -1)).toEqual({
            type: 'face',
            direction: 'right',
        });
    });

    it('sends it without a spin under reduced motion, or when it does not know', () => {
        for (const over of [{ reducedMotion: true }, {}]) {
            const steps = flick(acting({ now: 0, ...over }), letter);
            steps.next();
            steps.next('done');
            steps.next('done');

            expect(steps.next('done').value).toMatchObject({
                path: 'straight',
            });
        }
    });

    it('fails when he could not pick it up, or when it did not leave', () => {
        const kept = flick(acting({ now: 0 }), letter);
        kept.next();
        expect(kept.next('failed')).toEqual({ done: true, value: 'failed' });

        const stuck = flick(acting({ now: 0 }), letter);
        stuck.next();
        stuck.next('done');
        stuck.next('done');
        stuck.next('done');
        expect(stuck.next('failed')).toEqual({ done: true, value: 'failed' });
    });
});
