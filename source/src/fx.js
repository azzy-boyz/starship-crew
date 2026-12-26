// Small visual helpers shared by everything: sparks and dust, soft shadows under feet, rim light, and wind.
import * as THREE from 'three';

export const wind = { value: 0 };
// Adds a soft bright edge to a lit material, and lets planted things sway in the wind.
export function polish(m, { rim = '#bcd0ff', k = 0.4, sway = 0 } = {}) {
  const c = new THREE.Color(rim), v = `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    if (sway) s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec2 q=instanceMatrix[3].xz; float h=max(transformed.y-.6,0.); h=min(h*h,40.)*${sway.toFixed(4)}; transformed.x+=(sin(wind*1.1+q.x*.21+q.y*.13)+.4*sin(wind*2.7+q.y))*h; transformed.z+=cos(wind*.9+q.y*.19)*h*.7; }
      #endif`);
    if (m.isMeshLambertMaterial || m.isMeshStandardMaterial) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight+=${v}*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*${k.toFixed(2)}*(.35+diffuseColor.rgb);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `polish${rim}${k}${sway}`; return m;
}

const N = 420; let geo, mat, head = 0, pts; const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), full = new Float32Array(N), pull = new Float32Array(N), s0 = new Float32Array(N);
const MAXS = 64; let blobs, nBlob = 0; const D = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), tc = new THREE.Color();
export function setupFx(scene) {
  geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('tint', new THREE.BufferAttribute(col, 4)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  // tint.a below zero means "glowing": it adds light instead of covering what is behind it
  mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { k: { value: 600 } }, vertexShader: 'attribute vec4 tint;attribute float size;uniform float k;varying vec4 c;void main(){c=tint;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=size<=0.?0.:k*size/max(.4,-q.z);}',
    fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.,a=smoothstep(1.,c.a<0.?0.:.55,d)*abs(c.a);if(a<.01)discard;gl_FragColor=vec4(c.rgb*a,c.a<0.?0.:a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, '#000c'); g.addColorStop(0.55, '#0007'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), MAXS); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
}
// n bits fly out from a point. o: speed, up, g (gravity), t (seconds), size, glow, spread
export function burst(x, y, z, color, n = 10, o = {}) {
  tc.set(color); const { speed = 3, up: u = 2, g = 7, t = 0.7, size: s = 0.12, glow = true, spread = 0.2 } = o;
  for (let i = 0; i < n; i++) { const k = head = (head + 1) % N, a = Math.random() * 6.283, r = Math.random(); pos[k * 3] = x + (Math.random() - 0.5) * spread; pos[k * 3 + 1] = y + (Math.random() - 0.5) * spread; pos[k * 3 + 2] = z + (Math.random() - 0.5) * spread; vel[k * 3] = Math.cos(a) * speed * r; vel[k * 3 + 1] = u * (0.4 + Math.random()); vel[k * 3 + 2] = Math.sin(a) * speed * r; life[k] = full[k] = t * (0.6 + Math.random() * 0.6); pull[k] = g; s0[k] = s * (0.6 + Math.random() * 0.8); const b = glow ? 1.6 : 0.85 + Math.random() * 0.3; col[k * 4] = tc.r * b; col[k * 4 + 1] = tc.g * b; col[k * 4 + 2] = tc.b * b; col[k * 4 + 3] = glow ? -1 : 0.55; }
}
export const hearts = (x, y, z) => burst(x, y, z, '#ff7fb8', 9, { speed: 1, up: 1.6, g: -0.4, t: 1.2, size: 0.13, spread: 0.7 });
export const confetti = (x, y, z) => { for (const c of ['#ffd04a', '#ff6f52', '#5dffb0', '#58b8ff', '#d79aff']) burst(x, y, z, c, 9, { speed: 5, up: 6, g: 8, t: 1.5, size: 0.14, spread: 0.6 }); };
// A soft shadow. Ask for it every frame. ground(x, z) lets it lie along a slope.
export function shadow(x, y, z, r, ground) {
  if (nBlob >= MAXS) return; D.position.set(x, y + 0.04, z); if (ground) { nrm.set(ground(x - 0.4, z) - ground(x + 0.4, z), 0.8, ground(x, z - 0.4) - ground(x, z + 0.4)).normalize(); D.quaternion.setFromUnitVectors(up, nrm); } else D.quaternion.identity(); D.scale.set(r, 1, r); D.updateMatrix(); blobs.setMatrixAt(nBlob++, D.matrix);
}
export function tickFx(dt, px) {
  wind.value += dt; mat.uniforms.k.value = px;
  for (let i = 0; i < N; i++) { if (life[i] <= 0) { size[i] = 0; continue; } life[i] -= dt; vel[i * 3 + 1] -= pull[i] * dt; for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt; size[i] = life[i] <= 0 ? 0 : s0[i] * Math.min(1, life[i] / full[i] * 1.6); }
  geo.attributes.position.needsUpdate = geo.attributes.tint.needsUpdate = geo.attributes.size.needsUpdate = true;
  blobs.count = nBlob; blobs.instanceMatrix.needsUpdate = true; nBlob = 0;
}
