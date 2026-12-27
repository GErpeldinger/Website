// The color and the strength of the light. An "ink" is a packed color, below 0 for a plant, and its
// strength: 0 for a wall that stays blue, below 0 for the hint of its color.
#define QUIET 5
// Where the text is: x, y, width and height.
uniform vec4 uQuiet[QUIET];
// Px: device pixels in a CSS pixel.
uniform float uQuietTo, uNight, uPower, uColor, uWalls, uOver, uDense, uPx;

float quietAt(vec2 at) {
    float near = 0.0;
    for (int i = 0; i < QUIET; i++) {
        vec4 box = uQuiet[i];
        if (box.z <= 0.0) continue;
        vec2 away = max(max(box.xy - at, at - box.xy - box.zw), 0.0);
        near = max(near, 1.0 - smoothstep(0.0, 46.0, length(away)));
    }
    return mix(1.0, uQuietTo, near);
}

// Behind the text the colors pale too.
float pale(float quiet) {
    return 1.0 - 0.55 * (1.0 - quiet) / (1.0 - uQuietTo);
}

// One line of light in two is dimmer, 3 px apart, as on an old screen.
float scanline(float y) {
    return 0.84 + 0.16 * step(0.5, fract(y / (3.0 * uPx)));
}

// Light added to a bright sky vanishes: a stroke then also covers what is behind it (uOver), densely
// (uDense). matte: a plant by day, in its own darker color.
vec4 emit(vec3 light, float cover, float matte) {
    float most = max(light.r, max(light.g, light.b));
    vec4 added = vec4(light, most * cover);
    if (uOver <= 0.0) return added;
    vec3 hue = light / max(most, 0.0001);
    float vivid = 1.0 - min(hue.r, min(hue.g, hue.b));
    vec3 leaf = pow(hue, vec3(mix(0.8, 1.6, smoothstep(0.25, 0.6, vivid)))) * 0.64;
    float opaque = min(1.0, most * uDense * max(1.0, cover));
    opaque = min(1.0, opaque * (1.0 + 0.5 * matte));
    return mix(added, vec4(mix(hue, leaf, matte) * opaque, opaque), max(uOver, matte));
}

// From deep blue to white.
vec3 ramp(float heat) {
    const vec3 low = vec3(0.03, 0.27, 0.62), cyan = vec3(0.12, 0.76, 1.0), high = vec3(0.93, 0.99, 1.0);
    return heat < 0.5 ? mix(low, cyan, heat * 2.0) : mix(cyan, high, heat * 2.0 - 1.0);
}

// The same in another color. Its shadows keep some cyan.
vec3 tint(float heat, vec3 color) {
    vec3 low = color * 0.42 + vec3(0.0, 0.09, 0.2), high = mix(color, vec3(1.0), 0.5);
    return heat < 0.5 ? mix(low, color, heat * 2.0) : mix(color, high, heat * 2.0 - 1.0);
}

vec3 unpack(float ink) {
    float n = abs(ink);
    return vec3(floor(n / 65536.0), mod(floor(n / 256.0), 256.0), mod(n, 256.0)) / 255.0;
}

const vec3 WARM = vec3(1.0, 0.68, 0.3);

vec3 dye(float ink, float warm) {
    return mix(unpack(ink), WARM, warm * min(1.0, uNight * 1.4));
}

// How much of its color shows: always a strength of 1, never one of 0, and what is lit is warm.
float share(float strength, float warm) {
    float own = strength <= 0.0 ? -strength : pow(strength, (1.0 - uColor) / uColor);
    return max(own, warm * uNight);
}

float matteOf(vec2 ink) {
    if (ink.x >= 0.0 || uOver <= 0.0) return 0.0;
    return (1.0 - uNight) * smoothstep(0.0, 0.5, share(ink.y, 0.0));
}

// The further away, the more cyan.
vec2 fade(vec2 ink, float z) {
    return vec2(ink.x, ink.y > 0.99 ? 1.0 : ink.y * mix(1.0, 0.7, smoothstep(20.0, 55.0, z)));
}

// Heat above 2 is brighter at night, and above 4 in warm light (pen.ts). flash: still on its way,
// so white hot. keep: how much of its color it keeps.
vec3 lit(float bright, float heat, float flash, vec2 ink, float keep) {
    float glows = step(1.5, heat), warm = step(3.5, heat);
    heat = clamp(heat - 2.0 * (glows + warm) + 0.3 * glows * uNight, 0.0, 1.0);
    bright *= 1.0 + 1.6 * glows * uNight;
    float matte = matteOf(ink);
    float own = mix(share(ink.y, warm) * keep, 1.0, matte) * (1.0 - flash);
    vec3 color = tint(mix(heat, 0.5, matte), dye(ink.x, warm)) * (1.15 + 0.05 * uColor * (1.0 - uNight));
    return mix(ramp(mix(heat, 1.0, flash * 0.7)), color, own) * bright * (1.0 + flash) * uPower;
}
