#version 300 es

precision highp float;

in vec2 vUv;

uniform sampler2D inputBuffer;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform float uAberration;

out vec4 outColor;

// TODO: Replace the simple fbm noise with scrolling normal maps and
// projected caustics once the art assets are hooked up.

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 fade = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, fade.x), mix(c, d, fade.x), fade.y);
}

float fbm(vec2 p) {
  float total = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    total += noise(p) * amplitude;
    p *= 2.0;
    amplitude *= 0.5;
  }
  return total;
}

void main() {
  vec2 uv = vUv;
  vec4 sceneColor = texture(inputBuffer, uv);

  float depthFade = smoothstep(0.0, 1.0, uv.y);
  float wave = fbm(uv * vec2(6.0, 4.0) + uTime * 0.12);
  float drift = fbm(vec2(uv.x * 4.0, uv.y * 2.0 + uTime * 0.18));

  float caustics = pow(max(0.0, sin((uv.x + uv.y + uTime * 0.4) * 12.0)), 2.0) * 0.35;
  float blend = clamp(depthFade + wave * 0.12 + caustics + drift * 0.08, 0.0, 1.0);

  vec3 tint = mix(uDeepColor, uShallowColor, blend);
  vec3 color = sceneColor.rgb * 0.88 + tint * 0.3;

  vec2 aberrationVec = vec2(uAberration, 0.0);
  float r = texture(inputBuffer, uv + aberrationVec).r;
  float g = texture(inputBuffer, uv).g;
  float b = texture(inputBuffer, uv - aberrationVec).b;

  vec3 finalColor = mix(vec3(r, g, b), color, 0.55);
  outColor = vec4(finalColor, 1.0);
}
