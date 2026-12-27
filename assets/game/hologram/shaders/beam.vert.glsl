// One triangle over the whole page.
uniform vec2 uPage;
out vec2 vAt;

void main() {
    vec2 at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    vAt = vec2(at.x + 1.0, 1.0 - at.y) * 0.5 * uPage;
    gl_Position = vec4(at, 0.0, 1.0);
}
