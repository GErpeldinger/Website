import { expect, it } from 'vitest';
import { drawDrone, placeDrone } from '../../../../assets/game/hologram/drone';
import { HOUSE } from '../../../../assets/game/projection/house';
import { viewOf } from '../../../../assets/game/projection/view';

const view = {
    ...viewOf({ width: 1440, height: 900, ground: 796 }, HOUSE),
    drone: { x: 500, y: 60, size: 100 },
};

it('is a drawing of its own each time', () => {
    const drone = drawDrone();
    expect(drone.getAttribute('class')).toBe('drone');
    expect(drawDrone()).not.toBe(drone);
});

it('hovers where the page has it, and leans the way it goes', () => {
    const drone = drawDrone();
    placeDrone(drone, view, { x: 0, y: 0 });
    expect(drone.style.width).toBe('100px');
    expect(drone.style.transform).toBe('translate(450px, 30px) rotate(0deg)');
    placeDrone(drone, view, { x: 10, y: -4 });
    expect(drone.style.transform).toBe('translate(460px, 26px) rotate(4deg)');
});
