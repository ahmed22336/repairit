/** Scene pass with depth-based ambient occlusion: darkens corners, gaps and contact points. */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const AO = `precision highp float;varying vec2 vUv;uniform sampler2D tD;uniform mat4 pi;uniform mat4 p;uniform vec2 px;uniform float rad;
vec3 P(vec2 u){float d=texture2D(tD,u).x;vec4 v=pi*vec4(u*2.-1.,d*2.-1.,1.);return v.xyz/v.w;}
void main(){float d=texture2D(tD,vUv).x;if(d>=.99999){gl_FragColor=vec4(1.);return;}vec3 c=P(vUv);
vec3 l=P(vUv-vec2(px.x,0.)),r=P(vUv+vec2(px.x,0.)),b=P(vUv-vec2(0.,px.y)),t=P(vUv+vec2(0.,px.y));
vec3 dx=abs(l.z-c.z)<abs(r.z-c.z)?c-l:r-c,dy=abs(b.z-c.z)<abs(t.z-c.z)?c-b:t-c;vec3 n=normalize(cross(dx,dy));
float R=min(rad*p[1][1]/-c.z*.5,.16),a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.283,o=0.;
for(int i=0;i<N;i++){float f=(float(i)+.5)/float(N),q=a+f*24.;vec2 u=vUv+vec2(cos(q)*px.x/px.y,sin(q))*R*f;vec3 v=P(u)-c;float L=length(v);o+=max(0.,dot(v/max(L,1e-4),n)-.09)*smoothstep(1.,0.,L/(rad*1.6));}
gl_FragColor=vec4(vec3(clamp(1.-o*2.1/float(N),0.,1.)),1.);}`;
const MIX = `precision highp float;varying vec2 vUv;uniform sampler2D tC;uniform sampler2D tA;uniform sampler2D tD;uniform vec2 px;uniform mat4 pi;
float Z(vec2 u){float d=texture2D(tD,u).x;vec4 v=pi*vec4(0.,0.,d*2.-1.,1.);return v.z/v.w;}
void main(){float z=Z(vUv),s=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 u=vUv+vec2(float(x),float(y))*px;float k=1./(1.+abs(Z(u)-z)/max(.01,-z*.012));s+=texture2D(tA,u).x*k;w+=k;}
vec4 c=texture2D(tC,vUv);float a=s/w;float lum=dot(c.rgb,vec3(.3,.6,.1));gl_FragColor=vec4(c.rgb*mix(mix(vec3(a),vec3(1.),.12),vec3(1.),smoothstep(.9,1.6,lum)),c.a);}`;
export class AOPass extends Pass {
  radius = 0.22; private rt: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private q1: FullScreenQuad; private q2: FullScreenQuad; private m1: THREE.ShaderMaterial; private m2: THREE.ShaderMaterial;
  constructor(public scene: THREE.Scene, public camera: THREE.PerspectiveCamera, private half: boolean, samples: number, msaa: number) {
    super(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.m1 = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: AO.replace(/N;/g, `${samples};`).replace(/\(N\)/g, `(${samples})`), uniforms: { tD: { value: this.rt.depthTexture }, pi: { value: new THREE.Matrix4() }, p: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, rad: { value: 0.2 } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.m2 = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: MIX, uniforms: { tC: { value: this.rt.texture }, tA: { value: this.ao.texture }, tD: { value: this.rt.depthTexture }, px: { value: new THREE.Vector2() }, pi: { value: new THREE.Matrix4() } }, depthTest: false, depthWrite: false, toneMapped: false }); this.q1 = new FullScreenQuad(this.m1); this.q2 = new FullScreenQuad(this.m2);
  }
  setSize(w: number, h: number) { this.rt.setSize(w, h); const k = this.half ? 0.5 : 1; this.ao.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); this.m1.uniforms.px.value.set(1 / w, 1 / h); this.m2.uniforms.px.value.set(1 / (w * k), 1 / (h * k)); }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) { const c = this.camera; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); this.m1.uniforms.pi.value.copy(c.projectionMatrixInverse); this.m1.uniforms.p.value.copy(c.projectionMatrix); this.m1.uniforms.rad.value = this.radius; this.m2.uniforms.pi.value.copy(c.projectionMatrixInverse); r.setRenderTarget(this.ao); this.q1.render(r); r.setRenderTarget(this.renderToScreen ? null : write); this.q2.render(r); }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.ao.dispose(); this.m1.dispose(); this.m2.dispose(); this.q1.dispose(); this.q2.dispose(); }
}
