import { describe, expect, it } from 'vitest';
import wrecked from '../../../../../assets/game/activities/monkey/wrecked';
import comments from '../../../../../assets/game/activities/monkey/comments';
import { knowing } from './acting';
import { grabbed, stage, type LiveContext } from './stage';

const freed = { id: 0, kind: 'block', by: 'bomb' } as const;

// What he says when something frees a piece, in that world.
const complaint = (
    by: 'bomb' | 'impact' | 'grab',
    context: LiveContext,
): string[] => {
    const { events, log } = stage({ wrecked }, { context });
    events.emit('item.freed', { ...freed, by });
    return log.filter((entry) => !/^[+-]/u.test(entry));
};

describe('the monkey seeing his work wrecked', () => {
    it('says so, crossly, when a piece is freed just after one was put home', () => {
        const { events, motor, log, advance } = stage(
            { wrecked },
            { context: { restoredAt: 1000 } },
        );
        advance(11_000);

        events.emit('item.freed', freed);

        expect(log).toEqual(['+monkey/wrecked', 'cancel']);
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'cross', ms: 2000 },
        ]);
        expect(motor.layers).toEqual(['overlay']);
    });

    it('says so even right after another line', () => {
        const { events, log } = stage(
            { wrecked, comments },
            { context: { restoredAt: 0 } },
        );
        events.emit('item.grabbed', grabbed);

        events.emit('item.freed', freed);

        expect(log).toContain('cancel');
    });

    it('lets it go once the window has closed, or when nothing was rebuilt', () => {
        const late = stage({ wrecked }, { context: { restoredAt: 0 } });
        late.advance(10_001);
        late.events.emit('item.freed', freed);

        expect(late.log).toEqual([]);
        expect(complaint('bomb', {})).toEqual([]);
    });

    it.each<[string, boolean | undefined, string[]]>([
        ['complains of what a piece the visitor threw broke', true, ['cancel']],
        ['blames nobody for what he knocked loose himself', false, []],
        ['blames nobody when it does not know', undefined, []],
    ])('%s', (_what, visitorBreaking, lines) => {
        expect(complaint('impact', { restoredAt: 0, visitorBreaking })).toEqual(
            lines,
        );
    });

    it('needs to know what was freed', () => {
        expect(wrecked.canStart(knowing({ restoredAt: 0 }))).toBe(false);
    });

    it('leaves a visitor’s grab to the lazy rebuild’s stop, but not a bomb', () => {
        const tidying = { restoredAt: 0, running: ['monkey/lazy_rebuild'] };

        expect(complaint('grab', tidying)).toEqual([]);
        expect(complaint('bomb', tidying)).toEqual(['cancel']);
    });

    it('complains once for a blast that frees several pieces', () => {
        const { events, log, advance, motor } = stage(
            { wrecked },
            { context: { restoredAt: 0 } },
        );
        const complaints = (): number =>
            log.filter((entry) => entry === 'cancel').length;

        events.emit('item.freed', freed);
        events.emit('item.freed', { ...freed, id: 1 });

        expect(complaints()).toBe(1);
        advance(3999);
        motor.finish();
        events.emit('item.freed', { ...freed, id: 3 });
        expect(complaints()).toBe(1);
        advance(1);
        events.emit('item.freed', { ...freed, id: 2 });
        expect(complaints()).toBe(2);
    });
});
