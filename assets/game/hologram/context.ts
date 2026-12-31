// A page keeps a few contexts at most: this one is free now, not when it is collected.
export const giveBack = (gl: WebGL2RenderingContext): void => {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
};

// None when the processor would draw in place of a graphics card: a torn picture then holds the page for
// 0.7 s. The page is complete without the hologram, and the console says why there is none.
export const openContext = (
    canvas: HTMLCanvasElement,
): WebGL2RenderingContext | undefined => {
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: true,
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
    return undefined;
};
