import { describe, expect, it } from 'vitest';
import hello from '../../../../../assets/game/activities/monkey/hello';
import smoke from '../../../../../assets/game/activities/monkey/smoke';
import type { ContextFields } from '../../../../../assets/game/brain/behaviour';
import { stage } from './stage';

const idle: Partial<ContextFields> = {
    hasCigarette: true,
    grounded: true,
    free: true,
};

describe('what he says as the visitor arrives', () => {
    it('comes once the page has had time to show', () => {
        const { events, advance, log } = stage(
            { hello, smoke },
            { context: idle },
        );

        events.emit('visitor.arrived', undefined);
        advance(899);
        expect(log).toEqual(['+monkey/hello']);
        advance(1);

        expect(log.slice(0, 2)).toEqual(['+monkey/hello', 'hello']);
    });

    it('is not said when nobody has just arrived', () => {
        const { events, advance, log } = stage({ hello }, { context: idle });

        events.emit('page.measured', undefined);
        advance(10_000);

        expect(log).toEqual([]);
    });
});
