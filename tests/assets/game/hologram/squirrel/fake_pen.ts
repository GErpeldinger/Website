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
    quadraticCurveTo(...values: number[]): void {
        this.calls.push(['quadraticCurveTo', ...values.map(round)]);
    }
    closePath(): void {
        this.calls.push(['closePath']);
    }
}

export interface Drawn {
    does: 'fill' | 'clip' | 'clear' | 'save' | 'restore' | 'stroke';
    // How wide and how strong a stroke is.
    wide?: number;
    strong?: number;
    ink?: string;
    mode?: string;
    path?: Call[];
    box?: number[];
}

// happy-dom draws nothing: this pen says what it was asked for, in order.
export class FakePen {
    fillStyle = '';
    strokeStyle = '';
    lineWidth = 1;
    lineCap = 'butt';
    globalAlpha = 1;
    globalCompositeOperation = 'source-over';
    log: Drawn[] = [];
    #line: Call[] = [];
    beginPath(): void {
        this.#line = [];
    }
    moveTo(...values: number[]): void {
        this.#line.push(['moveTo', ...values.map(round)]);
    }
    lineTo(...values: number[]): void {
        this.#line.push(['lineTo', ...values.map(round)]);
    }
    stroke(): void {
        this.log.push({
            does: 'stroke',
            ink: this.strokeStyle,
            wide: this.lineWidth,
            strong: this.globalAlpha,
            path: this.#line,
        });
    }
    fill({ calls }: FakePath): void {
        this.log.push({
            does: 'fill',
            ink: this.fillStyle,
            ...(this.globalAlpha < 1 && { strong: this.globalAlpha }),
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
