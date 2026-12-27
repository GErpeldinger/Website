import type { ClockView } from '../clock/clock';
import type { Announcement, GameEvents } from '../events/game_events';
import type { Speaker } from '../lines/speaker';
import type { MotorRequest } from '../ports/motor';
import type {
    Act,
    Behaviour,
    Context,
    ContextSource,
    Trigger,
} from './behaviour';

export interface BriefingOptions {
    actor: string;
    clock: ClockView;
    sources?: readonly ContextSource[];
    speaker?: Speaker;
    // A line was said, not held back.
    said: (line: GameEvents['line.said']) => void;
    emit: <Name extends Announcement>(
        name: Name,
        payload: GameEvents[Name],
    ) => void;
}

// What a behaviour is given: the world as it reads it, and what it can do besides asking the Motor.
export class Briefing {
    readonly #options: BriefingOptions;

    constructor(options: BriefingOptions) {
        this.#options = options;
    }

    context(trigger: Trigger | undefined): Context {
        const { actor, clock, sources = [] } = this.#options;
        const fields = Object.assign(
            {},
            ...sources.map((source) => source()),
        ) as object;
        return { ...fields, actor, now: clock.now(), trigger };
    }

    act<Request extends MotorRequest>(
        behaviour: Behaviour<Request>,
        trigger: Trigger | undefined,
    ): Act {
        const { actor, speaker, said, emit } = this.#options;
        return {
            say: (key, params, options): boolean => {
                if (behaviour.lines?.includes(key) !== true) {
                    throw new Error(
                        `${behaviour.id} says "${key}" without declaring it in lines.`,
                    );
                }
                if (!speaker) {
                    throw new Error(`${actor} has no voice.`);
                }
                const text = speaker.say(key, params, options);
                if (text === undefined) {
                    return false;
                }
                said({ actor, key, text });
                return true;
            },
            emit,
            context: () => this.context(trigger),
        };
    }
}
