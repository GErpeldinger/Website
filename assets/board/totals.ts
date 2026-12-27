import {
    visitorActionNames,
    type VisitorAction,
} from '../game/ports/visitor_actions';

// So many of each action: what a visitor did, or the site's totals. One that is absent says nothing.
export type Counts = Partial<Record<VisitorAction, number>>;

// What came from the server, down to the numbers the board can show.
export const totalsIn = (received: unknown): Counts => {
    const totals: Counts = {};
    if (typeof received !== 'object' || received === null) {
        return totals;
    }
    for (const name of visitorActionNames) {
        const total: unknown = Reflect.get(received, name);
        if (typeof total === 'number') {
            totals[name] = total;
        }
    }
    return totals;
};
