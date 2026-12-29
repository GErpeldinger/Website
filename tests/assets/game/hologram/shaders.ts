// A shader without its layout: a whole statement is then found as it is written, and any other one is not.
export const written = (glsl: string): string =>
    glsl.replace(/\s+/gu, ' ').trim();
