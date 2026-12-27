// The browser's event stream, as a test drives it: happy-dom has none.
export class FakeEventSource extends EventTarget {
    static opened: FakeEventSource[] = [];
    closed = false;

    constructor(readonly url: string) {
        super();
        FakeEventSource.opened.push(this);
    }

    close(): void {
        this.closed = true;
    }

    // The server answers: the first time, and each time the browser connects again by itself.
    open(): void {
        this.dispatchEvent(new Event('open'));
    }

    say(data: string): void {
        this.dispatchEvent(new MessageEvent('message', { data }));
    }
}
