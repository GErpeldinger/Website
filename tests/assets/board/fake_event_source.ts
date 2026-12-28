// The browser's event stream, as a test drives it: happy-dom has none.
export class FakeEventSource extends EventTarget {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 2;
    static opened: FakeEventSource[] = [];
    closed = false;
    readyState: number = FakeEventSource.CONNECTING;

    constructor(readonly url: string) {
        super();
        FakeEventSource.opened.push(this);
    }

    close(): void {
        this.closed = true;
    }

    // The server answers: the first time, and each time the browser connects again by itself.
    open(): void {
        this.readyState = FakeEventSource.OPEN;
        this.dispatchEvent(new Event('open'));
    }

    // A network error: the browser connects again by itself.
    drop(): void {
        this.fail(FakeEventSource.CONNECTING);
    }

    // An HTTP error, such as a 429: the browser gives up.
    refuse(): void {
        this.fail(FakeEventSource.CLOSED);
    }

    private fail(readyState: number): void {
        this.readyState = readyState;
        this.dispatchEvent(new Event('error'));
    }

    say(data: string): void {
        this.dispatchEvent(new MessageEvent('message', { data }));
    }
}
