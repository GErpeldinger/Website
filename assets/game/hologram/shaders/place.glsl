// Where a point of the scene lands, in CSS pixels from the top left of the page.
uniform vec2 uPage;
// Center x, horizon y, focal length in px, depth of the focus.
uniform vec4 uCamera;
uniform vec3 uEye;
// Cosine and sine.
uniform vec2 uYaw;
uniform vec2 uLens;
// uCalm: the picture fades in instead of flying from the lens.
uniform float uReveal, uBase, uCalm;
// After a blast. uTear: how far the torn bands slip at most, in px, and which way they are torn.
// uSlip: how far the color being drawn is from its place.
uniform vec2 uTear;
uniform float uSlip;

float hash(float n) {
    return fract(sin(n * 12.9898) * 43758.5453);
}

// The bands are 26 px high, and about one in three slips. The light only moves: none is lost.
float torn(float y) {
    float band = floor(y / 26.0) * 7.3 + uTear.y;
    return step(0.62, hash(band)) * (hash(band + 3.1) - 0.5) * uTear.x;
}

vec3 view(vec3 p) {
    vec3 d = p - uEye;
    return vec3(uYaw.x * d.x - uYaw.y * d.z, d.y, max(uYaw.y * d.x + uYaw.x * d.z, 0.4));
}

vec2 land(vec3 v) {
    return uCamera.xy + uCamera.z * vec2(v.x, -v.y) / v.z;
}

// The place on the page and the light that is left. From the ground up, each dot leaves the lens,
// lands and cools down.
vec3 arrive(vec3 v, float seed, out float flash) {
    vec2 at = land(v);
    at.x += torn(at.y);
    flash = 0.0;
    if (uReveal >= 1.0) return vec3(at, 1.0);
    if (uCalm > 0.5) return vec3(at, uReveal);
    float height = clamp((uBase + 90.0 - at.y) / 700.0, 0.0, 1.0);
    float t = clamp(uReveal * 1.9 - height * 0.6 - seed * 0.3, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - t, 3.0);
    flash = sin(t * 3.1416);
    return vec3(mix(uLens, at, eased), smoothstep(0.0, 0.25, t) * mix(0.35, 1.0, eased));
}

float depthOf(float z) {
    return 1.0 - 6.0 / z;
}

vec4 clip(vec2 at, float depth) {
    return vec4((at.x + uSlip) / uPage.x * 2.0 - 1.0, 1.0 - at.y / uPage.y * 2.0, depth, 1.0);
}

const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
