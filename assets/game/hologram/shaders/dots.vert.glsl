uniform float uGhost, uGrain;
layout(location = 0) in vec3 aAt;
// Size, brightness, heat and a roll.
layout(location = 1) in vec4 aLight;
layout(location = 2) in vec2 aInk;
out vec4 vLight;

void main() {
    vec3 v = view(aAt);
    float flash;
    vec3 at = arrive(v, aLight.w, flash);
    float size = aLight.x * uGrain * clamp(pow(uCamera.w / v.z, 0.45), 0.75, 1.7) * uPx;
    // A dot thinner than a pixel is a dimmer one.
    float thin = min(1.0, size);
    float quiet = quietAt(at.xy), bright = aLight.y;
    vec2 ink = fade(aInk, v.z);
    // Half sand, half cyan is a greenish white: the hint grows by brightness, and the hue turns early.
    if (ink.y < 0.0) {
        bright *= 0.8 * uWalls;
        ink.y = -1.0;
    } else if (ink.y == 0.0) {
        ink.y = -smoothstep(0.0, 0.3, uWalls);
    }
    vec3 light = lit(bright, aLight.z, flash, ink, pale(quiet)) * at.z * uGhost * quiet * thin * thin;
    vLight = vec4(light, matteOf(ink));
    gl_PointSize = max(size, 1.0) + 0.6;
    gl_Position = dot(light, vec3(1.0)) < 0.004 ? NOWHERE : clip(at.xy, depthOf(v.z * 0.985));
}
