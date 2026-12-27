uniform float uGhost, uGrain;
flat in vec2 vInk;
in vec3 vLight;
in vec2 vAt;
in float vAside;
out vec4 color;

void main() {
    float away = abs(vAside), width = max(uGrain * 0.62, 0.5 / uPx), bright = vLight.x;
    float core = 1.0 - smoothstep(width - 0.45 / uPx, width + 0.65 / uPx, away);
    float glow = bright > 1.2
        ? 0.55 * exp(-away / 2.6) * max(0.0, 1.0 - away / (width + 6.5))
        : 0.16 * exp(-away / 1.3);
    float quiet = quietAt(vAt);
    vec3 light = lit(bright, vLight.y, vLight.z, vInk, pale(quiet)) * (core + glow);
    color = emit(light * (bright > 1.1 ? 1.0 : scanline(gl_FragCoord.y)) * uGhost * quiet, 1.0, matteOf(vInk));
}
