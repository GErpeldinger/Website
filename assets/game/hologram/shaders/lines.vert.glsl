// A line is a quad, wide enough for its glow.
uniform float uGrain;
layout(location = 0) in vec3 aFrom;
layout(location = 1) in vec3 aTo;
// Width, brightness, heat and a roll.
layout(location = 2) in vec4 aLight;
layout(location = 3) in vec2 aInk;
flat out vec2 vInk;
// Brightness, heat and flash.
out vec3 vLight;
out vec2 vAt;
out float vAside;

void main() {
    float flashFrom, flashTo;
    vec3 v = view(aFrom), w = view(aTo);
    vec3 from = arrive(v, aLight.w, flashFrom), to = arrive(w, aLight.w, flashTo);
    int i = gl_VertexID;
    float t = i == 1 || i == 2 || i == 4 ? 1.0 : 0.0, side = i == 2 || i == 4 || i == 5 ? 1.0 : -1.0;
    vec2 along = to.xy - from.xy;
    float size = length(along);
    along = size > 0.001 ? along / size : vec2(1.0, 0.0);
    vAside = side * (aLight.x * uGrain * 0.5 + (aLight.y > 1.2 ? 7.0 : 3.0));
    vAt = mix(from.xy, to.xy, t) + along * (t * 2.0 - 1.0) * 0.4 + vec2(-along.y, along.x) * vAside;
    vInk = fade(aInk, v.z);
    vLight = vec3(aLight.y * mix(from.z, to.z, t), aLight.z, mix(flashFrom, flashTo, t));
    gl_Position = max(from.z, to.z) < 0.004 ? NOWHERE : clip(vAt, depthOf(mix(v.z, w.z, t) * 0.985));
}
