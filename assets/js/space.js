// AnatolAI — real-time Earth, satellite constellation and starfield (three.js)
import * as THREE from './three.module.min.js';

const canvas = document.getElementById('space');
const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const D2R = Math.PI / 180;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  root.classList.add('no-webgl');
  throw e;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x020309, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 3000);
camera.position.set(0, 0, 3);

// ---------------------------------------------------------------- helpers
function latLon(lat, lon, r) {
  const la = lat * D2R, ph = (lon + 180) * D2R;
  return new THREE.Vector3(-Math.cos(ph) * Math.cos(la) * r, Math.sin(la) * r, Math.sin(ph) * Math.cos(la) * r);
}
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lerpAngle(a, b, t) { let d = ((b - a + 540) % 360) - 180; return a + d * t; }

// ---------------------------------------------------------------- hierarchy
// world (position) → tilt (pitch: latitude) → earth (yaw: longitude) + constellation
const world = new THREE.Group();
const tilt = new THREE.Group();
world.add(tilt);
scene.add(world);

// ---------------------------------------------------------------- Earth
const earthUniforms = {
  dayMap: { value: null }, nightMap: { value: null }, brcMap: { value: null },
  sunDir: { value: new THREE.Vector3(0.3, 0.6, -0.6).normalize() },
  cloudShift: { value: 0 }
};
const earthMat = new THREE.ShaderMaterial({
  uniforms: earthUniforms,
  vertexShader: /* glsl */`
    varying vec2 vUv; varying vec3 vN; varying vec3 vP;
    void main(){
      vUv = uv;
      vN = normalize(mat3(modelMatrix) * normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vP = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D dayMap, nightMap, brcMap;
    uniform vec3 sunDir; uniform float cloudShift;
    varying vec2 vUv; varying vec3 vN; varying vec3 vP;
    void main(){
      vec3 n = normalize(vN);
      vec3 v = normalize(cameraPosition - vP);
      float ndl = dot(n, sunDir);
      float lit = max(ndl, 0.0);
      vec3 day = texture2D(dayMap, vUv).rgb;
      vec3 night = texture2D(nightMap, vUv).rgb;
      vec3 brc = texture2D(brcMap, vUv).rgb;
      float cl = smoothstep(0.22, 1.0, texture2D(brcMap, vUv + vec2(cloudShift, 0.0)).b);
      float ocean = 1.0 - smoothstep(0.15, 0.55, brc.g);

      vec3 dcol = day * (0.025 + 1.05 * lit);
      dcol = mix(dcol, vec3(0.93, 0.95, 1.0) * (0.02 + 1.0 * lit), cl * 0.85);
      vec3 h = normalize(sunDir + v);
      float nh = max(dot(n, h), 0.0);
      float spec = (pow(nh, 120.0) * 0.9 + pow(nh, 14.0) * 0.025) * ocean * (1.0 - cl) * smoothstep(0.0, 0.1, ndl);
      dcol += spec * vec3(1.0, 0.9, 0.75);

      vec3 city = night * night * vec3(1.0, 0.78, 0.5) * 9.0;
      vec3 ncol = city * (1.0 - cl * 0.7) + vec3(0.004, 0.008, 0.02) + day * 0.006;

      float dayAmt = smoothstep(-0.1, 0.2, ndl);
      vec3 col = mix(ncol, dcol, dayAmt);
      col += vec3(1.0, 0.38, 0.12) * exp(-pow(ndl / 0.08, 2.0)) * 0.03;

      float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 atm = mix(vec3(1.0, 0.5, 0.28), vec3(0.32, 0.62, 1.0), smoothstep(-0.12, 0.12, ndl));
      col += atm * fr * smoothstep(-0.25, 0.5, ndl) * 1.1;

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 120), earthMat);
tilt.add(earth);

// Atmosphere shell (back faces, additive)
const ATM_R = 1.07;
const atmMat = new THREE.ShaderMaterial({
  uniforms: { sunDir: earthUniforms.sunDir, edge: { value: Math.sqrt(1 - 1 / (ATM_R * ATM_R)) } },
  vertexShader: /* glsl */`
    varying vec3 vN; varying vec3 vP;
    void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position,1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: /* glsl */`
    uniform vec3 sunDir; uniform float edge;
    varying vec3 vN; varying vec3 vP;
    void main(){
      vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vP);
      float k = clamp(-dot(n, v), 0.0, 1.0);
      float g = smoothstep(0.0, edge, k); g = pow(g, 2.2);
      float ndl = dot(n, sunDir);
      float lit = smoothstep(-0.35, 0.4, ndl);
      float fwd = pow(max(dot(-v, sunDir), 0.0), 8.0);
      vec3 col = mix(vec3(1.0, 0.45, 0.2), vec3(0.3, 0.6, 1.0), smoothstep(-0.2, 0.15, ndl));
      float a = g * (lit * 1.1 + fwd * 1.6);
      gl_FragColor = vec4(col * a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
});
const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(ATM_R, 96, 64), atmMat);
world.add(atmosphere);

// ---------------------------------------------------------------- Stars + Milky Way
const isSmall = () => innerWidth < 960;
const STAR_N = isSmall() ? 4500 : 8000;
const bandN = new THREE.Vector3(0.42, 0.86, 0.28).normalize();
{
  const pos = new Float32Array(STAR_N * 3), col = new Float32Array(STAR_N * 3), size = new Float32Array(STAR_N), ph = new Float32Array(STAR_N);
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < STAR_N; i++) {
    do {
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
    } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize();
    if (i % 3 === 0) { // concentrate a third of the stars along the galactic band
      const d = v.dot(bandN);
      v.addScaledVector(bandN, -d * 0.85).normalize();
    }
    v.multiplyScalar(1200);
    pos.set([v.x, v.y, v.z], i * 3);
    const m = Math.pow(Math.random(), 7);
    size[i] = 0.7 + m * 3.2;
    const t = Math.random();
    c.setRGB(t < 0.15 ? 1.0 : t < 0.7 ? 0.92 : 0.75, t < 0.15 ? 0.85 : 0.94, t < 0.15 ? 0.7 : 1.0);
    const b = 0.35 + Math.random() * 0.65;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    ph[i] = Math.random() * 6.283;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  var starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aSize; attribute float aPhase;
      uniform float uTime, uPR; varying vec3 vC;
      void main(){
        float tw = 0.78 + 0.22 * sin(uTime * (0.6 + fract(aPhase) * 1.6) + aPhase * 7.0);
        vC = aColor * tw;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * a * a, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  var stars = new THREE.Points(g, starMat);
  stars.renderOrder = -2;
  scene.add(stars);
}
const skyMat = new THREE.ShaderMaterial({
  uniforms: { bandN: { value: bandN } },
  vertexShader: /* glsl */`varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec3 bandN; varying vec3 vD;
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){
      vec3 d = normalize(vD);
      float b = dot(d, bandN);
      float band = exp(-b * b / 0.035);
      float n1 = fbm(d * 3.2);
      float n2 = fbm(d * 8.0 + 4.0);
      vec3 col = vec3(0.30, 0.38, 0.62) * band * pow(n1, 1.6) * 0.22;
      col += vec3(0.62, 0.46, 0.55) * band * pow(n1, 4.0) * 0.35;
      col *= 1.0 - 0.75 * smoothstep(0.52, 0.72, n2) * band;
      col += vec3(0.06, 0.10, 0.26) * pow(fbm(d * 1.6 + 9.0), 3.0) * 0.32;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide, depthWrite: false
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), skyMat);
sky.renderOrder = -3;
scene.add(sky);

// ---------------------------------------------------------------- point sprites (satellites, HAPS, nodes)
function pointMat(opacity = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1000 }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aSize; uniform float uScale, uTime; varying vec3 vC; varying float vPulse;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(aSize * uScale / -mv.z, 90.0);
        vC = aColor; vPulse = 0.85 + 0.15 * sin(uTime * 3.0 + position.x * 40.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity; varying vec3 vC; varying float vPulse;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.22, 0.0, d);
        float halo = pow(max(1.0 - d, 0.0), 3.0) * 0.55;
        float a = (core + halo) * uOpacity * vPulse;
        gl_FragColor = vec4(vC * a, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
}
function linkMat(color, speed = 0.5) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: new THREE.Color(color) }, uSpeed: { value: speed } },
    vertexShader: /* glsl */`
      attribute float aT; attribute float aPhase; varying float vT; varying float vPh;
      void main(){ vT = aT; vPh = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uOpacity, uSpeed; uniform vec3 uColor; varying float vT; varying float vPh;
      void main(){
        float x = fract(vT - uTime * uSpeed + vPh);
        float p = smoothstep(0.0, 0.05, x) * (1.0 - smoothstep(0.05, 0.28, x));
        float a = (0.13 + 1.1 * p) * uOpacity;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
}
function makeSegments(count, mat) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 6), t = new Float32Array(count * 2), ph = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { t[i * 2] = 0; t[i * 2 + 1] = 1; const p = Math.random(); ph[i * 2] = p; ph[i * 2 + 1] = p; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const s = new THREE.LineSegments(g, mat);
  s.frustumCulled = false;
  return s;
}
function makePoints(n, color, size, mat) {
  const g = new THREE.BufferGeometry();
  const c = new THREE.Color(color);
  const col = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); sz[i] = size; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

// ---------------------------------------------------------------- LEO constellation
const constellation = new THREE.Group();
tilt.add(constellation);
const PLANES = 10, PER = 16, LEO_R = 1.12, INC = 53 * D2R, LEO_W = 0.055;
const N_LEO = PLANES * PER;
const leoPts = makePoints(N_LEO, 0xdff1ff, 0.05, pointMat());
constellation.add(leoPts);

function orbitPos(raan, inc, u, r, out) {
  const cu = Math.cos(u), su = Math.sin(u);
  const x = cu, y = -su * Math.sin(inc), z = su * Math.cos(inc);
  const cO = Math.cos(raan), sO = Math.sin(raan);
  return out.set((x * cO + z * sO) * r, y * r, (-x * sO + z * cO) * r);
}
// orbit rings
const ringMat = new THREE.LineBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false });
function ringGeometry(planes, raanFn, inc, r) {
  const SEG = 180, arr = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let p = 0; p < planes; p++) for (let s = 0; s < SEG; s++) {
    orbitPos(raanFn(p), inc, (s / SEG) * 6.2832, r, a); orbitPos(raanFn(p), inc, ((s + 1) / SEG) * 6.2832, r, b);
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}
const leoRings = new THREE.LineSegments(ringGeometry(PLANES, p => p * 6.2832 / PLANES, INC, LEO_R), ringMat);
constellation.add(leoRings);

// inter-satellite laser links
const N_ISL = N_LEO + (PLANES - 1) * PER;
const islMat = linkMat(0x8fd3ff, 0.45);
const isl = makeSegments(N_ISL, islMat);
constellation.add(isl);

// ---------------------------------------------------------------- orbital compute nodes (dawn–dusk, higher orbit)
const N_DC = 6, DC_R = 1.42, DC_INC = 98 * D2R, DC_RAAN = 75 * D2R;
const dcMat = pointMat(0);
const dcPts = makePoints(N_DC, 0xffc58a, 0.16, dcMat);
constellation.add(dcPts);
const dcRingMat = new THREE.LineBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const dcRing = new THREE.LineSegments(ringGeometry(1, () => DC_RAAN, DC_INC, DC_R), dcRingMat);
constellation.add(dcRing);
const dcLinkMat = linkMat(0xffb36b, 0.7);
const dcLinks = makeSegments(N_DC * 3, dcLinkMat);
constellation.add(dcLinks);

// ---------------------------------------------------------------- Anatolia: ground station + HAPS
const ANKARA = { lat: 39.8703, lon: 32.6793 }; // 39°52′13″N 32°40′45.5″E
const HAPS = [{ lat: 39.3, lon: 29.6 }, { lat: 38.3, lon: 35.4 }, { lat: 40.3, lon: 39.6 }];
const HAPS_R = 1.022;

const footMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0x7cc4ff) } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uOpacity; uniform vec3 uColor; varying vec2 vUv;
    void main(){
      float r = length(vUv - 0.5) * 2.0;
      float fill = (1.0 - smoothstep(0.85, 1.0, r)) * 0.16;
      float edge = smoothstep(0.86, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)) * 0.8;
      float wave = fract(uTime * 0.35);
      float ripple = smoothstep(0.06, 0.0, abs(r - wave)) * (1.0 - wave) * 0.9;
      float a = (fill + edge + ripple) * uOpacity * step(r, 1.0);
      gl_FragColor = vec4(uColor * a, 1.0);
    }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
});
const anatolia = new THREE.Group();
earth.add(anatolia);
function placeDisc(lat, lon, radius, mat) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  const p = latLon(lat, lon, 1.0015);
  m.position.copy(p);
  m.lookAt(p.clone().multiplyScalar(2));
  anatolia.add(m);
  return m;
}
HAPS.forEach(h => placeDisc(h.lat, h.lon, 0.042, footMat));
const ankaraMat = footMat.clone();
ankaraMat.uniforms = THREE.UniformsUtils.clone(footMat.uniforms);
ankaraMat.uniforms.uColor.value = new THREE.Color(0xffd6a0);
placeDisc(ANKARA.lat, ANKARA.lon, 0.016, ankaraMat);

const hapsMat = pointMat(0);
const hapsPts = makePoints(HAPS.length + 1, 0xffffff, 0.035, hapsMat);
{
  const a = hapsPts.geometry.attributes.position;
  HAPS.forEach((h, i) => { const p = latLon(h.lat, h.lon, HAPS_R); a.setXYZ(i, p.x, p.y, p.z); });
  const k = latLon(ANKARA.lat, ANKARA.lon, 1.003); a.setXYZ(HAPS.length, k.x, k.y, k.z);
  hapsPts.geometry.attributes.aColor.setXYZ(HAPS.length, 1.0, 0.82, 0.55);
  hapsPts.geometry.attributes.aSize.setX(HAPS.length, 0.03);
}
anatolia.add(hapsPts);
// static HAPS links: HAPS ↔ ground below, HAPS ↔ HAPS, HAPS ↔ Ankara
const hapsLinkMat = linkMat(0xbfe4ff, 0.6);
{
  const segs = [];
  const k = latLon(ANKARA.lat, ANKARA.lon, 1.003);
  HAPS.forEach((h, i) => {
    const p = latLon(h.lat, h.lon, HAPS_R);
    segs.push([p, latLon(h.lat, h.lon, 1.002)]);
    segs.push([p, k]);
    const q = HAPS[(i + 1) % HAPS.length];
    segs.push([p, latLon(q.lat, q.lon, HAPS_R)]);
  });
  const hl = makeSegments(segs.length, hapsLinkMat);
  const a = hl.geometry.attributes.position;
  segs.forEach((s, i) => { a.setXYZ(i * 2, s[0].x, s[0].y, s[0].z); a.setXYZ(i * 2 + 1, s[1].x, s[1].y, s[1].z); });
  anatolia.add(hl);
}
// dynamic ground ↔ satellite links (world space)
const groundMat = linkMat(0xffe2b8, 0.8);
const groundLinks = makeSegments(3, groundMat);
scene.add(groundLinks);

// ---------------------------------------------------------------- scenes (keyframes per section)
// lat/lon: point of Earth facing the camera; z: camera distance; x/y: globe position;
// sun: light direction in view space; L: layer opacities.
const L0 = { rings: 0, leo: 0, isl: 0, dc: 0, ground: 0, haps: 0 };
const SCENES = {
  hero:    { lat: -4, lon: 34,  z: 2.7, x: 0,     y: -1.45, sun: [0.1, 0.4, -0.91], drift: 1, L: { rings: .55, leo: 1, isl: .8, ground: .9 }, m: { y: -1.45, z: 3.9 } },
  mission: { lat: 26, lon: 18,  z: 4.5, x: 1.2,   y: 0.02,  sun: [-0.62, 0.38, 0.69], drift: .6, L: { rings: .6, leo: 1, isl: .45 } },
  ntn:     { lat: 34, lon: 28,  z: 3.5, x: 0.92,  y: 0,     sun: [-0.42, 0.45, 0.79], drift: .3, L: { rings: 1, leo: 1, isl: 1, ground: 1 } },
  sixg:    { lat: 44, lon: 12,  z: 3.3, x: -1.02, y: 0,     sun: [0.66, 0.36, 0.66], drift: .3, L: { rings: .5, leo: 1, isl: 1, ground: 1, haps: .5 } },
  edge:    { lat: 36, lon: 30,  z: 1.8, x: 0.17,  y: -0.02, sun: [0.86, 0.36, -0.12], drift: 0, L: { leo: .7, isl: .35, ground: 1, haps: 1 }, m: { y: 0.22, z: 2.3 } },
  compute: { lat: 18, lon: -15, z: 5.4, x: -1.35, y: 0.05,  sun: [0.4, 0.45, 0.8], drift: .4, L: { rings: .5, leo: .85, isl: .5, dc: 1 } },
  ops:     { lat: 8,  lon: 62,  z: 4.6, x: 1.18,  y: 0,     sun: [-0.5, 0.42, 0.76], drift: .4, L: { rings: 1, leo: 1, isl: .35, dc: .55 } },
  band:    { lat: 20, lon: 45,  z: 6.2, x: 0,     y: -0.1,  sun: [0.5, 0.5, -0.7], drift: .6, L: { rings: .5, leo: .8, isl: .3, dc: .4 } },
  origin:  { lat: 33, lon: 33,  z: 2.0, x: 0,     y: -1.05, sun: [0.35, 0.42, -0.84], drift: 0, L: { ground: 1, haps: .9, leo: .5, isl: .3 }, m: { y: -0.85, z: 2.3 } },
  roadmap: { lat: 14, lon: 30,  z: 3.0, x: 0,     y: -1.75, sun: [-0.3, 0.75, -0.6], drift: 1, L: { rings: .4, leo: .8, isl: .5 }, m: { y: -1.5, z: 3.9 } },
  about:   { lat: 14, lon: 20,  z: 3.0, x: 0,     y: -1.8,  sun: [-0.3, 0.75, -0.6], drift: 1, L: { rings: .4, leo: .8, isl: .5 }, m: { y: -1.5, z: 3.9 } },
  contact: { lat: 14, lon: 10,  z: 3.0, x: 0,     y: -1.8,  sun: [-0.3, 0.75, -0.6], drift: 1, L: { rings: .4, leo: .8, isl: .5 }, m: { y: -1.5, z: 3.9 } }
};
Object.values(SCENES).forEach(s => { s.L = Object.assign({}, L0, s.L); s.sunV = new THREE.Vector3(...s.sun).normalize(); });

function sceneFor(key) {
  const s = SCENES[key] || SCENES.hero;
  if (innerWidth / innerHeight >= 0.95) return s;
  // portrait / mobile: globe centred, text below it
  const m = s.m || {};
  return Object.assign({}, s, { x: 0, y: m.y ?? 0.62, z: m.z ?? s.z * 1.85 });
}

const sections = [...document.querySelectorAll('[data-scene]')];
let centers = [];
function measure() {
  centers = sections.map(el => { const r = el.getBoundingClientRect(); return r.top + scrollY + Math.min(r.height, innerHeight * 1.2) / 2; });
}

const state = { lat: 12, lon: 34, z: 3, x: 0, y: -1.66, drift: 1, sun: new THREE.Vector3(), L: Object.assign({}, L0) };
const target = { lat: 0, lon: 0, z: 0, x: 0, y: 0, drift: 0, sun: new THREE.Vector3(), L: Object.assign({}, L0) };
function computeTarget() {
  const c = scrollY + innerHeight / 2;
  let i = 0;
  while (i < centers.length - 1 && centers[i + 1] <= c) i++;
  const a = sceneFor(sections[i].dataset.scene);
  const b = sceneFor(sections[Math.min(i + 1, sections.length - 1)].dataset.scene);
  let t = 0;
  if (i < centers.length - 1 && c > centers[i]) t = smooth(0.18, 0.82, (c - centers[i]) / (centers[i + 1] - centers[i]));
  target.lat = lerp(a.lat, b.lat, t);
  target.lon = lerpAngle(a.lon, b.lon, t);
  target.z = lerp(a.z, b.z, t); target.x = lerp(a.x, b.x, t); target.y = lerp(a.y, b.y, t);
  target.drift = lerp(a.drift, b.drift, t);
  target.sun.copy(a.sunV).lerp(b.sunV, t).normalize();
  for (const k in L0) target.L[k] = lerp(a.L[k], b.L[k], t);
}

// ---------------------------------------------------------------- sizing
let lastW = 0, lastH = 0;
function resize(force) {
  const w = innerWidth, h = innerHeight;
  if (!force && w === lastW && Math.abs(h - lastH) < 140) { measure(); return; }
  lastW = w; lastH = h;
  const pr = Math.min(devicePixelRatio || 1, isSmall() ? 1.5 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const scale = (h * pr) / (2 * Math.tan((camera.fov * D2R) / 2));
  [leoPts.material, dcMat, hapsMat].forEach(m => (m.uniforms.uScale.value = scale));
  starMat.uniforms.uPR.value = pr;
  measure();
}
addEventListener('resize', () => resize(false));
addEventListener('load', measure);
resize(true);

// pointer parallax (desktop only)
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
if (!reduceMotion && matchMedia('(pointer: fine)').matches) {
  addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
}

// ---------------------------------------------------------------- per-frame updates
const tmp = new THREE.Vector3(), tmpB = new THREE.Vector3();
const leoLocal = Array.from({ length: N_LEO }, () => new THREE.Vector3());
const dcLocal = Array.from({ length: N_DC }, () => new THREE.Vector3());
const ankaraLocal = latLon(ANKARA.lat, ANKARA.lon, 1.003);
const ankaraWorld = new THREE.Vector3(), ankaraNormal = new THREE.Vector3();

function updateOrbits(t) {
  const pa = leoPts.geometry.attributes.position;
  for (let p = 0; p < PLANES; p++) {
    const raan = (p * 6.2832) / PLANES;
    for (let s = 0; s < PER; s++) {
      const u = (s / PER) * 6.2832 + p * 0.31 + t * LEO_W;
      const v = orbitPos(raan, INC, u, LEO_R, leoLocal[p * PER + s]);
      pa.setXYZ(p * PER + s, v.x, v.y, v.z);
    }
  }
  pa.needsUpdate = true;

  const ia = isl.geometry.attributes.position;
  let k = 0;
  const seg = (A, B) => { ia.setXYZ(k++, A.x, A.y, A.z); ia.setXYZ(k++, B.x, B.y, B.z); };
  for (let p = 0; p < PLANES; p++) for (let s = 0; s < PER; s++) {
    seg(leoLocal[p * PER + s], leoLocal[p * PER + ((s + 1) % PER)]);
    if (p < PLANES - 1) seg(leoLocal[p * PER + s], leoLocal[(p + 1) * PER + s]);
  }
  ia.needsUpdate = true;

  const da = dcPts.geometry.attributes.position;
  for (let i = 0; i < N_DC; i++) {
    const v = orbitPos(DC_RAAN, DC_INC, (i / N_DC) * 6.2832 + t * 0.022, DC_R, dcLocal[i]);
    da.setXYZ(i, v.x, v.y, v.z);
  }
  da.needsUpdate = true;
  if (dcMat.uniforms.uOpacity.value > 0.01) {
    const la = dcLinks.geometry.attributes.position;
    let m = 0;
    for (let i = 0; i < N_DC; i++) {
      const best = [[1e9, 0], [1e9, 0], [1e9, 0]];
      for (let j = 0; j < N_LEO; j++) {
        const d = dcLocal[i].distanceToSquared(leoLocal[j]);
        if (d < best[2][0]) { best[2] = [d, j]; best.sort((x, y) => x[0] - y[0]); }
      }
      best.forEach(([, j]) => { const A = dcLocal[i], B = leoLocal[j]; la.setXYZ(m++, A.x, A.y, A.z); la.setXYZ(m++, B.x, B.y, B.z); });
    }
    la.needsUpdate = true;
  }

  // ground station ↔ the highest satellites above Ankara
  if (groundMat.uniforms.uOpacity.value > 0.01) {
    earth.updateWorldMatrix(true, false);
    constellation.updateWorldMatrix(true, false);
    ankaraWorld.copy(ankaraLocal).applyMatrix4(earth.matrixWorld);
    ankaraNormal.copy(ankaraWorld).sub(world.position).normalize();
    const cand = [];
    for (let j = 0; j < N_LEO; j++) {
      tmp.copy(leoLocal[j]).applyMatrix4(constellation.matrixWorld);
      const el = tmpB.copy(tmp).sub(ankaraWorld).normalize().dot(ankaraNormal);
      if (el > 0.25) cand.push([el, tmp.clone()]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    const ga = groundLinks.geometry.attributes.position;
    for (let i = 0; i < 3; i++) {
      const s = cand[i] ? cand[i][1] : ankaraWorld;
      ga.setXYZ(i * 2, ankaraWorld.x, ankaraWorld.y, ankaraWorld.z);
      ga.setXYZ(i * 2 + 1, s.x, s.y, s.z);
    }
    ga.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- textures
const loader = new THREE.TextureLoader();
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function load(url, srgb) {
  return new Promise((res, rej) => loader.load(url, tex => {
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.RepeatWrapping;
    res(tex);
  }, undefined, rej));
}
Promise.all([
  load('assets/tex/earth_day.jpg', true),
  load('assets/tex/earth_night.jpg', true),
  load('assets/tex/earth_brc.jpg', false)
]).then(([day, night, brc]) => {
  earthUniforms.dayMap.value = day;
  earthUniforms.nightMap.value = night;
  earthUniforms.brcMap.value = brc;
  start();
}).catch(() => root.classList.add('no-webgl'));

// ---------------------------------------------------------------- loop
const nodesEl = document.getElementById('hudNodes'), linksEl = document.getElementById('hudLinks');
if (nodesEl) nodesEl.textContent = N_LEO;
if (linksEl) linksEl.textContent = N_ISL;

const clock = new THREE.Clock();
let simTime = 0, first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!reduceMotion) simTime += dt;
  computeTarget();
  const k = first || reduceMotion ? 1 : 1 - Math.exp(-dt * 2.6);
  first = false;
  state.lat = lerp(state.lat, target.lat, k);
  state.lon = lerpAngle(state.lon, target.lon, k);
  state.z = lerp(state.z, target.z, k); state.x = lerp(state.x, target.x, k); state.y = lerp(state.y, target.y, k);
  state.drift = lerp(state.drift, target.drift, k);
  state.sun.lerp(target.sun, k).normalize();
  for (const key in L0) state.L[key] = lerp(state.L[key], target.L[key], k);

  const lon = state.lon + state.drift * 7 * Math.sin(simTime * 0.035);
  world.position.set(state.x, state.y, 0);
  tilt.rotation.x = state.lat * D2R;
  earth.rotation.y = (-90 - lon) * D2R;
  constellation.rotation.y = -0.6 + simTime * 0.004;
  earthUniforms.sunDir.value.copy(state.sun);
  earthUniforms.cloudShift.value = simTime * 0.0009;

  pointer.sx = lerp(pointer.sx, pointer.x, 0.04); pointer.sy = lerp(pointer.sy, pointer.y, 0.04);
  camera.position.set(pointer.sx * 0.12, -pointer.sy * 0.08, state.z);
  camera.lookAt(pointer.sx * 0.05, -pointer.sy * 0.03, 0);
  stars.rotation.y = simTime * 0.0035 + pointer.sx * 0.02;
  sky.rotation.y = stars.rotation.y;

  ringMat.opacity = 0.11 * state.L.rings;
  leoPts.material.uniforms.uOpacity.value = state.L.leo;
  islMat.uniforms.uOpacity.value = state.L.isl * 0.9;
  dcMat.uniforms.uOpacity.value = state.L.dc;
  dcRingMat.opacity = 0.22 * state.L.dc;
  dcLinkMat.uniforms.uOpacity.value = state.L.dc;
  groundMat.uniforms.uOpacity.value = state.L.ground;
  hapsMat.uniforms.uOpacity.value = Math.max(state.L.haps, state.L.ground * 0.6);
  hapsLinkMat.uniforms.uOpacity.value = state.L.haps;
  footMat.uniforms.uOpacity.value = state.L.haps;
  ankaraMat.uniforms.uOpacity.value = Math.max(state.L.ground, state.L.haps);

  [islMat, dcLinkMat, groundMat, hapsLinkMat].forEach(m => (m.uniforms.uTime.value = simTime));
  [footMat, ankaraMat, leoPts.material, dcMat, hapsMat].forEach(m => (m.uniforms.uTime.value = simTime));
  starMat.uniforms.uTime.value = simTime;

  updateOrbits(simTime);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function start() {
  measure();
  frame();
  requestAnimationFrame(() => canvas.classList.add('ready'));
}
