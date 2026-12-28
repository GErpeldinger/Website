import { expect, it } from 'vitest';
import { Stay } from '../../../../assets/game/physics/stay';

const after = (...points: [x: number, y: number][]): number => {
    const stay = new Stay();
    for (const [x, y] of points) {
        stay.at({ x, y });
    }
    return stay.steps;
};

it('counts the steps since it came to a spot, up to 4 px around it', () => {
    expect(new Stay().steps).toBe(0);
    expect(after([10, 20])).toBe(0);
    expect(after([10, 20], [14, 20], [10, 16])).toBe(2);
    // From where it was first, not from the last step: it may creep.
    expect(after([10, 20], [13, 20], [16, 20])).toBe(0);
    expect(after([10, 20], [10, 24.1])).toBe(0);
    expect(after([10, 20], [40, 50], [40, 50])).toBe(1);
});

it('starts again from anywhere once told to forget', () => {
    const stay = new Stay();
    stay.at({ x: 10, y: 20 });
    stay.at({ x: 10, y: 20 });

    stay.forget();
    expect(stay.steps).toBe(0);
    stay.at({ x: 10, y: 20 });
    expect(stay.steps).toBe(0);
});
