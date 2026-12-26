// Crisp detail for everything: bright bevels on box edges, panel grooves, a little surface grain, real sun shadows, and a
// final pass (High graphics) that draws soft shade into corners.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Everything lit is made of this: a soft, slightly shiny surface on computers, a cheaper one on phones.
export const FINE = !globalThis.matchMedia?.('(pointer: coarse)').matches;

export const Lit = FINE ? class extends THREE.MeshStandardMaterial { constructor(o = {}) { super({ roughness: 0.58, metalness: 0, ...o }); } } : THREE.MeshLambertMaterial;
export const isLit = (m) => m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial;
// Round things are really round: asking for a rough shape gives a smooth one, with fewer corners on phones. Pointed four-sided ones stay sharp.
const sides = (s) => (s < 5 ? s : Math.max(s, FINE ? 18 : 8));
export const cone = (r, h, s) => new THREE.ConeGeometry(r, h, sides(s)), cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, sides(s));
// A big ball asked for without a number of corners is a bush or the top of a tree, so it gets soft leafy lumps.
const leaves = new Map(), bump = (x, y, z) => Math.sin(x * 3.1 + Math.sin(y * 2.7) * 1.3) * Math.sin(y * 3.7 + Math.sin(z * 3.3) * 1.1) * Math.sin(z * 3.4 + Math.sin(x * 2.9) * 1.2);
function leafy() {
  if (!leaves.size) { const g = mergeVertices(new THREE.IcosahedronGeometry(1, FINE ? 6 : 2).deleteAttribute('normal').deleteAttribute('uv'), 1e-3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.13 * bump(x * 1.5, y * 1.5, z * 1.5) + 0.075 * bump(x * 3.1 + 2, y * 3.1, z * 3.1); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); leaves.set(0, g.toNonIndexed()); }
  return leaves.get(0).clone();
}
export const ball = (r, d) => { if (d === undefined && r >= 0.9) { const g = leafy().scale(r, r, r); g.type = 'Leafy'; return g; } d ??= 1; return new THREE.IcosahedronGeometry(r, Math.max(d, r < 0.12 ? (FINE ? 1 : 0) : r < 0.3 ? (FINE ? 2 : 0) : r < 0.9 ? (FINE ? 3 : 2) : FINE ? 4 : 2)); };
export const box = (a, b, c) => new THREE.BoxGeometry(a, b, c);

// Gives every corner of a box its place on the face, in metres, so a shader can find the edges. Other shapes get zeros.
export function edges(g) {
  const n = g.attributes.position.count, E = new Float32Array(n * 4), p = g.parameters, uv = g.attributes.uv;
  if (g.type === 'BoxGeometry' && uv && g.index) {
    const { width: w, height: h, depth: d, widthSegments: a, heightSegments: b, depthSegments: c } = p; let i = 0;
    for (const [W, H, m, k] of [[d, h, c, b], [d, h, c, b], [w, d, a, c], [w, d, a, c], [w, h, a, b], [w, h, a, b]]) for (let j = (m + 1) * (k + 1); j--; i++) E.set([uv.getX(i) * W, uv.getY(i) * H, W, H], i * 4);
  }
  g.setAttribute('e', new THREE.BufferAttribute(E, 4)); return g;
}
const ROUND = { CylinderGeometry: 7, ConeGeometry: 8, SphereGeometry: 0, TorusGeometry: 0, CapsuleGeometry: 0, LatheGeometry: 0, CircleGeometry: 0 };
export const isRound = (g) => g.type === 'Leafy' || (g.type === 'IcosahedronGeometry' && g.parameters.detail > 0) || g.type in ROUND && (g.parameters.radialSegments ?? 99) >= ROUND[g.type];

const HEAD = 'varying vec4 vE;varying vec3 vO;', NOISE = 'float dh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float dn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}\n';
// Adds the edge and grain shader to a material, after whatever it already does.
export function detail(m, { bevel = 0.022, groove = 0.012, grain = 0.12, size = 5, extra = '', uniforms = {}, head = '' } = {}) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() || '';
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = `attribute vec4 e;${HEAD}\n` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=e;vO=position;');
    s.fragmentShader = HEAD + NOISE + head + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 sz=abs(vE.zw),q=min(vE.xy,sz-vE.xy);float d=min(q.x,q.y),px=max(fwidth(d),1e-5),on=step(1e-4,sz.x)*step(1e-4,min(sz.x,sz.y));
        float b=clamp(min(sz.x,sz.y)*.16,.003,${bevel.toFixed(4)}),l=(1.-smoothstep(b-px*.5,b+px*.5,d))*min(1.,b/px*1.5)*on;
        float w=${groove.toFixed(4)},g=(1.-smoothstep(w-px*.5,w+px*.5,d))*min(1.,w/px*1.5)*on,g2=(1.-smoothstep(w*2.5-px*.5,w*2.5+px*.5,d))*min(1.,w/px*1.5)*on;
        if(vE.z>0.)diffuseColor.rgb=diffuseColor.rgb*(1.+.22*l);else diffuseColor.rgb*=(1.+.16*g2)*(1.-.52*g);
        float far=1.-smoothstep(${(size > 3 ? 14 : 60).toFixed(1)},${(size > 3 ? 45 : 200).toFixed(1)},1./gl_FragCoord.w);
        if(far>0.)diffuseColor.rgb*=1.+${grain.toFixed(3)}*far*((dn(vO*${size.toFixed(2)})-.5)${FINE ? `+.6*(dn(vO*${(size * 3.7).toFixed(2)})-.5)` : ''});
        ${extra} }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 sz=vE.zw;if(sz.x>1e-4&&sz.y>1e-4){vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);vec2 p=dFdx(vE.xy),q=dFdy(vE.xy);float k=p.x*q.y-p.y*q.x;if(abs(k)>1e-12){vec3 t=normalize((a*q.y-b*p.y)/k),u=normalize((b*p.x-a*q.x)/k);
          float r=clamp(min(sz.x,sz.y)*.22,.004,${(bevel * 2.4).toFixed(4)}),w=max(r,1.5*max(length(p),length(q)));vec2 e=smoothstep(vec2(w),vec2(0.),min(vE.xy,sz-vE.xy))*sign(vE.xy-sz*.5)*min(1.,r/w*1.3);normal=normalize(normal+.8*(t*e.x+u*e.y));}}
        #ifdef USE_INSTANCING
        else{float fd=exp(-length(vViewPosition)*.012);vec3 p=vO*2.2;vec3 g=vec3(dn(p),dn(p+17.),dn(p+31.))-.5;${FINE ? 'p=vO*7.;g+=.7*(vec3(dn(p),dn(p+17.),dn(p+31.))-.5);' : ''}normal=normalize(normal+(viewMatrix*vec4(g,0.)).xyz*1.35*fd);}
        #endif
      }`);
  };
  m.customProgramCacheKey = () => `${key}|detail${bevel}${groove}${grain}${size}${extra.length}`; return m;
}

// ---------- shadows from the sun, in a square that follows you
const F = new THREE.Vector3(); let tick = 0;
export function setupSun(renderer, sun, low) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; sun.castShadow = true; const c = sun.shadow.camera, r = low ? 30 : 46; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 260; c.updateProjectionMatrix(); sun.shadow.mapSize.setScalar(low ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = low ? 0.09 : 0.06; sun.shadow.radius = 2.5; sun.shadow.intensity = 0;
}
export function tickSun(renderer, sun, at, P, out, low) {
  const s = sun.shadow; if (!out) { s.intensity = 0; tick = 0; sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld(); return; } s.intensity = 1; if (tick++ % (low ? 4 : 2) && tick > 3) return;
  F.set(P.pos.x - Math.sin(P.yaw) * (low ? 12 : 20), P.pos.y, P.pos.z - Math.cos(P.yaw) * (low ? 12 : 20)); const q = s.camera.right / s.mapSize.x * 2; F.set(Math.round(F.x / q / 8) * q * 8, Math.round(F.y / 4) * 4, Math.round(F.z / q / 8) * q * 8);
  sun.target.position.copy(F); sun.position.set(...at).normalize().multiplyScalar(130).add(F); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
}
// Marks what throws and catches shadows. Only plain lit things do; glowing and see-through ones do not.
export function shade(root) { root.traverse((o) => { if (!o.isMesh || Array.isArray(o.material) || o.userData.shadeSet) return; const m = o.material; if (!isLit(m)) return; o.receiveShadow = true; o.castShadow = !m.transparent && !o.userData.soft; o.userData.shadeSet = 1; }); }

// ---------- the last pass: soft shade in corners
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', DEPTH = 'varying vec2 u;uniform sampler2D c,d,o;uniform vec2 px,nf;uniform float fy,plain;float R(vec2 q){return texture2D(d,q).r;}float Z(float r){return nf.x*nf.y/(nf.y-r*(nf.y-nf.x));}\n';
export class InkPass extends Pass {
  constructor(scene, cam, w, h, samples = 4) {
    super(); this.scene = scene; this.cam = cam; this.needsSwap = false; w = Math.floor(w); h = Math.floor(h);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.ao = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false });
    this.u = { c: { value: this.rt.texture }, d: { value: this.rt.depthTexture }, o: { value: this.ao.texture }, px: { value: new THREE.Vector2(1 / w, 1 / h) }, nf: { value: new THREE.Vector2(cam.near, cam.far) }, fy: { value: 1 }, plain: { value: 0 } }; const mk = (f) => new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: VS, fragmentShader: DEPTH + f }));
    // shade: compares pairs of points on opposite sides, so flat surfaces at any angle stay clean
    this.shadeOn = true; this.q1 = mk(`void main(){vec2 q=(floor(u/px)+.5)*px;float r=R(q);if(r>=.99999){gl_FragColor=vec4(1.);return;}float z=Z(r),k=z*z*(nf.y-nf.x)/(nf.x*nf.y),m=z*2.*px.y/fy,ao=0.;vec2 g=mod(floor(gl_FragCoord.xy),4.);float n=(g.x*4.+g.y+.5)/16.,n2=fract(n*7.3+g.x*.37);
      for(int i=0;i<8;i++){float f=(float(i)+n2)/8.,a=float(i)*2.4+n*6.283,w=mix(.05,.62,f*f);vec2 p=vec2(cos(a),sin(a))*min(w/m,90.);p=floor(p+.5)*px;float e1=(R(q+p)-r)*k,e2=(R(q-p)-r)*k;ao+=clamp((-(e1+e2)-k*4e-7)/w-.17,0.,1.)*smoothstep(1.6,.5,max(abs(e1),abs(e2))/(w+.25));}
      gl_FragColor=vec4(1.-clamp(ao/8.*1.9,0.,.7)*exp(-z*.016));}`);
    this.q2 = mk(`void main(){vec4 col=texture2D(c,u);float r=R(u);if(plain>.5||r>=.99999){gl_FragColor=col;return;}float z=Z(r),k=z*z*(nf.y-nf.x)/(nf.x*nf.y),m=z*2.*px.y/fy;
      float A=0.,W=1e-4;
      for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 q=u+(vec2(float(i),float(j))-1.5)*2.*px;float w=1./(.02+abs(Z(R(q))-z)/(.03*z+.02));A+=texture2D(o,q).r*w;W+=w;}
      col.rgb*=A/W;gl_FragColor=col;}`);
  }
  setSize(w, h) { w = Math.floor(w); h = Math.floor(h); this.rt.setSize(w, h); this.ao.setSize(w >> 1, h >> 1); this.u.px.value.set(1 / w, 1 / h); }
  render(r, write, read) { r.setRenderTarget(this.rt); r.render(this.scene, this.cam); this.u.fy.value = this.cam.projectionMatrix.elements[5]; this.u.plain.value = this.shadeOn ? 0 : 1; if (this.shadeOn) { r.setRenderTarget(this.ao); this.q1.render(r); } r.setRenderTarget(read); this.q2.render(r); }
  dispose() { this.rt.depthTexture.dispose(); this.rt.dispose(); this.ao.dispose(); for (const q of [this.q1, this.q2]) { q.material.dispose(); q.dispose(); } }
}
