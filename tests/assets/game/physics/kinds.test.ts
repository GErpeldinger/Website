import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PieceKind } from '../../../../assets/game/events/game_events';
import {
    densityOf,
    heightScaleOf,
    kindOf,
    traitsOf,
} from '../../../../assets/game/physics/kinds';
import type { Weight } from '../../../../assets/game/physics/kinds';
import table from '../../../../assets/game/physics/kinds.json';

// Each list is checked against its union by the compiler (satisfies), and the union against the
// list (the Exclude check), so the JSON's keys can neither miss nor add a name.
const kindNames = [
    'letter',
    'block',
    'link',
] as const satisfies readonly PieceKind[];
const weightNames = [
    'light',
    'medium',
    'heavy',
] as const satisfies readonly Weight[];
const everyKind: Exclude<PieceKind, (typeof kindNames)[number]> extends never
    ? true
    : never = true;
const everyWeight: Exclude<Weight, (typeof weightNames)[number]> extends never
    ? true
    : never = true;

describe('kinds.json', () => {
    it('names exactly the kinds and the weights of the engine', () => {
        expect(everyKind).toBe(true);
        expect(everyWeight).toBe(true);
        expect(Object.keys(table.kinds).sort()).toEqual([...kindNames].sort());
        expect(Object.keys(table.densities).sort()).toEqual(
            [...weightNames].sort(),
        );
    });

    it('gives every kind a default weight that has a density', () => {
        for (const traits of Object.values(table.kinds)) {
            expect(Object.keys(table.densities)).toContain(traits.weight);
        }
    });
});

describe('kindOf', () => {
    it.each(['letter', 'block', 'link'] as const)('knows %s', (kind) => {
        expect(kindOf(kind)).toBe(kind);
    });

    it.each([null, undefined, '', 'photo', 'Letter'])(
        'does not know %j',
        (value) => {
            expect(kindOf(value)).toBeUndefined();
        },
    );
});

describe('traitsOf', () => {
    it('gives each kind the defaults of the table in docs/architecture.md', () => {
        const docs = readFileSync('docs/architecture.md', 'utf8');
        const rows = [
            ...docs.matchAll(
                /^\| `(\w+)` +\|[^|]*\| (yes|no), (yes|no), (yes|no), (\w+) +\|$/gm,
            ),
        ];
        const flag = (word: string | undefined): boolean => word === 'yes';

        expect(rows.map((row) => row[1])).toEqual(Object.keys(table.kinds));
        for (const [, name, grabbable, hangable, breakable, weight] of rows) {
            const kind = kindOf(name);
            if (kind === undefined) {
                throw new Error(
                    `Unknown kind in the docs table: ${String(name)}`,
                );
            }
            expect(traitsOf(kind, {})).toEqual({
                grabbable: flag(grabbable),
                hangable: flag(hangable),
                breakable: flag(breakable),
                weight,
                round: false,
            });
        }
    });

    it('lets each attribute override its default', () => {
        expect(
            traitsOf('letter', {
                grabbable: 'false',
                hangable: 'true',
                breakable: 'true',
                weight: 'heavy',
                shape: 'round',
            }),
        ).toEqual({
            grabbable: false,
            hangable: true,
            breakable: true,
            weight: 'heavy',
            round: true,
        });
        expect(
            traitsOf('link', { hangable: 'false', weight: 'light' }),
        ).toEqual({
            grabbable: true,
            hangable: false,
            breakable: false,
            weight: 'light',
            round: false,
        });
    });

    it('keeps the default for a missing or invalid value', () => {
        expect(
            traitsOf('link', {
                grabbable: null,
                hangable: 'yes',
                breakable: '',
                weight: 'huge',
                shape: 'square',
            }),
        ).toEqual(traitsOf('link', {}));
    });
});

describe('densityOf', () => {
    it('grows with the weight, the medium one being the prototype density', () => {
        expect(densityOf('medium')).toBe(0.0014);
        expect(densityOf('light')).toBeLessThan(densityOf('medium'));
        expect(densityOf('heavy')).toBeGreaterThan(densityOf('medium'));
    });
});

describe('heightScaleOf', () => {
    it('trims a letter, whose line box is taller than its glyph', () => {
        expect(heightScaleOf('letter')).toBe(0.74);
        expect(heightScaleOf('block')).toBe(1);
        expect(heightScaleOf('link')).toBe(1);
    });
});
