import { beforeEach, describe, expect, it } from 'vitest';
import {
    Projector,
    type Shot,
} from '../../../../assets/game/hologram/projector';
import { looks } from '../../../../assets/game/projection/looks';
import type { Picture } from '../../../../assets/game/projection/pen';
import { viewOf } from '../../../../assets/game/projection/view';
import { FakeGl } from './fake_gl';

const camera = { eye: [1, 2, 3], yaw: 0.5, focus: 18 } as const;
const view = viewOf(
    { width: 100, height: 50, ground: 40 },
    { camera: { ...camera, eye: [...camera.eye] }, floor: 0, road: 8 },
);
const picture: Picture = {
    dots: new Float32Array(9 * 5),
    lines: new Float32Array(12 * 3),
    hull: new Float32Array(6 * 6),
};
const shot = (more: Partial<Shot> = {}): Shot => ({
    view,
    camera,
    look: looks.dusk,
    quiet: Array<number>(20).fill(0),
    reveal: 1,
    calm: false,
    pixels: 2,
    tear: [0, 0],
    ...more,
});

describe('Projector', () => {
    let gl: FakeGl;
    let projector: Projector;
    beforeEach(() => {
        gl = new FakeGl();
        projector = new Projector(gl.context);
    });

    it('adds its light to what is behind the canvas', () => {
        expect(gl.named('enable')).toEqual([['BLEND']]);
        expect(gl.named('blendFunc')).toEqual([['ONE', 'ONE_MINUS_SRC_ALPHA']]);
    });

    it('hands the picture to the graphics card, laid out as the shaders read it', () => {
        gl.take();
        projector.load(picture);
        expect(gl.named('bindVertexArray').flat()).toEqual([
            'array 1',
            'array 3',
            'array 5',
        ]);
        expect(gl.named('bindBuffer')).toEqual([
            ['ARRAY_BUFFER', 'buffer 2'],
            ['ARRAY_BUFFER', 'buffer 4'],
            ['ARRAY_BUFFER', 'buffer 6'],
        ]);
        expect(gl.named('bufferData')).toEqual(
            [picture.dots, picture.lines, picture.hull].map((data) => [
                'ARRAY_BUFFER',
                data,
                'STATIC_DRAW',
            ]),
        );
        expect(gl.named('vertexAttribPointer')).toEqual([
            [0, 3, 'FLOAT', false, 36, 0],
            [1, 4, 'FLOAT', false, 36, 12],
            [2, 2, 'FLOAT', false, 36, 28],
            [0, 3, 'FLOAT', false, 48, 0],
            [1, 3, 'FLOAT', false, 48, 12],
            [2, 4, 'FLOAT', false, 48, 24],
            [3, 2, 'FLOAT', false, 48, 40],
            [0, 4, 'FLOAT', false, 24, 0],
            [1, 2, 'FLOAT', false, 24, 16],
        ]);
        expect(gl.named('enableVertexAttribArray').flat()).toEqual([
            0, 1, 2, 0, 1, 2, 3, 0, 1,
        ]);
        // One line is one instance: its quad reads the same numbers.
        expect(
            gl.named('vertexAttribDivisor').map(([, divisor]) => divisor),
        ).toEqual([0, 0, 0, 1, 1, 1, 1, 0, 0]);
    });

    it('gives the memory back when another picture comes', () => {
        projector.load(picture);
        expect(gl.named('deleteBuffer')).toEqual([]);
        gl.take();
        projector.load(picture);
        expect(gl.named('deleteVertexArray').flat()).toEqual([
            'array 1',
            'array 3',
            'array 5',
        ]);
        expect(gl.named('deleteBuffer').flat()).toEqual([
            'buffer 2',
            'buffer 4',
            'buffer 6',
        ]);
        gl.take();
        projector.load(picture);
        expect(gl.named('deleteBuffer').flat()).toEqual([
            'buffer 8',
            'buffer 10',
            'buffer 12',
        ]);
    });

    // The calls that draw or set the state, without the uniforms.
    const drawn = (more?: Partial<Shot>): string[] => {
        gl.take();
        projector.draw(shot(more));
        return gl
            .take()
            .filter(([name]) => !/^(uniform|use)/.test(name))
            .map((call) => call.join(' '));
    };

    it('draws the beam alone until it has a picture', () => {
        expect(drawn()).toEqual([
            'viewport 0 0 200 100',
            'depthMask true',
            'clear 3',
            'disable DEPTH_TEST',
            'bindVertexArray ',
            'drawArrays TRIANGLES 0 3',
        ]);
    });

    it('draws the surfaces, then the lines and the dots, and nothing on the road', () => {
        projector.load(picture);
        expect(drawn().slice(6)).toEqual([
            'enable DEPTH_TEST',
            'enable SCISSOR_TEST',
            'scissor 0 20 200 80',
            'depthFunc LEQUAL',
            'colorMask true true true true',
            'bindVertexArray array 5',
            'colorMask false false false false',
            'drawArrays TRIANGLES 0 6',
            'colorMask true true true true',
            'depthMask false',
            'drawArrays TRIANGLES 0 6',
            'depthMask false',
            'bindVertexArray array 3',
            'drawArraysInstanced TRIANGLES 0 6 3',
            'bindVertexArray array 1',
            'drawArrays POINTS 0 5',
            'disable SCISSOR_TEST',
        ]);
    });

    it('shows what is hidden until the picture settles', () => {
        projector.load(picture);
        const arriving = drawn({ reveal: 0.5 });
        expect(arriving).not.toContain('bindVertexArray array 5');
        expect(arriving.slice(9)).toEqual([
            'depthFunc LEQUAL',
            'colorMask true true true true',
            'depthMask false',
            'bindVertexArray array 3',
            'drawArraysInstanced TRIANGLES 0 6 3',
            'bindVertexArray array 1',
            'drawArrays POINTS 0 5',
            'depthFunc GREATER',
            'bindVertexArray array 3',
            'drawArraysInstanced TRIANGLES 0 6 3',
            'bindVertexArray array 1',
            'drawArrays POINTS 0 5',
            'disable SCISSOR_TEST',
        ]);
        gl.take();
        projector.draw(shot({ reveal: 0.875 }));
        const ghosts = gl.calls
            .filter(
                ([, at]) => (at as { name?: string } | null)?.name === 'uGhost',
            )
            .map(([, , value]) => value);
        expect(ghosts).toEqual([[1], [1], [0.5], [0.5]]);
    });

    it('draws a torn picture color by color, side by side, only one of them covering', () => {
        projector.load(picture);
        const torn = drawn({ tear: [0.5, 7] });
        const starts = torn.flatMap((call, i) =>
            call === 'depthFunc LEQUAL' ? [i] : [],
        );
        expect(starts).toHaveLength(3);
        expect(starts.map((i) => torn.slice(i - 2, i + 2).join(', '))).toEqual(
            [
                'true false false false',
                'false true false true',
                'false false true false',
            ].map(
                (channels) =>
                    `depthMask true, clear 2, depthFunc LEQUAL, colorMask ${channels}`,
            ),
        );
        expect(torn.slice(-2)).toEqual([
            'colorMask true true true true',
            'disable SCISSOR_TEST',
        ]);
        // The surfaces come back to the channels of their pass, not to all.
        expect(torn.filter((call) => call.endsWith('true true true'))).toEqual([
            'colorMask true true true true',
        ]);

        gl.take();
        projector.draw(shot({ tear: [0.5, 7] }));
        const given = (name: string): unknown[] =>
            gl.calls
                .filter(
                    ([, at]) => (at as { name?: string } | null)?.name === name,
                )
                .map(([, , value]) => value);
        const slip = 2.25 * view.grain;
        // The surfaces, the lines and the dots.
        expect(given('uSlip')).toEqual(
            [-slip, 0, slip].flatMap((at) => [[at], [at], [at]]),
        );
        expect(given('uTear')[0]).toEqual([95 * view.grain, 7]);
    });

    it('gives the shaders every value they declare, in their sizes', () => {
        projector.load(picture);
        gl.take();
        projector.draw(shot({ reveal: 0.9, calm: true }));
        const uniforms = gl.uniforms();
        for (const [name, { value, size }] of Object.entries(uniforms)) {
            // As many numbers as declared: one box, or the list of them.
            expect(value, name).toHaveLength(name === 'uQuiet[0]' ? 20 : size);
            expect(value.every(Number.isFinite), name).toBe(true);
        }
        const values = Object.fromEntries(
            Object.entries(uniforms).map(([name, { value }]) => [name, value]),
        );
        expect(values).toMatchObject({
            uPage: [100, 50],
            uCamera: [view.center, view.horizon, view.focal, 18],
            uEye: [1, 2, 3],
            uYaw: [Math.cos(0.5), Math.sin(0.5)],
            uReveal: [0.9],
            uLens: view.lens,
            uBase: [view.base],
            uGround: [view.ground],
            uSpread: [view.spread],
            uGrain: [view.grain],
            uQuietTo: [view.quiet],
            uPower: [looks.dusk.power],
            uOver: [looks.dusk.over],
            uDense: [looks.dusk.dense],
            uBeam: [looks.dusk.power],
            uCalm: [1],
            uPx: [2],
            uNight: [1],
            uColor: [0.75],
            uWalls: [0.2],
            uShade: [0.9],
            uTear: [0, 0],
            uSlip: [0],
            uVeil: looks.dusk.veil,
        });
        expect(values.uSettled?.[0]).toBeCloseTo(0.6);
    });
});
