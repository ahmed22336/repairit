/** Final look: gentle contrast, vignette, film grain and, at the bench, a soft blur away from the work. */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
export const gradePass = () => new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, focus: { value: 0 }, px: { value: new THREE.Vector2(1, 1) }, soft: { value: 1 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t, focus, soft; uniform vec2 px; varying vec2 u;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
void main(){
  vec2 q = u - 0.5; vec3 c = texture2D(tDiffuse, u).rgb;
  /* Only the far end of the bench goes soft; the work stays sharp to the edges. */ float b = focus * smoothstep(0.66, 1.0, u.y) * soft;
  if (b > 0.01) { vec3 s = c; float n = 1.0; for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) + 0.5) * 1.9 * b; vec3 k = texture2D(tDiffuse, u + vec2(cos(a), sin(a)) * r * px).rgb; float w = 1.0 + dot(k, vec3(0.4)); s += k * w; n += w; } c = s / n; }
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.09); c *= mix(vec3(0.985, 1.0, 1.02), vec3(1.015, 1.0, 0.98), smoothstep(0.1, 0.8, l));
  c *= 1.0 - dot(q, q) * 0.26 * soft; c += (h(u * 911.0) - 0.5) * 0.012; gl_FragColor = vec4(c, 1.0);
}` });
