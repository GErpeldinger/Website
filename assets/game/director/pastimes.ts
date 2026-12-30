import type { Scenario, ScenarioGame } from './scenarios';

// Starts one of his behaviours by the usual rules of priority, as the Behaviours tab does, and
// says why when it does not start.
export const makeHim =
    (id: string, refusal: string) =>
    (game: ScenarioGame): string | undefined =>
        game.engine.brain('monkey')?.start(id) === true ? undefined : refusal;

// What he does by himself, with nothing to do.
export const pastimes: readonly Scenario[] = [
    {
        label: 'He goes and sits down',
        note: 'What he does half of the time once he has tidied up by himself: he walks to the armchair of the hologram and smokes there for 90 s, or until something calls him. With no hologram, he only says so.',
        run: makeHim('monkey/sit', 'He is at something more important.'),
    },
    {
        label: 'He plays the cards',
        note: 'What he does now and then on a whole page left alone: he climbs onto the three cards and plays them. Point at one and he stops, with that card open.',
        run: makeHim('monkey/play', 'He is busy: he only plays in idle time.'),
    },
];
