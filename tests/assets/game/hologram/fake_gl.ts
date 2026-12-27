interface Uniform {
    name: string;
    type: string;
}
interface FakeProgram {
    sources: string[];
}
type Call = [name: string, ...values: unknown[]];

// The uniforms a program declares, as a driver would list them.
const uniformsIn = ({ sources }: FakeProgram): Uniform[] => {
    const found = new Map<string, Uniform>();
    for (const [, type = '', names = ''] of sources
        .join('\n')
        .matchAll(/uniform (\w+) ([^;]+);/g)) {
        for (const name of names.split(',')) {
            const clean = name.trim().replace(/\[\w+\]/, '[0]');
            found.set(clean, { name: clean, type });
        }
    }
    return [...found.values()];
};

// A graphics context that draws nothing and writes down what it is asked. Its constants are their
// own names, but for the bits,, and its programs have the uniforms of the real shaders.
export class FakeGl {
    readonly calls: Call[] = [];
    readonly canvas: { width: number; height: number };
    // What the driver refuses: a word of the source, or the link.
    refuses: string | undefined;
    lost = false;
    readonly context: WebGL2RenderingContext;

    constructor(canvas = { width: 200, height: 100 }) {
        this.canvas = canvas;
        const own: Record<string, (...values: never[]) => unknown> = {
            createShader: () => (this.lost ? null : { source: '' }),
            shaderSource: (shader: { source: string }, source: string) => {
                shader.source = source;
            },
            attachShader: (
                { sources }: FakeProgram,
                { source }: { source: string },
            ) => sources.push(source),
            createProgram: () => ({ sources: [] }),
            getShaderParameter: ({ source }: { source: string }) =>
                this.refuses === undefined || !source.includes(this.refuses),
            getShaderInfoLog: () => 'line 1: no',
            getProgramInfoLog: () => 'no link',
            getProgramParameter: (program: FakeProgram, what: string) =>
                what === 'LINK_STATUS'
                    ? this.refuses !== 'link'
                    : uniformsIn(program).length,
            getActiveUniform: (program: FakeProgram, i: number) =>
                uniformsIn(program)[i],
            getUniformLocation: (program: FakeProgram, name: string) =>
                uniformsIn(program).find((uniform) => uniform.name === name),
            createVertexArray: () => this.#thing('array'),
            createBuffer: () => this.#thing('buffer'),
        };
        this.context = new Proxy(
            {},
            {
                get: (_, name: string): unknown => {
                    if (name === 'canvas') {
                        return this.canvas;
                    }
                    if (name.endsWith('_BUFFER_BIT')) {
                        return name.startsWith('COLOR') ? 1 : 2;
                    }
                    if (/^[A-Z\d_]+$/.test(name)) {
                        return name;
                    }
                    return (...values: never[]): unknown => {
                        this.calls.push([name, ...values]);
                        return own[name]?.(...values);
                    };
                },
            },
        ) as WebGL2RenderingContext;
    }

    #things = 0;
    #thing(kind: string): string {
        this.#things += 1;
        return `${kind} ${String(this.#things)}`;
    }

    // Forgets what was asked so far, and returns it.
    take(): Call[] {
        return this.calls.splice(0);
    }

    named(name: string): unknown[][] {
        return this.calls
            .filter(([called]) => called === name)
            .map(([, ...values]) => values);
    }

    // The last value of each uniform, and the size that its declaration asks for.
    uniforms(): Record<string, { value: number[]; size: number }> {
        const sizes: Record<string, number> = {
            float: 1,
            vec2: 2,
            vec3: 3,
            vec4: 4,
        };
        return Object.fromEntries(
            this.calls
                .filter(([name]) => name.startsWith('uniform'))
                .map(([, at, value]) => {
                    const { name, type } = at as Uniform;
                    return [
                        name,
                        { value: value as number[], size: sizes[type] ?? 0 },
                    ];
                }),
        );
    }
}
