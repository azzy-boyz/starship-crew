// Everything outside the windows: sky, stars and planets.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Lit, FINE } from './detail.js';
import { wind } from './fx.js';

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

// A planet, painted for every pixel: seas and land from a colour ramp [[height, colour], ...], relief, clouds, air and a ring.
export function makePlanet({ r, detail = 64, ramp, scale = 1.6, bump = 0.06, air, seed = 0, ring, clouds = 0, bands = 0 }) {
  const sun = { value: SUN }, V3 = (c) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)},${q.g.toFixed(4)},${q.b.toFixed(4)})`; }, grp = new THREE.Group();
  const lit = (head, body, o = {}, vars = '') => new THREE.ShaderMaterial({
    uniforms: { sun, t: wind, tint: { value: new THREE.Color(air || '#fff') } }, ...o,
    vertexShader: `varying vec3 n,w,p;void main(){p=position;n=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `varying vec3 n,w,p;uniform vec3 sun,tint;uniform float t;${head}void main(){${body}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const N = `float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<${detail > 48 ? 6 : 5};i++){s+=a*n3(p);p=p*2.07+3.1;a*=.5;}return s;}`;
  const sea = ramp[1][0].toFixed(3), steps = ramp.slice(1).map(([h, c], i) => `c=mix(c,${V3(c)},smoothstep(${(h - 0.012).toFixed(3)},${(h + (bands ? 0.05 : 0.018)).toFixed(3)},H));`).join('');
  grp.add(grp.userData.body = new THREE.Mesh(new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)), lit(N, `
    vec3 v=normalize(p),N=normalize(n),E=normalize(cameraPosition-w);vec3 q=v*${scale.toFixed(2)}+${seed.toFixed(2)};${bands ? `q=vec3(0.,v.y*${bands.toFixed(1)},0.)+vec3(fb(v*vec3(1.5,5.,1.5)+${seed.toFixed(1)})*1.6);` : ''}
    q+=.35*fb(q*1.7);float cap=smoothstep(.8,1.,abs(v.y))*.2,h0=fb(q),H=h0+cap;vec3 c=${V3(ramp[0][1])};${steps}
    float land=smoothstep(${sea},${sea}+.03,H);${bands ? '' : `vec3 a=normalize(cross(N,vec3(.31,.9,.2))),b=cross(N,a);const float e=.012;vec2 g=vec2(fb(q+a*e*${scale.toFixed(2)}),fb(q+b*e*${scale.toFixed(2)}))-h0;N=normalize(N-(a*g.x+b*g.y)/e*${(bump * 6).toFixed(3)}*land);`}
    ${clouds ? `float k=smoothstep(.5,.72,fb(v*3.1+vec3(t*.004,0.,${seed.toFixed(1)})+.6*fb(v*5.)))*${clouds.toFixed(2)};c=mix(c,vec3(.95,.97,1.),k);` : 'float k=0.;'}
    float l=smoothstep(-.06,1.,dot(N,sun))*1.02,f=pow(1.-max(dot(normalize(n),E),0.),3.),s=${bands ? '0.' : `pow(max(dot(normalize(n),normalize(sun+E)),0.),60.)*(1.-land)*(1.-k)*${clouds ? '.7' : '0.'}`};
    gl_FragColor=vec4(c*(l*1.55+.03)+s*vec3(1.,.9,.75)+tint*f*max(dot(normalize(n),sun)+.2,0.)*.7,1.);`)));
  if (air) grp.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 64, 40), lit('', 'vec3 N=normalize(n);float e=max(-dot(N,normalize(cameraPosition-w)),0.);float a=smoothstep(0.,.42,e);float l=smoothstep(-.25,.7,dot(N,sun));gl_FragColor=vec4(tint*pow(a,2.2)*l*1.1,1.);', { side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  if (ring) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 1.38, r * 2.28, 160, 1).rotateX(-Math.PI / 2), lit('float h1(float x){return fract(sin(x*91.7)*4375.5);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}', `float R=length(p.xz)/${r.toFixed(1)},u=(R-1.38)/.9;float a=.35+.65*n1(R*38.);a*=.55+.45*n1(R*130.);a*=smoothstep(0.,.05,u)*smoothstep(1.,.93,u)*(1.-.92*smoothstep(.0,.015,.022-abs(u-.62)));vec3 c=mix(${V3(ring[0])},${V3(ring[1])},u+.25*(n1(R*20.)-.5));gl_FragColor=vec4(c*.95,a*.9);`, { side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    m.rotation.set(0.35, 0, 0.3); grp.add(m);
  }
  return grp;
}

export function makeSpace(low) {
  const g = new THREE.Group(), d = low ? 48 : 96;
  const home = makePlanet({ r: 120, detail: d, air: '#6fc4ff', bump: 0.09, clouds: 0.85, seed: 3.1, scale: 1.9, ramp: [[0, '#1c5f9e'], [0.43, '#2a86bd'], [0.5, '#e6cf8b'], [0.52, '#5cb85a'], [0.6, '#3a8a4c'], [0.67, '#8b7a63'], [0.73, '#f4f8ff']] });
  home.position.set(95, -78, -330); g.add(home);
  const giant = makePlanet({ r: 70, detail: d, air: '#ffb48a', bump: 0, bands: 3.4, seed: 9, scale: 1.1, ramp: [[0, '#c9674e'], [0.4, '#e08a5a'], [0.48, '#f0b47c'], [0.56, '#d9785a'], [0.64, '#f7d3a2']], ring: ['#f2c9a0', '#a9789c'] });
  giant.position.set(300, 35, -40); g.add(giant);
  const moon = makePlanet({ r: 42, detail: d, bump: 0.12, seed: 21, scale: 2.6, air: '#b28bff', ramp: [[0, '#5b4a8f'], [0.42, '#7a66b8'], [0.52, '#9c8ad6'], [0.62, '#cfc2f5']] });
  moon.position.set(-170, 14, 12); g.add(moon);
  // a slow drift of asteroids on the lookout side
  const rock = mergeVertices(new THREE.IcosahedronGeometry(1, FINE ? 12 : 5).deleteAttribute('normal').deleteAttribute('uv'), 1e-3), p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.55 + fbm(x * 1.5 + 5, y * 1.5 + 5, z * 1.5 + 5) * 0.7 + Math.abs(fbm(x * 4 + 9, y * 4 + 9, z * 4 + 9) - 0.5) * 0.3; p.setXYZ(i, x * k, y * k, z * k); }
  rock.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rock, new Lit({ color: '#8d7fa3' }), 70), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 70; i++) {
    const s = 0.6 + Math.pow(Math.random(), 3) * 4.5;
    q.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0));
    m.compose(new THREE.Vector3(-78 - Math.random() * 90, -30 + Math.random() * 46, -100 + Math.random() * 200), q, new THREE.Vector3(s, s * 0.8, s * 1.1)); rocks.setMatrixAt(i, m);
  }
  rocks.frustumCulled = false; g.add(rocks);
  g.userData = { home, giant, moon, rocks };
  return g;
}
