import { describe, expect, expectTypeOf, it } from 'vitest';
import { MONKEY_WIDTH } from '../../../../assets/game/physics/bodies';
import type { MotorRequest } from '../../../../assets/game/ports/motor';
import {
    WALL_MARGIN,
    type ChosenPose,
    type DeliveryPath,
    type Destination,
    type Facing,
    type Misplaced,
    type Mood,
    type MonkeyRequest,
    type MonkeyRequestType,
    type Pace,
    type Pose,
} from '../../../../assets/game/ports/monkey';

// The monkey's requests have no code: this is their contract, checked by the compiler.
describe('the monkey requests', () => {
    it('name the poses, moods and directions the Look can show', () => {
        expectTypeOf<Pose>().toEqualTypeOf<
            | 'stand'
            | 'smoke'
            | 'talk'
            | 'light'
            | 'transform'
            | 'flick'
            | 'frame'
            | 'dust'
            | 'bow'
            | 'kick'
            | 'impatient'
            | 'swat'
            | 'whistle'
            | 'gaze'
            | 'slip'
            | 'perch'
            | 'carry'
            | 'strain'
            | 'drag'
            | 'tumble'
            | 'fly'
            | 'hang'
            | 'climb'
            | 'pullup'
            | 'shin'
            | 'sit'
        >();
        expectTypeOf<Mood>().toEqualTypeOf<
            'calm' | 'scared' | 'cross' | 'proud' | 'burnt'
        >();
        expectTypeOf<Facing>().toEqualTypeOf<'left' | 'right'>();
        expectTypeOf<Pace>().toEqualTypeOf<'walk' | 'run' | 'chase'>();
    });

    it('leave the poses that follow the body to the body', () => {
        expectTypeOf<ChosenPose>().toEqualTypeOf<
            | 'stand'
            | 'smoke'
            | 'talk'
            | 'light'
            | 'transform'
            | 'flick'
            | 'frame'
            | 'dust'
            | 'bow'
            | 'kick'
            | 'impatient'
            | 'swat'
            | 'whistle'
            | 'gaze'
            | 'slip'
            | 'perch'
        >();
    });

    it('are the twenty-eight the Motor understands', () => {
        expectTypeOf<MonkeyRequestType>().toEqualTypeOf<
            | 'go'
            | 'hang'
            | 'visit'
            | 'face'
            | 'stand'
            | 'stop'
            | 'pose'
            | 'mood'
            | 'watch'
            | 'duck'
            | 'carry'
            | 'scoop'
            | 'kick'
            | 'place'
            | 'strain'
            | 'drag'
            | 'send'
            | 'misplace'
            | 'plant'
            | 'drop'
            | 'topple'
            | 'enter'
            | 'lose'
            | 'jump'
            | 'fly'
            | 'pickup'
            | 'discard'
            | 'relight'
        >();
    });

    it('are the requests of a Motor of the monkey', () => {
        expectTypeOf<MonkeyRequest>().toExtend<MotorRequest>();
        expectTypeOf<Extract<MonkeyRequest, { type: 'go' }>>().toEqualTypeOf<{
            type: 'go';
            to: Destination;
            pace?: Pace;
            through?: boolean;
            wary?: true;
            stays?: true;
        }>();
        expectTypeOf<
            Extract<MonkeyRequest, { type: 'carry' }>
        >().toEqualTypeOf<{
            type: 'carry';
            piece: number;
            pace?: Pace;
        }>();
        expectTypeOf<Extract<MonkeyRequest, { type: 'send' }>>().toEqualTypeOf<{
            type: 'send';
            pieces: readonly number[];
            path: DeliveryPath;
            gap: number;
            lean?: number;
            held?: true;
        }>();
        expectTypeOf<Extract<MonkeyRequest, { type: 'jump' }>>().toEqualTypeOf<{
            type: 'jump';
            vx: number;
            vy: number;
            reach?: number;
            top?: true;
        }>();
        expectTypeOf<
            Extract<MonkeyRequest, { type: 'misplace' }>
        >().toEqualTypeOf<{
            type: 'misplace';
            pieces: readonly number[];
            how: Misplaced;
            gap: number;
        }>();
        expectTypeOf<
            Extract<MonkeyRequest, { type: 'plant' }>
        >().toEqualTypeOf<{ type: 'plant'; piece: number; side: Facing }>();
        expectTypeOf<
            Extract<MonkeyRequest, { type: 'topple' }>
        >().toEqualTypeOf<{ type: 'topple'; ms: number }>();
    });
});

describe('the wall margin', () => {
    it('is half his width: the body cannot go nearer a wall', () => {
        expect(WALL_MARGIN).toBe(MONKEY_WIDTH / 2);
    });
});
