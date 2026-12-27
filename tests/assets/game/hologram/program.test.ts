import { beforeEach, describe, expect, it } from 'vitest';
import { Program } from '../../../../assets/game/hologram/program';
import { FakeGl } from './fake_gl';

const VERTEX = 'uniform float uOne; uniform vec2 uTwo;';
const FRAGMENT = 'uniform vec3 uThree; uniform vec4 uFour, uMany[2];';
const values = {
    uOne: [1],
    uTwo: [1, 2],
    uThree: [1, 2, 3],
    uFour: [1, 2, 3, 4],
    uMany: [1, 2, 3, 4, 5, 6, 7, 8],
};

describe('Program', () => {
    let gl: FakeGl;
    beforeEach(() => {
        gl = new FakeGl();
    });

    it('compiles both shaders for WebGL2, and links them', () => {
        new Program(gl.context, VERTEX, FRAGMENT);
        const head = '#version 300 es\nprecision highp float;\n';
        expect(gl.named('createShader')).toEqual([
            ['VERTEX_SHADER'],
            ['FRAGMENT_SHADER'],
        ]);
        expect(gl.named('shaderSource').map(([, source]) => source)).toEqual([
            head + VERTEX,
            head + FRAGMENT,
        ]);
        expect(gl.named('compileShader')).toHaveLength(2);
        expect(gl.named('linkProgram')).toHaveLength(1);
    });

    it('gives each uniform its value, by its size', () => {
        const program = new Program(gl.context, VERTEX, FRAGMENT);
        gl.take();
        program.use(values);
        expect(gl.named('useProgram')).toHaveLength(1);
        const set = gl.calls
            .filter(([name]) => name.startsWith('uniform'))
            .map(([name, at, value]) => [
                name,
                (at as { name: string }).name,
                value,
            ]);
        expect(set).toEqual([
            ['uniform1fv', 'uOne', values.uOne],
            ['uniform2fv', 'uTwo', values.uTwo],
            ['uniform3fv', 'uThree', values.uThree],
            ['uniform4fv', 'uFour', values.uFour],
            ['uniform4fv', 'uMany[0]', values.uMany],
        ]);
    });

    it('refuses to draw with a uniform left out', () => {
        const program = new Program(gl.context, VERTEX, FRAGMENT);
        expect(() => {
            program.use({ ...values, uTwo: undefined as unknown as number[] });
        }).toThrow('No value for the uniform "uTwo".');
    });

    it('says why the driver refuses a shader or the program', () => {
        const build = (): Program => new Program(gl.context, VERTEX, FRAGMENT);
        gl.refuses = 'uThree';
        expect(build).toThrow('Shader: line 1: no');
        gl.refuses = 'link';
        expect(build).toThrow('Program: no link');
        gl.lost = true;
        expect(build).toThrow('The graphics context is gone.');
    });
});
