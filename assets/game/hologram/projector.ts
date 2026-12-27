import {
    beamOf,
    COLOR,
    settledOf,
    WALLS,
    type Look,
} from '../projection/looks';
import { LAYOUT, type Picture } from '../projection/pen';
import type { Camera } from '../projection/scene';
import type { View } from '../projection/view';
import { Program, type Uniforms } from './program';
import beamFragment from './shaders/beam.frag.glsl?raw';
import beamVertex from './shaders/beam.vert.glsl?raw';
import dotsFragment from './shaders/dots.frag.glsl?raw';
import dotsVertex from './shaders/dots.vert.glsl?raw';
import hullFragment from './shaders/hull.frag.glsl?raw';
import hullVertex from './shaders/hull.vert.glsl?raw';
import light from './shaders/light.glsl?raw';
import linesFragment from './shaders/lines.frag.glsl?raw';
import linesVertex from './shaders/lines.vert.glsl?raw';
import place from './shaders/place.glsl?raw';

// Everything that changes from one frame to the next.
export interface Shot {
    view: View;
    camera: Camera;
    look: Look;
    // Where the text is (page_text.ts).
    quiet: readonly number[];
    // From 0, no picture, to 1.
    reveal: number;
    // The picture fades in instead of flying from the lens.
    calm: boolean;
    // Device pixels in a CSS pixel.
    pixels: number;
    // How much of the picture is torn, from 0 to 1, and which way (disturbance.ts).
    tear: readonly [much: number, way: number];
}

// How far a torn band and a color out of register slip at most, in CSS pixels on a desktop.
const TEAR = 190;
const SLIP = 4.5;

type Channels = [red: boolean, green: boolean, blue: boolean, cover: boolean];
const ALL: Channels = [true, true, true, true];
// Red, green and blue beside each other. Only one covers, or the page behind would darken.
const APART: readonly (readonly [aside: number, channels: Channels])[] = [
    [-1, [true, false, false, false]],
    [0, [false, true, false, true]],
    [1, [false, false, true, false]],
];

interface Layer {
    array: WebGLVertexArrayObject;
    count: number;
}
type Layers = Record<keyof Picture, Layer>;

const uniformsOf = ({
    view,
    camera: { eye, yaw, focus },
    look,
    quiet,
    reveal,
    calm,
    pixels,
    tear: [much, way],
}: Shot): Uniforms => ({
    uPage: [view.width, view.height],
    uCamera: [view.center, view.horizon, view.focal, focus],
    uEye: eye,
    uYaw: [Math.cos(yaw), Math.sin(yaw)],
    uLens: view.lens,
    uReveal: [reveal],
    uBase: [view.base],
    uCalm: [Number(calm)],
    uGround: [view.ground],
    uSpread: [view.spread],
    uGrain: [view.grain],
    uQuiet: quiet,
    uQuietTo: [view.quiet],
    uPx: [pixels],
    uNight: [look.night],
    uPower: [look.power],
    uVeil: look.veil,
    uOver: [look.over],
    uDense: [look.dense],
    uColor: [COLOR],
    uWalls: [WALLS],
    uBeam: [beamOf(reveal, look.power)],
    uShade: [reveal],
    uSettled: [settledOf(reveal)],
    uTear: [much * TEAR * view.grain, way],
    uSlip: [0],
});

// Draws a picture with WebGL2. Everything that moves is a uniform, so a frame is a few draw calls.
// It knows no scene: it is loaded with what `project` made of one.
export class Projector {
    readonly #gl: WebGL2RenderingContext;
    readonly #beam: Program;
    readonly #hull: Program;
    readonly #lines: Program;
    readonly #dots: Program;
    #layers: Layers | undefined;
    #free: (() => void)[] = [];

    constructor(gl: WebGL2RenderingContext) {
        const placed = place + light;
        this.#gl = gl;
        this.#beam = new Program(gl, beamVertex, light + beamFragment);
        this.#hull = new Program(gl, placed + hullVertex, light + hullFragment);
        this.#lines = new Program(
            gl,
            placed + linesVertex,
            light + linesFragment,
        );
        this.#dots = new Program(gl, placed + dotsVertex, light + dotsFragment);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    load({ dots, lines, hull }: Picture): void {
        for (const free of this.#free) {
            free();
        }
        this.#free = [];
        this.#layers = {
            dots: this.#layer(dots, LAYOUT.dots, 0),
            // One quad for each line.
            lines: this.#layer(lines, LAYOUT.lines, 1),
            hull: this.#layer(hull, LAYOUT.hull, 0),
        };
    }

    draw(shot: Shot): void {
        const gl = this.#gl;
        const { width, height } = gl.canvas;
        const uniforms = uniformsOf(shot);
        gl.viewport(0, 0, width, height);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        this.#beam.use(uniforms);
        gl.bindVertexArray(null);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (this.#layers) {
            // The road is real: nothing projected runs over it.
            const { height: page, ground } = shot.view;
            const road = Math.round((page - ground) * shot.pixels);
            gl.enable(gl.DEPTH_TEST);
            gl.enable(gl.SCISSOR_TEST);
            gl.scissor(0, road, width, height - road);
            const settled = settledOf(shot.reveal);
            const [much] = shot.tear;
            if (much > 0) {
                const slip = much * SLIP * shot.view.grain;
                for (const [aside, channels] of APART) {
                    const slipped = { ...uniforms, uSlip: [aside * slip] };
                    gl.depthMask(true);
                    gl.clear(gl.DEPTH_BUFFER_BIT);
                    this.#scene(this.#layers, slipped, settled, channels);
                }
                gl.colorMask(...ALL);
            } else {
                this.#scene(this.#layers, uniforms, settled, ALL);
            }
            gl.disable(gl.SCISSOR_TEST);
        }
    }

    #scene(
        layers: Layers,
        uniforms: Uniforms,
        settled: number,
        channels: Channels,
    ): void {
        const gl = this.#gl;
        gl.depthFunc(gl.LEQUAL);
        gl.colorMask(...channels);
        if (settled > 0) {
            this.#hull.use(uniforms);
            gl.bindVertexArray(layers.hull.array);
            // Their depth first, so that only the nearest one glows.
            gl.colorMask(false, false, false, false);
            gl.drawArrays(gl.TRIANGLES, 0, layers.hull.count);
            gl.colorMask(...channels);
            gl.depthMask(false);
            gl.drawArrays(gl.TRIANGLES, 0, layers.hull.count);
        }
        gl.depthMask(false);
        this.#strokes(layers, { ...uniforms, uGhost: [1] });
        if (settled < 1) {
            // What is hidden shows through until the picture has settled.
            gl.depthFunc(gl.GREATER);
            this.#strokes(layers, { ...uniforms, uGhost: [1 - settled] });
        }
    }

    #strokes({ lines, dots }: Layers, uniforms: Uniforms): void {
        const gl = this.#gl;
        this.#lines.use(uniforms);
        gl.bindVertexArray(lines.array);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, lines.count);
        this.#dots.use(uniforms);
        gl.bindVertexArray(dots.array);
        gl.drawArrays(gl.POINTS, 0, dots.count);
    }

    #layer(
        data: Float32Array,
        layout: readonly number[],
        divisor: number,
    ): Layer {
        const gl = this.#gl;
        const array = gl.createVertexArray();
        const buffer = gl.createBuffer();
        const size = layout.reduce((sum, part) => sum + part, 0);
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        let offset = 0;
        layout.forEach((part, i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, part, gl.FLOAT, false, size * 4, offset);
            gl.vertexAttribDivisor(i, divisor);
            offset += part * 4;
        });
        this.#free.push(() => {
            gl.deleteVertexArray(array);
            gl.deleteBuffer(buffer);
        });
        return { array, count: data.length / size };
    }
}
