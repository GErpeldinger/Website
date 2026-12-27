// The surfaces: they hide what is behind them, and glow a little.
layout(location = 0) in vec4 aAt;
layout(location = 1) in vec2 aInk;
flat out vec2 vInk;
flat out float vGlow;
out vec2 vAt;

void main() {
    vec3 v = view(aAt.xyz);
    vAt = land(v);
    vGlow = aAt.w;
    vInk = fade(aInk, v.z);
    gl_Position = clip(vAt, depthOf(v.z));
}
