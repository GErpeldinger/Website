// The cone of light from the drone, the dust in it, and the haze behind the picture.
in vec2 vAt;
out vec4 color;
uniform vec2 uPage, uLens;
uniform vec4 uVeil;
// uBeam: the light in the cone. uShade: how much of the haze is there.
uniform float uGround, uSpread, uBeam, uShade;

float hash(float n) {
    return fract(sin(n * 91.7) * 4375.85);
}

float noise(float x) {
    float t = fract(x);
    return mix(hash(floor(x)), hash(floor(x) + 1.0), t * t * (3.0 - 2.0 * t));
}

// One speck in a few cells of 19 px.
float speck(vec2 at) {
    vec2 cell = floor(at / 19.0);
    vec2 place = vec2(hash(cell.x * 7.1 + cell.y * 131.7), hash(cell.x * 57.3 + cell.y * 17.9));
    float there = step(0.72, hash(cell.x * 3.3 + cell.y * 71.1));
    return there * smoothstep(1.5, 0.5, length(at - (cell + 0.2 + place * 0.6) * 19.0));
}

void main() {
    vec2 from = vAt - uLens;
    float away = length(from) + 0.001, angle = atan(from.x, from.y), reach = uPage.y;
    float quiet = quietAt(vAt), above = smoothstep(uGround + 70.0, uGround - 30.0, vAt.y);
    float cone = smoothstep(uSpread, uSpread * 0.72, abs(angle)) * above;
    float rays = 0.55 + 0.3 * noise(angle * 46.0 + 7.0) + 0.35 * noise(angle * 17.0 + 31.0);
    float light = cone * rays * 0.62 * (0.07 + 0.5 * exp(-away / (reach * 0.16)) + 0.2 * exp(-away / (reach * 0.62)));
    // What spills on the ground.
    vec2 pool = (vAt - vec2(uLens.x * 0.3 + 0.35 * uPage.x, uGround + 14.0)) / vec2(reach * 0.9, 74.0);
    light += 0.1 * exp(-dot(pool, pool) * 1.6);
    light += 0.34 * quiet * cone * speck(from) * smoothstep(40.0, 130.0, away) * exp(-away / (reach * 0.5));
    light += 0.9 * exp(-away / 15.0);
    light *= uBeam * mix(1.0, quiet, 0.6);
    // A slow gradient shows its bands: a grain under one step of color hides them.
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    light = max(0.0, light + grain / 255.0 * step(0.001, light));
    color = emit(mix(vec3(0.05, 0.42, 0.72), vec3(0.55, 0.93, 1.0), min(1.0, light * 1.6)) * light, 0.9, 0.0);
    float haze = uVeil.a * uShade
        * smoothstep(uSpread * 1.15, uSpread * 0.62, abs(angle))
        * smoothstep(40.0, reach * 0.42, from.y)
        * smoothstep(uGround + 2.0, uGround - 6.0, vAt.y);
    // By day it takes a grass tone on the ground, so that the lawn reads as lit.
    float lawn = 0.75 * uOver * (1.0 - uNight)
        * smoothstep(uGround - 0.065 * uPage.x - 8.0, uGround - 0.03 * uPage.x, vAt.y);
    color += vec4(mix(uVeil.rgb, vec3(0.16, 0.42, 0.26), lawn) * haze, haze) * (1.0 - color.a);
}
