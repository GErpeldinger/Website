import { Controller } from '@hotwired/stimulus';
import { Batch } from '../board/batch';
import { serverLink } from '../board/server_link';
import { Tally } from '../board/tally';
import type { Counts } from '../board/totals';
import { whileSeen } from '../board/while_seen';
import type { Game } from '../game/game';
import {
    visitorActionNames,
    visitorActions,
    type VisitorAction,
} from '../game/ports/visitor_actions';

const grouped = (number: number): string =>
    new Intl.NumberFormat(document.documentElement.lang).format(number);

// What the hologram shows of a change: which counts, and whether the visitor who sees it made it.
export interface Moved {
    actions: readonly VisitorAction[];
    own: boolean;
}

// The live board. The server rendered its totals in the page: this sends what the visitor does in
// the game, and keeps the totals as every visitor moves them, his own at once, and who is online. The
// numbers are read in the page, and seen on the power line of the hologram, which is told what moved.
export default class extends Controller<HTMLElement> {
    static override targets = ['total', 'online'];
    static override values = { url: String, stream: String };
    declare readonly totalTargets: HTMLElement[];
    declare readonly onlineTarget: HTMLElement;
    declare readonly urlValue: string;
    declare readonly streamValue: string;

    #batch: Batch | undefined;
    #tally: Tally | undefined;
    // What moves now is what the visitor just did.
    #own = false;
    // The dash the server wrote for the visitors online: only an open stream has their number.
    #unknown: readonly ChildNode[] = [];
    #leave: (() => void) | undefined;
    #stopCounting: (() => void) | undefined;

    override connect(): void {
        const link = serverLink(this.urlValue, this.streamValue);
        const tally = new Tally((shown) => {
            this.#show(shown);
        });
        tally.hear(this.#rendered());
        this.#tally = tally;
        this.#batch = new Batch((report) => {
            tally.sent(report);
            void link.send(report).then((totals) => {
                tally.settle(report, totals);
            });
        });
        this.#unknown = [...this.onlineTarget.childNodes];
        this.#leave = whileSeen(() =>
            link.follow(
                (totals) => {
                    tally.hear(totals);
                },
                (online) => {
                    this.#showOnline(online);
                },
            ),
        );
    }

    override disconnect(): void {
        this.stop();
        this.#leave?.();
    }

    start({ detail }: CustomEvent<{ game: Pick<Game, 'events'> }>): void {
        this.#stopCounting = visitorActions(detail.game.events, (action) => {
            this.#batch?.add(action);
            this.#own = true;
            this.#tally?.did(action);
            this.#own = false;
        });
    }

    stop(): void {
        this.#stopCounting?.();
        this.send();
    }

    // Also when the page is hidden: it may never be seen again.
    send(): void {
        this.#batch?.flush();
    }

    // The box by the road is pressed: every count shows.
    read(): void {
        this.#tell({ actions: visitorActionNames, own: true });
    }

    #tell(detail: Moved): void {
        this.dispatch('moved', { target: window, detail });
    }

    // The totals the server wrote in the page. A counter it had none for shows a dash.
    #rendered(): Counts {
        const totals: Counts = {};
        for (const { dataset } of this.totalTargets) {
            if (dataset.total !== undefined) {
                totals[dataset.actionName as VisitorAction] = Number(
                    dataset.total,
                );
            }
        }
        return totals;
    }

    #showOnline(online: number | null): void {
        if (online === null) {
            this.onlineTarget.replaceChildren(...this.#unknown);
        } else {
            this.onlineTarget.textContent = grouped(online);
        }
    }

    // The text changes in silence: the board is no live region, or it would talk over the monkey.
    #show(totals: Counts): void {
        const moved = new Set<VisitorAction>();
        for (const element of this.totalTargets) {
            const action = element.dataset.actionName as VisitorAction;
            const total = totals[action];
            const shown = Number(element.dataset.total ?? -1);
            if (total === undefined) {
                continue;
            }
            if (total !== shown) {
                element.dataset.total = String(total);
                element.textContent = grouped(total);
            }
            // Not when it goes back, as his action was not counted.
            if (total > shown) {
                moved.add(action);
            }
        }
        if (moved.size > 0) {
            this.#tell({ actions: [...moved], own: this.#own });
        }
    }
}
