// Everything outside the windows: sky, stars and planets.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.1, 0.42, 0.85).normalize();

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(X, Y, Z), hash(X + 1, Y, Z), u), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v),
    L(L(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), L(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v), w);
}
const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.17;

export function makeSky(renderer, size) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;
      float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float f(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);float w=f(v*2.2+4.);float a=f(v*2.6+w*2.2+11.);float b=f(v*4.-w*1.6+31.);
        float band=exp(-pow((v.y*.8+v.x*.35+(w-.5)*.9)*2.2,2.));
        vec3 c=vec3(.012,.010,.035);
        c+=band*smoothstep(.42,.8,a)*vec3(.55,.13,.42)*.9;
        c+=band*smoothstep(.45,.85,b)*vec3(.10,.38,.62)*.9;
        c+=smoothstep(.55,.9,a*b*2.6)*band*vec3(.9,.55,.4)*.35;
        c*=.38+.42*smoothstep(.3,.6,b);
        gl_FragColor=vec4(c,1.);}`,
  });
  const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat);
  s.add(m); new THREE.CubeCamera(0.1, 50, rt).update(renderer, s);
  mat.dispose(); m.geometry.dispose();
  return rt.texture;
}

export function makeStars() {
  const n = 2600, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - y * y);
    P.set([Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900], i * 3);
    c.setHSL([0.6, 0.08, 0.55, 0.9][i % 4], 0.6, 0.82).multiplyScalar(0.4 + Math.pow(Math.random(), 6) * 2.2);
    C.set([c.r, c.g, c.b], i * 3); S[i] = 1.2 + Math.pow(Math.random(), 8) * 3.2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('s', new THREE.BufferAttribute(S, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { k: { value: 1 } }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float s;uniform float k;varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=s*k;}',
    fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*smoothstep(1.,.2,d),1.);}',
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -5;
  return p;
}

// Low-poly planet with its sunlight baked in. ramp: [[height, colour], ...]
export function makePlanet({ r, detail = 24, ramp, scale = 1.6, bump = 0.06, air, seed = 0, ring }) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, C = new Float32Array(P.count * 3), v = new THREE.Vector3();
  const H = new Float32Array(P.count), sea = ramp[0][0], cols = ramp.map(([h, c]) => [h, new THREE.Color(c)]);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize();
    const h = fbm(v.x * scale + seed, v.y * scale + seed, v.z * scale) + (Math.abs(v.y) > 0.8 ? (Math.abs(v.y) - 0.8) * 1.2 : 0);
    H[i] = h; v.multiplyScalar(r * (1 + Math.max(0, h - sea) * bump)); P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  for (let i = 0; i < P.count; i += 3) {
    const h = (H[i] + H[i + 1] + H[i + 2]) / 3; let c = cols[0][1];
    for (const [t, k] of cols) if (h >= t) c = k;
    for (let k = 0; k < 3; k++) C.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const sun = { value: SUN };
  const lit = (extra, body, o = {}) => new THREE.ShaderMaterial({
    uniforms: { sun, tint: { value: new THREE.Color(air || '#fff') } }, vertexColors: !!o.vc, ...o.m,
    vertexShader: `varying vec3 n,w;${o.vc ? 'varying vec3 c;' : ''}void main(){${o.vc ? 'c=color;' : ''}n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 n,w;${o.vc ? 'varying vec3 c;' : ''}uniform vec3 sun,tint;${extra}void main(){${body}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const grp = new THREE.Group();
  const body = new THREE.Mesh(g, lit('', 'vec3 N=normalize(n);float l=max(dot(N,sun),0.);float f=pow(1.-max(dot(N,normalize(cameraPosition-w)),0.),3.);gl_FragColor=vec4(c*(l*1.5+.035)+tint*f*l*.6,1.);', { vc: true }));
  grp.add(body); grp.userData.body = body;
  if (air) {
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 64, 40), lit('', 'vec3 N=normalize(n);float e=max(-dot(N,normalize(cameraPosition-w)),0.);float a=smoothstep(0.,.42,e);float l=smoothstep(-.25,.7,dot(N,sun));gl_FragColor=vec4(tint*pow(a,2.2)*l*1.1,1.);',
      { m: { side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } })));
  }
  if (ring) {
    const pts = [], cl = [], a = new THREE.Color(ring[0]), b = new THREE.Color(ring[1]);
    const N = 110, K = 9;
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
      if (k === 5) continue;
      const r0 = r * (1.4 + k * 0.1), r1 = r0 + r * 0.088, A = (i / N) * 6.2832, B = ((i + 1) / N) * 6.2832, c = a.clone().lerp(b, k / K).multiplyScalar(0.65 + 0.35 * hash(k, i, 1));
      const q = [[r0, A], [r1, A], [r1, B], [r0, A], [r1, B], [r0, B]];
      for (const [R, t] of q) { pts.push(Math.cos(t) * R, 0, Math.sin(t) * R); cl.push(c.r, c.g, c.b); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.set(0.35, 0, 0.3); grp.add(m);
  }
  return grp;
}

export function makeSpace(low) {
  const g = new THREE.Group(), d = low ? 26 : 44;
  const home = makePlanet({ r: 120, detail: d, air: '#6fc4ff', bump: 0.09, seed: 3.1, scale: 1.9, ramp: [[0, '#1c5f9e'], [0.43, '#2a86bd'], [0.5, '#e6cf8b'], [0.52, '#5cb85a'], [0.6, '#3a8a4c'], [0.67, '#8b7a63'], [0.73, '#f4f8ff']] });
  home.position.set(95, -78, -330); g.add(home);
  const giant = makePlanet({ r: 70, detail: d, air: '#ffb48a', bump: 0, seed: 9, scale: 1.1, ramp: [[0, '#c9674e'], [0.4, '#e08a5a'], [0.48, '#f0b47c'], [0.56, '#d9785a'], [0.64, '#f7d3a2']], ring: ['#f2c9a0', '#a9789c'] });
  giant.position.set(300, 35, -40); g.add(giant);
  const moon = makePlanet({ r: 42, detail: Math.round(d * 0.7), bump: 0.12, seed: 21, scale: 2.6, air: '#b28bff', ramp: [[0, '#5b4a8f'], [0.42, '#7a66b8'], [0.52, '#9c8ad6'], [0.62, '#cfc2f5']] });
  moon.position.set(-170, 14, 12); g.add(moon);
  // a slow drift of asteroids on the lookout side
  const rock = new THREE.IcosahedronGeometry(1, 1), p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.75 + hash(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9), Math.round(p.getZ(i) * 9)) * 0.45; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  rock.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rock, new THREE.MeshLambertMaterial({ color: '#8d7fa3', flatShading: true }), 70), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 70; i++) {
    const s = 0.6 + Math.pow(Math.random(), 3) * 4.5;
    q.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0));
    m.compose(new THREE.Vector3(-78 - Math.random() * 90, -30 + Math.random() * 46, -100 + Math.random() * 200), q, new THREE.Vector3(s, s * 0.8, s * 1.1)); rocks.setMatrixAt(i, m);
  }
  rocks.frustumCulled = false; g.add(rocks);
  g.userData = { home, giant, moon, rocks };
  return g;
}
