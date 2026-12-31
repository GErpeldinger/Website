import { beforeEach, afterEach, expect, it, vi, type Mock } from 'vitest';
import {
    giveBack,
    openContext,
} from '../../../../assets/game/hologram/context';

const loseContext = vi.fn();
const gl = {
    getExtension: (name: string): unknown =>
        name === 'WEBGL_lose_context' ? { loseContext } : null,
} as unknown as WebGL2RenderingContext;

let asked: [on: HTMLCanvasElement, ...unknown[]][];
let answers: (WebGL2RenderingContext | null)[];
let info: Mock<typeof console.info>;

beforeEach(() => {
    asked = [];
    answers = [];
    vi.clearAllMocks();
    info = vi.spyOn(console, 'info').mockReturnValue();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        function (this: HTMLCanvasElement, ...values: unknown[]) {
            asked.push([this, ...values]);
            return answers.shift() ?? null;
        },
    );
});

afterEach(() => {
    vi.restoreAllMocks();
});

it('asks for a context that a graphics card draws, and says nothing', () => {
    answers = [gl];
    const canvas = document.createElement('canvas');

    expect(openContext(canvas)).toBe(gl);
    expect(asked).toEqual([
        [
            canvas,
            'webgl2',
            {
                antialias: false,
                powerPreference: 'low-power',
                failIfMajorPerformanceCaveat: true,
            },
        ],
    ]);
    expect(info).not.toHaveBeenCalled();
    expect(loseContext).not.toHaveBeenCalled();
});

it('takes one that the processor draws when the visitor asked for it', () => {
    answers = [gl];

    expect(openContext(document.createElement('canvas'), true)).toBe(gl);
    expect(asked[0]?.[2]).toMatchObject({
        failIfMajorPerformanceCaveat: false,
    });
});

it('has none without a graphics card, says so, and keeps no context', () => {
    answers = [null, gl];
    const canvas = document.createElement('canvas');

    expect(openContext(canvas)).toBe('card');
    expect(asked).toHaveLength(2);
    expect(asked[1]?.[0]).not.toBe(canvas);
    expect(asked[1]?.slice(1)).toEqual(['webgl2']);
    expect(info).toHaveBeenCalledExactlyOnceWith(
        'No hologram: this browser draws without a graphics card.',
    );
    expect(loseContext).toHaveBeenCalledTimes(1);
});

it('has none without WebGL2, and says so', () => {
    expect(openContext(document.createElement('canvas'))).toBe('webgl');
    expect(info).toHaveBeenCalledExactlyOnceWith(
        'No hologram: WebGL2 is not available.',
    );
    expect(loseContext).not.toHaveBeenCalled();
});

it('gives a context back, where the browser can', () => {
    giveBack(gl);
    expect(loseContext).toHaveBeenCalledTimes(1);
    expect(() => {
        giveBack({
            getExtension: () => null,
        } as unknown as WebGL2RenderingContext);
    }).not.toThrow();
});
