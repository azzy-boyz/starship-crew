// How the ground looks close up: fine texture, soft shadows under trees and rocks, and grass that bends around you.
import * as THREE from 'three';
import { wind } from './fx.js';

// Shadows of everything that was planted, painted once into one picture that covers the whole world.
export function shadeMap(low, spots, x0, z0, w, d, lean = [0.5, 0.35]) {
  const S = low ? 1024 : 2048, c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = c.height = S; b.width = b.height = 64; const x = c.getContext('2d'), q = b.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#000'); g.addColorStop(0.5, '#0009'); g.addColorStop(1, '#0000'); q.fillStyle = g; q.fillRect(0, 0, 64, 64);
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); const kx = S / w, kz = S / d;
  for (const [px, pz, r, k = 0.6] of spots) { x.globalAlpha = k; const a = px + lean[0] * r * 0.6, e = pz + lean[1] * r * 0.6; x.drawImage(b, (a - r - x0) * kx, (e - r - z0) * kz, r * 2 * kx, r * 2 * kz); }
  x.globalAlpha = 0.5; x.filter = 'blur(6px)'; x.fillStyle = '#000'; x.fillRect((-11 - x0) * kx, (-40 - z0) * kz, 22 * kx, 71 * kz);      // our own ship
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return t;
}
// Blends the colours and slopes of the ground's triangles where they meet, so hills roll instead of showing corners.
export function softGround(g) {
  g.computeVertexNormals(); const P = g.attributes.position, sum = new Map(), key = (i) => P.getX(i) * 1e4 + P.getZ(i);
  const all = [g.attributes.color.array, g.attributes.normal.array]; for (let i = 0; i < P.count; i++) { const k = key(i); let s = sum.get(k); if (!s) sum.set(k, (s = [0, 0, 0, 0, 0, 0, 0])); for (let j = 0; j < 3; j++) { s[j] += all[0][i * 3 + j]; s[j + 3] += all[1][i * 3 + j]; } s[6]++; }
  for (let i = 0; i < P.count; i++) { const s = sum.get(key(i)), l = Math.hypot(s[3], s[4], s[5]) || 1; for (let j = 0; j < 3; j++) { all[0][i * 3 + j] = s[j] / s[6]; all[1][i * 3 + j] = s[j + 3] / l; } }
}
// A clear copy of the ground that only shows the sun's shadows.
export function catcher(geo) { const m = new THREE.Mesh(geo, new THREE.ShadowMaterial({ color: '#0b0a2c', opacity: 0.46, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.renderOrder = 0.5; m.userData.shadeSet = 1; m.userData.soft = true; return m; }
const LOOK = {
  grass: 'float g=n(p*vec2(9.,2.6))*.5+n(p*3.1)*.5;c*=.80+.42*g;c+=vec3(.0,.05,.03)*smoothstep(.72,.95,n(p*1.3));',
  meadow: 'float g=n(p*vec2(8.,2.4))*.5+n(p*2.7)*.5;c*=.86+.3*g;c+=vec3(.07,.07,.0)*smoothstep(.7,.95,n(p*.9));',
  ash: 'float g=n(p*2.6)*.6+n(p*9.)*.4;c*=.72+.5*g;float r=abs(n(p*.55+4.)-.5)*2.;c+=vec3(1.,.28,.06)*smoothstep(.022,.0,r)*smoothstep(.5,.75,n(p*.12))*smoothstep(.25,.6,n(p*.8))*(.5+.35*sin(t*1.4+p.x*.3));',
  snow: 'float g=n(p*.9)*.5+n(p*vec2(3.,8.))*.5;c*=mix(vec3(.72,.80,.98),vec3(1.04),smoothstep(.2,.8,g));vec2 s=floor(p*9.);float k=h(s);c+=step(.986,k)*pow(.5+.5*sin(t*1.8+k*900.+dot(e,vec3(40.))),6.)*vec3(.9,.95,1.)*.8*exp(-dist*.05);',
  star: 'vec2 q=abs(fract(p*.25)-.5);float l=smoothstep(.485,.5,max(q.x,q.y));float r=length(p-vec2(62.,0.));c+=l*vec3(.25,.18,.7)*(.3+.7*pow(.5+.5*sin(r*.18-t*1.2),8.));c*=.9+.2*n(p*2.);',
};
export function groundMaterial(style, map, x0, z0, w, d) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wind, shade: { value: map } }); s.vertexShader = 'varying vec3 gw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngw=position;');
    s.fragmentShader = `varying vec3 gw;uniform float wind;uniform sampler2D shade;float h(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*97.);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p=gw.xz;vec3 c=diffuseColor.rgb;float t=wind,dist=distance(gw,cameraPosition);vec3 e=normalize(gw-cameraPosition);vec3 c0=c;${LOOK[style]} c=mix(c,c0,smoothstep(40.,120.,dist));
      float sh=texture2D(shade,vec2((p.x-(${x0.toFixed(1)}))/${w.toFixed(1)},(p.y-(${z0.toFixed(1)}))/${d.toFixed(1)})).r;c*=mix(vec3(.52,.53,.66),vec3(1.),sh);diffuseColor.rgb=c; }`);
  };
  m.customProgramCacheKey = () => 'ground' + style; return m;
}
// up to four round places where no grass grows: x, z and how wide
export const cuts = { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -1)) };
const TUFT = { meadow: { n: 9000, h: 0.5, tip: '#c8f08a', glow: 0.22, wide: 0.05 }, grass: { n: 9000, h: 0.62, tip: '#8ff5c0', glow: 0.35, wide: 0.05 }, ash: { n: 3600, h: 0.5, tip: '#ff9a4a', glow: 0.5, wide: 0.035 }, snow: { n: 3400, h: 0.42, tip: '#7fc4ff', glow: 0.3, wide: 0.05 }, star: { n: 4200, h: 0.42, tip: '#b79aff', glow: 0.7, wide: 0.03 } };
// Tufts live in a square that follows the player. Heights and colours are read from two small pictures of the land.
export function makeGrass(style, low, H, colours, nx, nz, x0, z0, cell) {
  const o = TUFT[style], N = Math.round(o.n * (low ? 0.26 : 1)), span = low ? 44 : 64, V = [], K = [];
  for (let b = 0; b < 5; b++) { const a = b * 1.257 + 0.3, dx = Math.cos(a), dz = Math.sin(a), px = -dz * o.wide, pz = dx * o.wide, r = 0.07, l = 0.16 + (b % 3) * 0.05, k = 0.75 + (b % 2) * 0.35; for (const [f, s] of [[0, -1], [0, 1], [1, 0]]) { V.push(dx * (r + l * f) + px * s, f * o.h * k, dz * (r + l * f) + pz * s); K.push(f); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('f', new THREE.Float32BufferAttribute(K, 1)); const at = new Float32Array(N * 3); let s = 5; for (let i = 0; i < N * 3; i++) { s = (s * 16807) % 2147483647; at[i] = s / 2147483647; } g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3)); g.instanceCount = N;
  const ht = new THREE.DataTexture(H, nx, nz, THREE.RedFormat, THREE.FloatType), ct = new THREE.DataTexture(colours, nx, nz, THREE.RGBAFormat); ht.needsUpdate = ct.needsUpdate = true; const tip = new THREE.Color(o.tip);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, uniforms: { wind, cuts, ht: { value: ht }, ct: { value: ct }, me: { value: new THREE.Vector3() }, fogC: { value: new THREE.Color() }, fogD: { value: 0 }, tip: { value: tip } },
    vertexShader: `attribute vec3 at;attribute float f;uniform float wind,fogD;uniform vec3 me,tip,cuts[4];uniform sampler2D ht,ct;varying vec3 c;varying float fg;float H(ivec2 i){return texelFetch(ht,i,0).r;}
      void main(){vec2 w=at.xy*${span.toFixed(1)};w=mod(w-me.xz+${(span / 2).toFixed(1)},${span.toFixed(1)})-${(span / 2).toFixed(1)}+me.xz;vec2 u=clamp((w-vec2(${x0.toFixed(1)},${z0.toFixed(1)}))/${cell.toFixed(1)},vec2(0.),vec2(${(nx - 1.01).toFixed(2)},${(nz - 1.01).toFixed(2)}));ivec2 i=ivec2(floor(u));vec2 a=u-floor(u);
      float h0=H(i),h1=H(i+ivec2(1,0)),h2=H(i+ivec2(0,1)),h3=H(i+ivec2(1,1));float y=a.x+a.y<1.?h0+(h1-h0)*a.x+(h2-h0)*a.y:h3+(h2-h3)*(1.-a.x)+(h1-h3)*(1.-a.y);
      vec4 k=texelFetch(ct,i,0);float d=distance(w,me.xz),z=step(at.z,k.a)*smoothstep(${(span / 2).toFixed(1)},${(span / 2 - 9).toFixed(1)},d)*(.65+.8*fract(at.z*17.));for(int n=0;n<4;n++)z*=step(cuts[n].z,distance(w,cuts[n].xy));float r=at.x*70.,C=cos(r),S=sin(r);vec3 p=position*z;p.xz=mat2(C,S,-S,C)*p.xz;
      p.x+=f*(sin(wind*1.7+w.x*.35+w.y*.2)*.13+.05*sin(wind*4.+w.y*3.))*z;vec2 away=w-me.xz;float b=smoothstep(1.5,.2,d)*step(abs(me.y-y),1.6);p.xz+=f*normalize(away+.001)*b*.5;p.y*=1.-b*.6;
      vec3 g=k.rgb*k.rgb;c=mix(g*.85,g*1.3+tip*tip*${o.glow.toFixed(2)}*(.35+.65*fract(at.z*7.)),f);vec4 q=viewMatrix*vec4(w.x+p.x,y+p.y-.02,w.y+p.z,1.);fg=1.-exp(-fogD*fogD*q.z*q.z);gl_Position=projectionMatrix*q;}`,
    fragmentShader: 'varying vec3 c;varying float fg;uniform vec3 fogC;void main(){gl_FragColor=vec4(mix(c,fogC,fg),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.update = (P, fog) => { m.uniforms.me.value.copy(P.pos); m.uniforms.fogC.value.set(fog[0]); m.uniforms.fogD.value = fog[1]; }; return mesh;
}
