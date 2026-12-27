export type Uniforms = Readonly<Record<string, readonly number[]>>;

const HEAD = '#version 300 es\nprecision highp float;\n';

const compile = (
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    kind: GLenum,
    source: string,
): void => {
    const shader = gl.createShader(kind);
    if (!shader) {
        throw new Error('The graphics context is gone.');
    }
    gl.shaderSource(shader, HEAD + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`Shader: ${String(gl.getShaderInfoLog(shader))}`);
    }
    gl.attachShader(program, shader);
};

// A pair of shaders, and the uniforms they really use.
export class Program {
    readonly #gl: WebGL2RenderingContext;
    readonly #program: WebGLProgram;
    readonly #uniforms: { name: string; at: WebGLUniformLocation | null }[];

    constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
        const program = gl.createProgram();
        compile(gl, program, gl.VERTEX_SHADER, vertex);
        compile(gl, program, gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error(
                `Program: ${String(gl.getProgramInfoLog(program))}`,
            );
        }
        this.#gl = gl;
        this.#program = program;
        const length = Number(
            gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS),
        );
        this.#uniforms = Array.from({ length }, (_, i) => {
            const name = String(gl.getActiveUniform(program, i)?.name);
            // An array goes by its first element.
            return {
                name: name.replace('[0]', ''),
                at: gl.getUniformLocation(program, name),
            };
        });
    }

    // Every uniform is set each time: the shaders share most of them, and a frame has few programs.
    use(uniforms: Uniforms): void {
        const gl = this.#gl;
        gl.useProgram(this.#program);
        for (const { name, at } of this.#uniforms) {
            const value = uniforms[name];
            if (!value) {
                throw new Error(`No value for the uniform "${name}".`);
            }
            if (value.length === 1) {
                gl.uniform1fv(at, value);
            } else if (value.length === 2) {
                gl.uniform2fv(at, value);
            } else if (value.length === 3) {
                gl.uniform3fv(at, value);
            } else {
                // One box, or a list of them.
                gl.uniform4fv(at, value);
            }
        }
    }
}
