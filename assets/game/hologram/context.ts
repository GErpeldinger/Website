// A page keeps a few contexts at most: this one is free now, not when it is collected.
export const giveBack = (gl: WebGL2RenderingContext): void => {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
};

// What the browser lacks for the hologram.
export type Lack = 'webgl' | 'card';

// None when the processor would draw in place of a graphics card: a torn picture then holds the page for
// 0.7 s. `anyway`, the visitor asked for it all the same. It says what is missing, and the console too.
export const openContext = (
    canvas: HTMLCanvasElement,
    anyway = false,
): WebGL2RenderingContext | Lack => {
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: !anyway,
    });
    if (gl) {
        return gl;
    }
    const slow = document.createElement('canvas').getContext('webgl2');
    if (slow) {
        giveBack(slow);
    }
    console.info(
        slow
            ? 'No hologram: this browser draws without a graphics card.'
            : 'No hologram: WebGL2 is not available.',
    );
    return slow ? 'card' : 'webgl';
};
