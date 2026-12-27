import type { Act, Context } from '../../../brain/behaviour';
import type { RebuildStyle } from '../../../events/game_events';
import type { Mood } from '../../../ports/monkey';
import type { Programme } from './programme';
import { isOpening } from './surprises';

const CAUSES = {
    bomb: 'rebuildBomb',
    tornado: 'rebuildStorm',
    gravity: 'rebuildFloat',
} as const;

// What each style looks like as he sets to work, and what he says of it a little later.
export const STYLES: Readonly<
    Record<RebuildStyle, { mood: Mood; line: string }>
> = {
    showman: { mood: 'proud', line: 'styleShowman' },
    foreman: { mood: 'calm', line: 'styleForeman' },
    grump: { mood: 'cross', line: 'styleGrump' },
};

// The first words of a pressed rebuild: about what he finds.
export const openingLine = (
    { wreckedBy }: Context,
    { size }: Programme,
): string =>
    size === 'one'
        ? 'rebuildOne'
        : wreckedBy === undefined
          ? 'back'
          : CAUSES[wreckedBy];

// His first words, but for a show that starts with a surprise, which has its own.
export const open = (act: Act, { surprise }: Programme, line: string): void => {
    if (!isOpening(surprise, act.context())) {
        act.say(line, undefined, { force: true });
    }
};

// Every line of an opening, for a behaviour to declare.
export const OPENING_LINES: readonly string[] = [
    'back',
    'rebuildOne',
    ...Object.values(CAUSES),
    ...Object.values(STYLES).map(({ line }) => line),
];
