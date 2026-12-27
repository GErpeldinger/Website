import {
    deliveredAt,
    deliveryTime,
    type Delivery,
    type Spot,
} from './delivery';

interface Flight {
    delivery: Delivery;
    // How long it has been in the air, in ms.
    spent: number;
}

// The pieces on their way home by themselves. It knows no body: the world moves each piece where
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

    start(id: number, delivery: Delivery): void {
        this.#flights.set(id, { delivery, spent: 0 });
    }

    stop(id: number): void {
        this.#flights.delete(id);
    }

    // Moves each piece on by `ms`, and gives back the ones that are home: the world stops them.
    step(ms: number, move: (id: number, at: Spot) => void): number[] {
        const home: number[] = [];
        for (const [id, flight] of this.#flights) {
            flight.spent += ms;
            move(id, deliveredAt(flight.delivery, flight.spent));
            if (flight.spent >= deliveryTime(flight.delivery)) {
                home.push(id);
            }
        }
        return home;
    }
}
