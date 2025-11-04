#version 300 es

precision highp float;

in vec3 vWorldPosition;

uniform float uTime;
uniform sampler2D uCausticsTex;
uniform vec3 uColor;

out vec4 outColor;

// TODO: Replace placeholder caustics evaluation with projected texture atlas.

void main() {
  vec2 uv = vWorldPosition.xz * 0.12 + vec2(uTime * 0.08, uTime * -0.05);
  float intensity = texture(uCausticsTex, uv).r;
  vec3 color = uColor * intensity;
  outColor = vec4(color, intensity);
}
