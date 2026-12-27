import {
    deliveredAt,
    deliveryTime,
    type Delivery,
    type Spot,
} from './delivery';

// How long a piece stays where it stopped on its way, in ms, when nobody sends it on.
export const ASTRAY_FOR = 2000;

interface Flight {
    delivery: Delivery;
    // How long it has been in the air, in ms.
    spent: number;
    // The rest of its way, when this one stops short of home.
    onward?: Delivery;
}

// The pieces on their way home by themselves. It knows no body: `Pieces` moves each one where
// it is told, pins the ones that got there, and stops the ones something turned loose.
export class Deliveries {
    readonly #flights = new Map<number, Flight>();

    // The pieces in the air.
    get running(): number[] {
        return [...this.#flights.keys()];
    }

    has(id: number): boolean {
        return this.#flights.has(id);
    }

    // It stopped on its way, and waits to be sent on.
    astray(id: number): boolean {
        const flight = this.#flights.get(id);
        return (
            flight?.onward !== undefined &&
            flight.spent >= deliveryTime(flight.delivery)
        );
    }

    // Home, or to where it is to `stop` for a while first. It goes on by itself, so whatever becomes
    // of the one who sent it there, it cannot stay.
    start(id: number, delivery: Delivery, stop?: Spot): void {
        this.#flights.set(
            id,
            stop
                ? {
                      delivery: { ...delivery, home: stop, lean: stop.angle },
                      spent: 0,
                      onward: { ...delivery, from: stop, path: 'arc' },
                  }
                : { delivery, spent: 0 },
        );
    }

    stop(id: number): void {
        this.#flights.delete(id);
    }

    // Moves each piece on by `ms`, and gives back the ones that are home: `Pieces` stops them.
    step(ms: number, move: (id: number, at: Spot) => void): number[] {
        const home: number[] = [];
        for (const [id, flight] of this.#flights) {
            const { delivery, onward } = flight;
            flight.spent += ms;
            move(id, deliveredAt(delivery, flight.spent));
            const left = deliveryTime(delivery) - flight.spent;
            if (onward) {
                if (left <= -ASTRAY_FOR) {
                    this.start(id, onward);
                }
            } else if (left <= 0) {
                home.push(id);
            }
        }
        return home;
    }
}
