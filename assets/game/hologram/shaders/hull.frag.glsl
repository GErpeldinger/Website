uniform float uSettled;
flat in vec2 vInk;
flat in float vGlow;
in vec2 vAt;
out vec4 color;

// A slanted patch of sky across the panes, and a thinner one beside it.
float reflection() {
    float x = fract((vAt.x + vAt.y * 0.55) / 118.0);
    return smoothstep(0.1, 0.16, x) - smoothstep(0.4, 0.46, x)
        + 0.6 * (smoothstep(0.52, 0.55, x) - smoothstep(0.6, 0.63, x));
}

void main() {
    // Below 0, a window or a lamp.
    float warm = vGlow < 0.0 ? 1.0 : 0.0, glow = abs(vGlow) * (1.0 + 4.5 * warm * uNight);
    float quiet = quietAt(vAt), own = share(vInk.y, warm);
    // Half sand, half cyan would be grey: the fills stay bluer than the lines and dots on them.
    own *= mix(own, 1.0, warm);
    vec3 cyan = mix(vec3(0.02, 0.42, 0.75), vec3(0.3, 0.9, 1.0), min(1.0, glow * 4.0));
    vec3 dyed = dye(vInk.x, warm) * (1.3 + 0.6 * uColor) * (1.0 + 1.3 * warm * uNight * uColor);
    vec3 light = mix(cyan, dyed, own * pale(quiet)) * glow * uPower;
    // The hint warms the wall with light added on top: mixed in, it would turn the blue green.
    if (vInk.y == 0.0) light += vec3(0.22, 0.079, 0.066) * glow * uWalls;
    // By day the windows are off, and catch the sky instead.
    light += vec3(0.62, 0.86, 1.0) * 0.2 * warm * (1.0 - uNight) * reflection();
    color = emit(light * uSettled * quiet * scanline(gl_FragCoord.y), 1.8, 0.0);
    // At dusk a red sky shows through the walls: a deep blue under them keeps them blue.
    if (vInk.y <= 0.0 && glow > 0.0) {
        float under = 0.6 * uOver * uNight * uSettled;
        color += vec4(vec3(0.05, 0.14, 0.32) * under, under) * (1.0 - color.a);
    }
}
