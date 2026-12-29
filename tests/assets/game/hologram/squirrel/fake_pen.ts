import { vi } from 'vitest';

type Call = (string | number)[];

const round = (value: unknown): string | number =>
    typeof value === 'number' ? Math.round(value * 100) / 100 : String(value);

// The path of the browser, which keeps what it was asked to draw.
class FakePath {
    readonly calls: Call[] = [];
    moveTo(...values: number[]): void {
        this.calls.push(['moveTo', ...values.map(round)]);
    }
    arc(...values: number[]): void {
        this.calls.push(['arc', ...values.map(round)]);
    }
    closePath(): void {
        this.calls.push(['closePath']);
    }
}

export interface Drawn {
    does: 'fill' | 'clip' | 'clear' | 'save' | 'restore';
    ink?: string;
    mode?: string;
    path?: Call[];
    box?: number[];
}

// happy-dom draws nothing: this pen says what it was asked for, in order.
export class FakePen {
    fillStyle = '';
    globalCompositeOperation = 'source-over';
    log: Drawn[] = [];
    fill({ calls }: FakePath): void {
        this.log.push({
            does: 'fill',
            ink: this.fillStyle,
            mode: this.globalCompositeOperation,
            path: calls,
        });
    }
    clip({ calls }: FakePath): void {
        this.log.push({ does: 'clip', path: calls });
    }
    clearRect(...box: number[]): void {
        this.log.push({ does: 'clear', box });
    }
    save(): void {
        this.log.push({ does: 'save' });
    }
    restore(): void {
        this.log.push({ does: 'restore' });
    }
    get context(): CanvasRenderingContext2D {
        return this as unknown as CanvasRenderingContext2D;
    }
}

export const fakePaths = (): void => {
    vi.stubGlobal('Path2D', FakePath);
};
