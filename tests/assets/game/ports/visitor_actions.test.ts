import { beforeEach, describe, expect, it } from 'vitest';
import {
    EventBus,
    type Origin,
} from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import {
    visitorActions,
    type VisitorAction,
} from '../../../../assets/game/ports/visitor_actions';

let events: EventBus<GameEvents>;
let counted: VisitorAction[];
let stop: () => void;

beforeEach(() => {
    events = new EventBus<GameEvents>();
    counted = [];
    stop = visitorActions(events, (action) => {
        counted.push(action);
    });
});

const blow = (origin?: Origin): void => {
    const at = { x: 0, y: 0 };
    events.emit('bomb.exploded', { id: 1, at, radius: 260, freed: [] }, origin);
};
const throwPiece = (origin?: Origin): void => {
    events.emit('item.thrown', { id: 1, kind: 'letter', speed: 12 }, origin);
};
const free = (id: number, origin?: Origin): void => {
    events.emit('item.freed', { id, kind: 'letter', by: 'bomb' }, origin);
};
const restore = (id: number): void => {
    events.emit('item.restored', { id, kind: 'letter' });
};
const askRebuild = (origin?: Origin): void => {
    events.emit('rebuild.requested', undefined, origin);
};

describe('the visitor’s actions', () => {
    it('counts a bomb when it blows, not when it is placed or put out', () => {
        events.emit('bomb.placed', { id: 1, at: { x: 0, y: 0 } });
        events.emit('bomb.cancelled', { id: 1 });
        expect(counted).toEqual([]);

        blow();
        expect(counted).toEqual(['bombs']);
    });

    it('counts a tornado when it starts', () => {
        events.emit('tornado.started', { x: 10 });
        events.emit('tornado.ended', undefined);

        expect(counted).toEqual(['tornadoes']);
    });

    it('counts a throw when the hand lets go fast, not a grab or a drop', () => {
        const piece = { id: 1, kind: 'letter' } as const;
        events.emit('item.grabbed', {
            ...piece,
            at: { x: 0, y: 0 },
            ofName: false,
        });
        events.emit('item.dropped', piece);
        expect(counted).toEqual([]);

        throwPiece();
        expect(counted).toEqual(['throws']);
    });

    it('counts a throw of the monkey himself as one, not a grab or a drop', () => {
        events.emit('monkey.grabbed', { at: { x: 0, y: 0 } });
        events.emit('monkey.dropped', undefined);
        expect(counted).toEqual([]);

        events.emit('monkey.thrown', { speed: 20 });
        expect(counted).toEqual(['throws']);
    });

    it('counts nothing of what the director panel fires', () => {
        blow('director');
        events.emit('tornado.started', { x: 10 }, 'director');
        throwPiece('director');
        free(1);
        askRebuild('director');

        expect(counted).toEqual([]);
    });

    it('stops with the game', () => {
        stop();
        blow();
        throwPiece();

        expect(counted).toEqual([]);
    });
});

describe('a repair', () => {
    it('is asked for by the visitor, once, however often he presses', () => {
        free(1);
        free(2);
        askRebuild();
        askRebuild();
        restore(1);
        askRebuild();

        expect(counted).toEqual(['repairs']);
    });

    it('counts again once something else is broken', () => {
        free(1);
        askRebuild();
        restore(1);
        free(1);
        askRebuild();

        expect(counted).toEqual(['repairs', 'repairs']);
    });

    it('needs something to repair', () => {
        askRebuild();
        free(1);
        restore(1);
        askRebuild();

        expect(counted).toEqual([]);
    });

    it('is not owed any more once the page is measured again, whole', () => {
        free(1);
        free(2);
        events.emit('page.measured', undefined);
        askRebuild();
        expect(counted).toEqual([]);

        free(1);
        askRebuild();
        expect(counted).toEqual(['repairs']);
    });

    it('is still owed when only a part went back by itself', () => {
        free(1);
        free(2);
        restore(1);
        askRebuild();

        expect(counted).toEqual(['repairs']);
    });

    it('is not one when the monkey tidies up on his own', () => {
        free(1);
        events.emit('visitor.idle', undefined);
        restore(1);
        events.emit('rebuild.finished', { finale: 'bow' });

        expect(counted).toEqual([]);
    });

    it('is not one when he throws home what is in his way to his cigarette', () => {
        free(1);
        events.emit('cig.lost', { cause: 'hit', at: { x: 0, y: 0 } });
        restore(1);
        askRebuild();

        expect(counted).toEqual([]);
    });

    it('does not count what the director panel broke', () => {
        free(1, 'director');
        askRebuild();

        expect(counted).toEqual([]);
    });
});
