in vec4 vLight;
out vec4 color;

void main() {
    float away = length(gl_PointCoord - 0.5) * 2.0;
    color = emit(vLight.rgb * (1.0 - smoothstep(0.55, 1.0, away)) * scanline(gl_FragCoord.y), 1.0, vLight.a);
}
