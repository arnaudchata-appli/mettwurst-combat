'use strict';
// ---------------------------------------------------------------------------
// Rendu 3D des grilladins : un petit moteur WebGL fait maison, sans dépendance.
// Chaque personnage est construit en vrais volumes 3D (surfaces de révolution,
// superellipsoïdes, tores...), éclairé (lumière principale, contre-jour,
// reflets gras) et cerné d'un contour cartoon. Il est rendu dans un canvas WebGL
// hors écran, puis collé dans le canvas 2D du jeu : la jouabilité ne change pas.
// Repère 3D : y vers le haut, x vers l'avant du personnage, z vers la caméra.
// Sans WebGL (ou si l'option est coupée), le jeu repasse au dessin 2D d'origine.
// ---------------------------------------------------------------------------

// ------------------------------ Matrices 4x4 -------------------------------
const M4 = (() => {
  const I = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  }
  const chain = (...ms) => ms.reduce((a, b) => mul(a, b));
  function T(x, y, z = 0) { const m = I(); m[12] = x; m[13] = y; m[14] = z; return m; }
  function S(x, y = x, z = x) { const m = I(); m[0] = x; m[5] = y; m[10] = z; return m; }
  function RX(a) { const m = I(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
  function RY(a) { const m = I(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
  function RZ(a) { const m = I(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  // cylindre unitaire (rayon 1, y de 0 à 1) tendu du point a au point b
  function seg(a, b, r, rz = r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz) || 1e-3;
    const y = [dx / len, dy / len, dz / len];
    const ref = Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let x = [y[1] * ref[2] - y[2] * ref[1], y[2] * ref[0] - y[0] * ref[2], y[0] * ref[1] - y[1] * ref[0]];
    const xl = Math.hypot(x[0], x[1], x[2]) || 1;
    x = [x[0] / xl, x[1] / xl, x[2] / xl];
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const m = new Float32Array(16);
    m.set([x[0] * r, x[1] * r, x[2] * r, 0, y[0] * len, y[1] * len, y[2] * len, 0, z[0] * rz, z[1] * rz, z[2] * rz, 0, a[0], a[1], a[2], 1]);
    return m;
  }
  function ortho(l, r, b, t, n, f) {
    const m = I();
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
    return m;
  }
  // matrice des normales : inverse transposée du bloc 3x3
  function nrm(m) {
    const m00 = m[0], m10 = m[1], m20 = m[2], m01 = m[4], m11 = m[5], m21 = m[6], m02 = m[8], m12 = m[9], m22 = m[10];
    const C00 = m11 * m22 - m12 * m21, C01 = -(m10 * m22 - m12 * m20), C02 = m10 * m21 - m11 * m20;
    const C10 = -(m01 * m22 - m02 * m21), C11 = m00 * m22 - m02 * m20, C12 = -(m00 * m21 - m01 * m20);
    const C20 = m01 * m12 - m02 * m11, C21 = -(m00 * m12 - m02 * m10), C22 = m00 * m11 - m01 * m10;
    let det = m00 * C00 + m01 * C01 + m02 * C02;
    if (Math.abs(det) < 1e-12) det = 1e-12;
    const k = 1 / det;
    return new Float32Array([C00 * k, C10 * k, C20 * k, C01 * k, C11 * k, C21 * k, C02 * k, C12 * k, C22 * k]);
  }
  const apply = (m, p) => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
  return { I, mul, chain, T, S, RX, RY, RZ, seg, ortho, nrm, apply };
})();

// ----------------------------- Bruit (CPU) ---------------------------------
function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const h = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), fx), L(h(0, 1, 0), h(1, 1, 0), fx), fy),
    L(L(h(0, 0, 1), h(1, 0, 1), fx), L(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}

// ----------------------------- Géométrie -----------------------------------
const Geo = (() => {
  function computeNormals(p, idx) {
    const n = new Float32Array(p.length);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; }
    }
    // soude les normales des sommets confondus (pôles, coutures)
    const map = new Map();
    for (let i = 0; i < p.length; i += 3) {
      const k = Math.round(p[i] * 100) + ',' + Math.round(p[i + 1] * 100) + ',' + Math.round(p[i + 2] * 100);
      const s = map.get(k);
      if (s) { s[0] += n[i]; s[1] += n[i + 1]; s[2] += n[i + 2]; s[3].push(i); } else map.set(k, [n[i], n[i + 1], n[i + 2], [i]]);
    }
    for (const s of map.values()) {
      const l = Math.hypot(s[0], s[1], s[2]) || 1;
      for (const i of s[3]) { n[i] = s[0] / l; n[i + 1] = s[1] / l; n[i + 2] = s[2] / l; }
    }
    return n;
  }
  // retourne les faces si elles regardent vers l'intérieur
  function orient(p, n, idx) {
    let cx = 0, cy = 0, cz = 0;
    const N = p.length / 3;
    for (let i = 0; i < p.length; i += 3) { cx += p[i]; cy += p[i + 1]; cz += p[i + 2]; }
    cx /= N; cy /= N; cz /= N;
    let s = 0;
    for (let i = 0; i < p.length; i += 3) s += n[i] * (p[i] - cx) + n[i + 1] * (p[i + 1] - cy) + n[i + 2] * (p[i + 2] - cz);
    if (s < 0) {
      for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
      for (let i = 0; i < n.length; i++) n[i] = -n[i];
    }
  }
  function make(p, idx, n, uv) {
    const P = new Float32Array(p);
    const I = idx.slice();
    let Nn = n ? new Float32Array(n) : computeNormals(P, I);
    if (!n) orient(P, Nn, I);
    return { p: P, n: Nn, uv: new Float32Array(uv || (p.length / 3) * 2), i: new Uint16Array(I) };
  }
  // surface de révolution : prof = [[rayon, y], ...] du bas vers le haut
  function lathe(prof, seg = 24, deform) {
    const p = [], idx = [];
    for (const [r, y] of prof) {
      for (let k = 0; k < seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        let v = [r * Math.sin(a), y, r * Math.cos(a)];
        if (deform) v = deform(v, a, y);
        p.push(v[0], v[1], v[2]);
      }
    }
    for (let j = 0; j < prof.length - 1; j++) {
      for (let k = 0; k < seg; k++) {
        const A = j * seg + k, B = j * seg + ((k + 1) % seg), C = (j + 1) * seg + ((k + 1) % seg), D = (j + 1) * seg + k;
        idx.push(A, B, C, A, C, D);
      }
    }
    return make(p, idx);
  }
  function sphereProf(rings = 12) {
    const prof = [];
    for (let i = 0; i <= rings; i++) { const t = (i / rings) * Math.PI; prof.push([Math.sin(t), -Math.cos(t)]); }
    return prof;
  }
  const sphere = (seg = 18, rings = 12) => lathe(sphereProf(rings), seg);
  function capsule(r, h, q = 8, seg = 28) {
    const prof = [];
    for (let i = 0; i <= q; i++) { const t = -Math.PI / 2 + (i / q) * (Math.PI / 2); prof.push([r * Math.cos(t), r + r * Math.sin(t)]); }
    const mid = Math.max(2, Math.round((h - 2 * r) / 12));
    for (let i = 1; i < mid; i++) prof.push([r, r + ((h - 2 * r) * i) / mid]);
    for (let i = 0; i <= q; i++) { const t = (i / q) * (Math.PI / 2); prof.push([r * Math.cos(t), h - r + r * Math.sin(t)]); }
    return lathe(prof, seg);
  }
  // superellipsoïde (bloc arrondi) centré en 0, demi-axes a, b, c, exposant e (1 = ellipsoïde)
  function blob(a, b, c, e, amp = 0, seed = 1, seg = 28, rings = 18) {
    return lathe(sphereProf(rings), seg, (v) => {
      const f = (x) => Math.sign(x) * Math.pow(Math.abs(x), e);
      let x = f(v[0]) * a, y = f(v[1]) * b, z = f(v[2]) * c;
      if (amp) {
        const d = (vnoise3(v[0] * 2.2 + seed, v[1] * 2.2, v[2] * 2.2) - 0.5) * 2 * amp;
        const l = Math.hypot(v[0], v[1], v[2]) || 1;
        x += (v[0] / l) * d; y += (v[1] / l) * d; z += (v[2] / l) * d;
      }
      return [x, y, z];
    });
  }
  function torus(R, r, seg = 28, side = 12) {
    const p = [], n = [], idx = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < side; j++) {
        const b = (j / side) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
        p.push((R + r * cb) * ca, r * sb, (R + r * cb) * sa);
        n.push(cb * ca, sb, cb * sa);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < side; j++) {
        const A = i * side + j, B = ((i + 1) % seg) * side + j, C = ((i + 1) % seg) * side + ((j + 1) % side), D = i * side + ((j + 1) % side);
        idx.push(A, D, C, A, C, B);
      }
    }
    const P = new Float32Array(p), N = new Float32Array(n), I = idx.slice();
    orient(P, N, I);
    return { p: P, n: N, uv: new Float32Array((p.length / 3) * 2), i: new Uint16Array(I) };
  }
  // grille libre (décalcomanie du visage) : fn(u, v) -> [pos, normale]
  function grid(nu, nv, fn) {
    const p = [], n = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv;
        const [pp, nn] = fn(u, v);
        p.push(pp[0], pp[1], pp[2]); n.push(nn[0], nn[1], nn[2]); uv.push(u, v);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const A = j * (nu + 1) + i, B = A + 1, C = A + nu + 2, D = A + nu + 1;
        idx.push(A, B, C, A, C, D);
      }
    }
    return { p: new Float32Array(p), n: new Float32Array(n), uv: new Float32Array(uv), i: new Uint16Array(idx) };
  }
  return { lathe, sphere, capsule, blob, torus, grid };
})();

// ------------------------------ Shaders ------------------------------------
const VS3D = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV;
uniform mat4 uModel, uRoot, uView, uProj; uniform mat3 uNM; uniform float uOutline;
varying vec3 vN; varying vec3 vObj; varying vec3 vLoc; varying vec2 vUV; varying vec3 vON;
void main() {
  vObj = aPos; vUV = aUV; vON = aNor;
  vec4 loc = uModel * vec4(aPos, 1.0);
  vLoc = loc.xyz;
  vec4 vp = uView * uRoot * loc;
  vec3 n = normalize(uNM * aNor);
  vN = n;
  vp.xyz += n * uOutline;
  gl_Position = uProj * vp;
}`;

const FS3D = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN; varying vec3 vObj; varying vec3 vLoc; varying vec2 vUV; varying vec3 vON;
uniform vec3 uCol, uCol2, uEmitCol; uniform vec4 uP; uniform float uPat;
uniform float uGloss, uSpec, uEmit;
uniform vec3 uL, uF, uKey, uFill, uRim, uAmb;
uniform float uFlash, uChar, uSticky, uTime, uOutline, uAlpha, uClipOn;
uniform vec4 uTint; uniform vec3 uOutCol; uniform vec2 uClip;
uniform sampler2D uTex;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
vec3 bump(vec3 N, vec3 p, float k, float s) {
  if (k <= 0.0) return N;
  vec3 q = p * s;
  return normalize(N + k * (vec3(vnoise(q), vnoise(q + 7.1), vnoise(q + 3.7)) - 0.5));
}
float grill(vec3 p, float period) {
  if (period <= 0.0) return 0.0;
  float g = abs(fract((p.y + p.x * 0.5 + p.z * 0.15) / period) - 0.5);
  return (1.0 - smoothstep(0.045, 0.085, g)) * smoothstep(-0.2, 0.3, vON.z + vON.x * 0.6);
}
void main() {
  if (uClipOn > 0.5 && (vLoc.y < uClip.x || vLoc.y > uClip.y)) discard;
  if (uOutline > 0.0) { gl_FragColor = vec4(uOutCol * uAlpha, uAlpha); return; }
  if (uPat > 6.5 && uPat < 7.5) {
    vec4 t = texture2D(uTex, vUV);
    if (t.a < 0.01) discard;
    vec3 c = mix(t.rgb, vec3(0.05) * t.a, uChar * 0.85);
    c = mix(c, vec3(t.a), uFlash * 0.5);
    gl_FragColor = vec4(c, t.a) * uAlpha;
    return;
  }
  vec3 N = normalize(vN);
  vec3 p = vObj;
  vec3 base = uCol;
  float gloss = uGloss, spec = uSpec, emit = uEmit;
  vec3 emitCol = uEmitCol;
  bool cut = !gl_FrontFacing && uClipOn > 0.5;
  if (!gl_FrontFacing) N = -N;
  if (cut) {
    // tranche : la chair à l'intérieur
    float n = vnoise(vLoc * 0.28);
    base = mix(uCol * 1.25 + vec3(0.12, 0.05, 0.05), vec3(0.98, 0.88, 0.82), step(0.7, n));
    base = mix(base, base * 0.45, step(0.85, vnoise(vLoc * 0.5 + 9.0)));
    N = vec3(0.0, 0.25, 0.97); spec = 0.25; gloss = 18.0;
  } else if (uPat > 0.5 && uPat < 1.5) {
    // saucisse : grains de gras, poivre, marques de grill, peau luisante
    float sp = smoothstep(1.0 - uP.y, 1.0 - uP.y + 0.05, vnoise(p * uP.z));
    base = mix(base, uCol2, sp * 0.85);
    base = mix(base, base * 0.35, step(0.93, vnoise(p * uP.z * 1.7 + 11.0)));
    float m = grill(p, uP.x);
    base = mix(base, base * 0.22 + vec3(0.03, 0.015, 0.01), m * 0.92);
    spec *= 1.0 - m * 0.8;
    N = bump(N, p, uP.w, 0.35);
  } else if (uPat > 1.5 && uPat < 2.5) {
    // viande persillée
    float v = vnoise(p * 0.045) * 6.0 + p.x * 0.035 + p.y * 0.028;
    float vein = (1.0 - smoothstep(0.03, 0.1, abs(fract(v) - 0.5))) * smoothstep(0.3, 0.6, vnoise(p * 0.09 + 5.0));
    base = mix(base, uCol2, vein * 0.85);
    base *= 0.85 + 0.3 * vnoise(p * 0.2);
    float m = grill(p, uP.x);
    base = mix(base, base * 0.25, m * 0.9);
    N = bump(N, p, uP.w, 0.25);
  } else if (uPat > 2.5 && uPat < 3.5) {
    // charbon : fissures de braise qui pulsent
    float n = vnoise(p * 0.045) + 0.5 * vnoise(p * 0.11);
    float crack = 1.0 - smoothstep(0.0, 0.05, abs(n - 0.78));
    float pulse = 0.65 + 0.35 * sin(uTime * 0.12 + p.y * 0.05);
    emit += crack * pulse * 1.4;
    base *= 0.7 + 0.6 * vnoise(p * 0.3);
    N = bump(N, p, uP.w, 0.2);
  } else if (uPat > 3.5 && uPat < 4.5) {
    // bois
    base *= 0.8 + 0.2 * sin(p.y * 0.9 + vnoise(p * 0.3) * 5.0);
  } else if (uPat > 4.5 && uPat < 5.5) {
    // oignon : anneaux
    float r = length(p.xz);
    base = mix(uCol, uCol2, 0.5 + 0.5 * sin(r * 0.9));
  } else if (uPat > 5.5 && uPat < 6.5) {
    // peau croustillante
    base *= 0.72 + 0.55 * vnoise(p * 0.13);
    float sp = smoothstep(1.0 - uP.y, 1.0 - uP.y + 0.06, vnoise(p * uP.z));
    base = mix(base, uCol2, sp * 0.7);
    float m = grill(p, uP.x);
    base = mix(base, base * 0.3, m * 0.85);
    N = bump(N, p, uP.w, 0.32);
  } else if (uPat > 7.5 && uPat < 8.5) {
    // pain : croûte dorée, mie claire sur la face coupée, sésame
    float crumb = smoothstep(0.55, 0.75, vON.y * uP.x);
    base = mix(base * (0.8 + 0.35 * vnoise(p * 0.07)), uCol2 * (0.9 + 0.15 * vnoise(p * 0.5)), crumb);
    float ses = step(0.84, vnoise(p * 0.32)) * step(0.3, -vON.y * uP.x) * (1.0 - crumb);
    base = mix(base, vec3(0.98, 0.93, 0.78), ses);
    spec *= 1.0 - crumb;
  } else if (uPat > 8.5) {
    // métal brossé
    base *= 0.85 + 0.15 * vnoise(vec3(p.x * 0.05, p.y * 2.0, p.z * 0.05));
  }
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L = normalize(uL);
  float ndl = dot(N, L);
  float diff = smoothstep(-0.3, 0.9, ndl);
  float fill = max(dot(N, normalize(uF)), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), gloss) * spec;
  vec3 col = base * (uAmb + uKey * diff + uFill * fill * 0.5 + 0.14 * (N.y * 0.5 + 0.5));
  col += uRim * rim * (0.35 + 0.4 * diff);
  col += uKey * sp;
  col += emitCol * emit;
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  if (uSticky > 0.0) {
    float s = smoothstep(0.6, 0.64, vnoise(vLoc * 0.065 + vec3(0.0, uTime * 0.004, 0.0)));
    vec3 yo = vec3(1.0, 0.99, 0.93) * (0.72 + 0.35 * diff) + vec3(pow(max(dot(N, normalize(L + V)), 0.0), 40.0) * 0.8);
    col = mix(col, yo, s * uSticky);
  }
  col = mix(col, uTint.rgb * (0.3 + lum * 1.35), uTint.a);
  float ember = step(0.82, vnoise(vLoc * 0.2 + vec3(0.0, uTime * 0.05, 0.0)));
  col = mix(col, vec3(0.07, 0.05, 0.045) + col * 0.1 + vec3(1.0, 0.35, 0.05) * ember * 0.7, uChar);
  col = mix(col, vec3(1.0), uFlash * 0.65);
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}`;

// ------------------------------ Moteur -------------------------------------
const R3D = (() => {
  let gl = null, cvs = null, ok = false, W = 0, H = 0;
  const U = {}, A = {};
  let cur = null;
  const MAXPX = 1400;
  const PITCH = 0.16;

  const MOODS = {
    jardin: { key: [1.08, 0.92, 0.76], fill: [0.5, 0.42, 0.7], rim: [1.0, 0.58, 0.28], amb: [0.3, 0.24, 0.26] },
    nuit: { key: [0.85, 0.9, 1.08], fill: [1.0, 0.55, 0.3], rim: [0.45, 0.62, 1.0], amb: [0.2, 0.2, 0.3] },
    fournaise: { key: [1.12, 0.72, 0.48], fill: [1.0, 0.38, 0.12], rim: [1.0, 0.48, 0.12], amb: [0.3, 0.14, 0.1] },
    autoroute: { key: [1.05, 0.88, 0.8], fill: [0.55, 0.5, 0.95], rim: [1.0, 0.52, 0.62], amb: [0.26, 0.22, 0.32] },
  };
  let mood = MOODS.jardin;
  function setMood(st) { mood = MOODS[st && st.id] || MOODS.jardin; }

  function hex(h) {
    const n = parseInt(h.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function init() {
    try {
      cvs = document.createElement('canvas');
      W = cvs.width = 256; H = cvs.height = 256;
      const opts = { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, depth: true, stencil: false };
      gl = cvs.getContext('webgl', opts) || cvs.getContext('experimental-webgl', opts);
      if (!gl) return;
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS3D));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS3D));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      for (const a of ['aPos', 'aNor', 'aUV']) A[a] = gl.getAttribLocation(prog, a);
      for (const u of ['uModel', 'uRoot', 'uView', 'uProj', 'uNM', 'uOutline', 'uCol', 'uCol2', 'uEmitCol', 'uP', 'uPat',
        'uGloss', 'uSpec', 'uEmit', 'uL', 'uF', 'uKey', 'uFill', 'uRim', 'uAmb', 'uFlash', 'uChar', 'uSticky', 'uTime',
        'uAlpha', 'uClipOn', 'uTint', 'uOutCol', 'uClip', 'uTex']) U[u] = gl.getUniformLocation(prog, u);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(U.uTex, 0);
      cvs.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; });
      ok = true;
    } catch (e) {
      ok = false;
      if (window.console) console.warn('3D indisponible, retour à la 2D :', e && e.message);
    }
  }

  // --------------------------- Maillages ---------------------------------
  function upload(g) {
    const m = { n: g.i.length };
    m.p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.p); gl.bufferData(gl.ARRAY_BUFFER, g.p, gl.STATIC_DRAW);
    m.nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.nb); gl.bufferData(gl.ARRAY_BUFFER, g.n, gl.STATIC_DRAW);
    m.uv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.uv); gl.bufferData(gl.ARRAY_BUFFER, g.uv, gl.STATIC_DRAW);
    m.i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW);
    return m;
  }
  const meshCache = new Map();
  const BASIC = {
    sphere: () => Geo.sphere(20, 14),
    ball: () => Geo.sphere(12, 8),
    tube: () => Geo.lathe([[1, 0], [1, 0.5], [1, 1]], 12),
    cyl: () => Geo.lathe([[0, 0], [1, 0], [1, 0], [1, 1], [1, 1], [0, 1]], 18),
  };
  // maillage mis en cache : key identifie la forme, make() la construit
  function mesh(key, make) {
    let m = meshCache.get(key);
    if (!m) { m = upload((make || BASIC[key])()); meshCache.set(key, m); }
    return m;
  }

  // ---------------------------- Textures ---------------------------------
  const texCache = new Map();
  function texture(key, draw, size = 128) {
    let t = texCache.get(key);
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (texCache.size > 400) texCache.clear();
    texCache.set(key, t);
    return t;
  }

  // ---------------------------- Matériaux --------------------------------
  // o : { col2, pat, p:[4], gloss, spec, emit, emitCol }
  function mat(col, o = {}) {
    return {
      col: typeof col === 'string' ? hex(col) : col,
      col2: o.col2 ? (typeof o.col2 === 'string' ? hex(o.col2) : o.col2) : [1, 1, 1],
      pat: o.pat || 0, p: o.p || [0, 0, 0, 0], gloss: o.gloss || 24, spec: o.spec === undefined ? 0.3 : o.spec,
      emit: o.emit || 0, emitCol: o.emitCol || [1, 0.5, 0.1], tex: o.tex || null,
    };
  }

  // ------------------------------ Rendu ----------------------------------
  // box : {x0, x1, y0, y1} en unités du jeu (y vers le haut) ; res : pixels par unité
  // o : { facing, flash, char, sticky, tint, time, outline }
  function begin(box, res, o = {}) {
    if (!ok || gl.isContextLost()) { ok = false; return false; }
    let pw = Math.ceil((box.x1 - box.x0) * res), ph = Math.ceil((box.y1 - box.y0) * res);
    if (pw > MAXPX || ph > MAXPX) {
      res *= MAXPX / Math.max(pw, ph);
      pw = Math.ceil((box.x1 - box.x0) * res); ph = Math.ceil((box.y1 - box.y0) * res);
    }
    pw = Math.max(2, pw); ph = Math.max(2, ph);
    if (pw > W || ph > H) {
      W = Math.max(W, pw); H = Math.max(H, ph);
      cvs.width = W; cvs.height = H;
    }
    const bw = pw / res, bh = ph / res;
    cur = { box, pw, ph, bw, bh, outline: o.outline !== false, clip: false };
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const view = M4.RX(PITCH);
    cur.view = view;
    gl.uniformMatrix4fv(U.uProj, false, M4.ortho(box.x0, box.x0 + bw, box.y0, box.y0 + bh, -600, 600));
    gl.uniformMatrix4fv(U.uView, false, view);
    const fc = o.facing || 1;
    gl.uniform3f(U.uL, -0.5 * fc, 0.78, 0.62);
    gl.uniform3f(U.uF, 0.75 * fc, 0.05, 0.45);
    gl.uniform3fv(U.uKey, mood.key); gl.uniform3fv(U.uFill, mood.fill);
    gl.uniform3fv(U.uRim, mood.rim); gl.uniform3fv(U.uAmb, mood.amb);
    gl.uniform1f(U.uFlash, o.flash || 0);
    gl.uniform1f(U.uChar, o.char || 0);
    gl.uniform1f(U.uSticky, o.sticky || 0);
    gl.uniform1f(U.uTime, o.time || 0);
    gl.uniform4fv(U.uTint, o.tint || [0, 0, 0, 0]);
    gl.uniform3f(U.uOutCol, 0.11, 0.04, 0.02);
    gl.uniform1f(U.uAlpha, 1);
    setRoot(M4.I(), null);
    return true;
  }

  function setRoot(m, clip) {
    cur.root = m;
    cur.vr = M4.mul(cur.view, m);
    gl.uniformMatrix4fv(U.uRoot, false, m);
    cur.clip = !!clip;
    gl.uniform1f(U.uClipOn, clip ? 1 : 0);
    if (clip) gl.uniform2f(U.uClip, clip[0], clip[1]);
  }

  function bind(m) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.p); gl.enableVertexAttribArray(A.aPos); gl.vertexAttribPointer(A.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.nb); gl.enableVertexAttribArray(A.aNor); gl.vertexAttribPointer(A.aNor, 3, gl.FLOAT, false, 0, 0);
    if (A.aUV >= 0) { gl.bindBuffer(gl.ARRAY_BUFFER, m.uv); gl.enableVertexAttribArray(A.aUV); gl.vertexAttribPointer(A.aUV, 2, gl.FLOAT, false, 0, 0); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
  }

  // dessine un maillage : model = matrice locale, mt = matériau, ol = épaisseur du contour
  function draw(m, model, mt, ol = 1.6, decal = false) {
    gl.uniformMatrix4fv(U.uModel, false, model);
    gl.uniformMatrix3fv(U.uNM, false, M4.nrm(M4.mul(cur.vr, model)));
    gl.uniform3fv(U.uCol, mt.col); gl.uniform3fv(U.uCol2, mt.col2); gl.uniform3fv(U.uEmitCol, mt.emitCol);
    gl.uniform4fv(U.uP, mt.p); gl.uniform1f(U.uPat, mt.pat);
    gl.uniform1f(U.uGloss, mt.gloss); gl.uniform1f(U.uSpec, mt.spec); gl.uniform1f(U.uEmit, mt.emit);
    if (mt.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mt.tex); }
    bind(m);
    gl.uniform1f(U.uOutline, 0);
    if (decal) {
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(true);
      return;
    }
    if (cur.clip) gl.disable(gl.CULL_FACE);
    else { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    if (ol > 0 && cur.outline && !cur.clip) {
      gl.uniform1f(U.uOutline, ol);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      gl.cullFace(gl.BACK);
    }
  }

  // colle le rendu dans le contexte 2D (repère courant : origine = point d'ancrage, y vers le bas)
  function blit(ctx) {
    gl.flush();
    const b = cur.box;
    ctx.drawImage(cvs, 0, H - cur.ph, cur.pw, cur.ph, b.x0, -(b.y0 + cur.bh), cur.bw, cur.bh);
  }

  init();
  return {
    get ok() { return ok && Settings.data.gfx3d !== false; },
    hex, mat, mesh, texture, begin, setRoot, draw, blit, setMood,
  };
})();

// ------------------------- Maillages de base -------------------------------
const Mesh = {
  sphere: () => R3D.mesh('sphere'),
  ball: () => R3D.mesh('ball'),
  tube: () => R3D.mesh('tube'),
  cyl: () => R3D.mesh('cyl'),
};

// --------------------- Modèles 3D des combattants --------------------------
// Repère du corps : origine au centre des hanches, le corps va de y = 0 à y = bodyH.
// rad(y, th) : rayon de la surface à la hauteur y dans la direction th
// (th = 0 : vers la caméra, th > 0 : vers l'avant du personnage).
const Models3D = (() => {
  const cache = new Map();
  const capsuleRad = (r, h) => (y) => {
    const yy = y < r ? r - y : y > h - r ? y - (h - r) : 0;
    return Math.sqrt(Math.max(16, r * r - yy * yy));
  };
  // rayon d'une superellipse (demi-axes a sur x, b sur z) dans la direction th
  const superRad = (a, b, e, th) => {
    const s = Math.abs(Math.sin(th)), c = Math.abs(Math.cos(th));
    return 1 / Math.pow(Math.pow(s / a, 2 / e) + Math.pow(c / b, 2 / e), e / 2);
  };
  const blobRad = (A, B, C, e, cy) => (y, th) => {
    const k = Math.max(0.02, 1 - Math.pow(Math.min(1, Math.abs((y - cy) / B)), 2 / e));
    const f = Math.pow(k, e / 2);
    return Math.max(4, superRad(A * f, C * f, e, th));
  };
  function lerpProf(pts, H, W) {
    return (y) => {
      const v = clamp(y / H, 0, 1);
      for (let i = 1; i < pts.length; i++) {
        if (v <= pts[i][0]) {
          const [v0, r0] = pts[i - 1], [v1, r1] = pts[i];
          return Math.max(4, lerp(r0, r1, (v - v0) / (v1 - v0 || 1)) * W / 2);
        }
      }
      return 4;
    };
  }
  const PILON = [[0, 0], [0.03, 0.55], [0.1, 0.82], [0.25, 0.98], [0.4, 1], [0.55, 0.93], [0.7, 0.72], [0.82, 0.46], [0.9, 0.27], [0.96, 0.18], [1, 0]];

  function build(c) {
    const Wd = c.bodyW, H = c.bodyH, col = c.colors;
    const parts = [];
    const add = (key, make, mt, m, ol = 1.7) => parts.push({ mesh: R3D.mesh(key, make), mat: mt, m: m || M4.I(), ol });
    const M = R3D.mat;
    let rad, faceT = 0.55, depth = Wd / 2, decalOut = 1.2;
    switch (c.painter) {
      case 'mett': case 'chipo': case 'merguez': {
        const r = Wd / 2;
        const o = {
          mett: { col2: '#fbe3d6', p: [30, 0.42, 0.2, 0.1], gloss: 36, spec: 0.6 },
          chipo: { col2: '#8a4a2e', p: [24, 0.14, 0.26, 0.07], gloss: 42, spec: 0.65 },
          merguez: { col2: '#e8793a', p: [26, 0.2, 0.3, 0.1], gloss: 46, spec: 0.7 },
        }[c.painter];
        add('body-' + c.id, () => Geo.capsule(r, H), M(col.body, Object.assign({ pat: 1 }, o)));
        add('ball', null, M(col.dark, { gloss: 20 }), M4.chain(M4.T(0, H + 1, 0), M4.S(r > 30 ? 8 : 6, 6, r > 30 ? 8 : 6)));
        if (c.painter === 'mett') {
          // ficelle du boucher
          add('tube', null, M('#e8d9b5', { spec: 0.05 }), M4.seg([-7, H + 3, 0], [7, H + 7, 1], 1.4), 0.8);
        }
        rad = capsuleRad(r, H); depth = r;
        faceT = c.painter === 'mett' ? 0.5 : 0.62;
        break;
      }
      case 'boeuf': {
        const A = Wd / 2, B = H / 2, C = 21;
        add('bone-shaft', () => Geo.lathe([[1, 0], [0.85, 0.5], [1, 1]], 14), M('#efe6d2', { gloss: 14, spec: 0.2 }),
          M4.seg([-Wd * 0.12, H * 0.68, -4], [-Wd * 0.42, H + 26, -4], 9));
        add('sphere', null, M('#efe6d2', { gloss: 14, spec: 0.2 }), M4.chain(M4.T(-Wd * 0.42 - 9, H + 32, -4), M4.S(11)));
        add('sphere', null, M('#efe6d2', { gloss: 14, spec: 0.2 }), M4.chain(M4.T(-Wd * 0.42 + 8, H + 37, -4), M4.S(11)));
        add('beef-fat', () => Geo.blob(A + 9, B + 7, C * 0.7, 0.62, 3, 3), M('#f1dcb4', { gloss: 18, spec: 0.3 }), M4.T(-2, B, -2));
        add('beef-meat', () => Geo.blob(A, B, C, 0.62, 3.5, 7),
          M(col.body, { pat: 2, col2: '#f4cdbd', p: [34, 0, 0, 0.12], gloss: 22, spec: 0.4 }), M4.T(0, B, 0));
        rad = blobRad(A, B, C, 0.62, B); depth = C; faceT = 0.22; decalOut = 3.5;
        break;
      }
      case 'brochette': {
        add('skewer', () => Geo.lathe([[3, 0], [3, 1], [0, 1.08]], 10), M('#c8a165', { pat: 4, gloss: 10, spec: 0.1 }),
          M4.chain(M4.T(0, -8, 0), M4.S(1, H + 46, 1)), 1.2);
        const chunks = [['onion', 20], ['beef', 28], ['pepper', 22], ['beef', 30], ['tomato', 22], ['beef', 28]];
        let y = 0;
        chunks.forEach(([t, hh], i) => {
          const cy = y + hh / 2;
          if (t === 'beef') {
            add('broch-beef-' + hh + '-' + i, () => Geo.blob(Wd / 2, hh / 2 - 0.5, 28, 0.4, 2.2, i * 5),
              M('#7b3f22', { pat: 2, col2: '#b07448', p: [22, 0, 0, 0.14], gloss: 18, spec: 0.3 }), M4.T(0, cy, 0));
          } else if (t === 'pepper') {
            add('broch-pepper', () => Geo.blob(Wd * 0.46, hh / 2 - 0.5, 25, 0.5, 1.5, 4),
              M('#43a047', { gloss: 70, spec: 0.85 }), M4.T(0, cy, 0));
          } else if (t === 'onion') {
            add('broch-onion', () => Geo.blob(Wd * 0.43, hh / 2 - 0.5, Wd * 0.43, 0.35, 0, 1),
              M('#f3e5f5', { pat: 5, col2: '#c39cc3', gloss: 50, spec: 0.5 }), M4.T(0, cy, 0));
          } else {
            add('sphere', null, M('#e53935', { gloss: 80, spec: 1 }), M4.chain(M4.T(0, cy, 0), M4.S(Wd * 0.46, hh / 2 + 2, Wd * 0.42)));
            add('ball', null, M('#2e7d32', { gloss: 20 }), M4.chain(M4.T(4, cy + hh / 2 + 1, 6), M4.S(6, 2, 6)), 0.8);
          }
          y += hh;
        });
        rad = (yy, th) => superRad(Wd / 2, 28, 0.45, th);
        depth = 28; faceT = 0.38; decalOut = 2.5;
        break;
      }
      case 'pilon': {
        rad = lerpProf(PILON, H, Wd);
        const prof = [];
        for (let i = 0; i <= 24; i++) { const y = (i / 24) * H; prof.push([i === 0 || i === 24 ? 0 : rad(y), y]); }
        add('bone-shaft', () => Geo.lathe([[1, 0], [0.85, 0.5], [1, 1]], 14), M('#f3ead7', { gloss: 14, spec: 0.2 }),
          M4.seg([0, H * 0.8, 0], [0, H + 26, 0], 9));
        add('sphere', null, M('#f3ead7', { gloss: 14, spec: 0.2 }), M4.chain(M4.T(-9, H + 31, 0), M4.S(11)));
        add('sphere', null, M('#f3ead7', { gloss: 14, spec: 0.2 }), M4.chain(M4.T(9, H + 31, 0), M4.S(11)));
        add('body-pilon', () => Geo.lathe(prof, 30, (v) => [v[0], v[1], v[2] * 0.92]),
          M(col.body, { pat: 6, col2: '#f6d58f', p: [30, 0.22, 0.18, 0.4], gloss: 34, spec: 0.55 }));
        depth = Wd * 0.46; faceT = 0.5; decalOut = 2;
        break;
      }
      case 'charbon': {
        const A = Wd / 2, B = H / 2, C = Wd * 0.4;
        add('coal-body', () => Geo.blob(A, B, C, 0.4, 5, 9, 32, 20),
          M(col.body, { pat: 3, p: [0, 0, 0, 0.6], gloss: 16, spec: 0.28, emitCol: [1.0, 0.42, 0.04] }), M4.T(0, B, 0));
        rad = blobRad(A, B, C, 0.4, B); depth = C; faceT = 0.36; decalOut = 5;
        break;
      }
    }

    // ------------------------- accessoires 3D ---------------------------
    if (c.accessory === 'tyrol') {
      const g = M4.chain(M4.T(-3, H - 7, 0), M4.RZ(0.14));
      add('hat-brim', () => Geo.blob(36, 3.5, 32, 0.8), M('#2e5d32', { gloss: 10, spec: 0.1 }), M4.mul(g, M4.T(0, 1, 0)));
      add('hat-crown', () => Geo.lathe([[0, 0], [22, 0], [21, 10], [18, 21], [12, 27], [6, 29], [0, 29.5]], 22, (v) => [v[0], v[1], v[2] * 0.9]),
        M('#3a7a3f', { gloss: 10, spec: 0.12 }), g);
      add('cyl', null, M('#c62828', { gloss: 30, spec: 0.3 }), M4.chain(g, M4.T(0, 2, 0), M4.S(21.6, 7, 19.6)), 1);
      add('sphere', null, M('#fff8e1', { spec: 0.1 }), M4.chain(g, M4.T(-17, 22, 10), M4.RZ(0.55), M4.S(3.5, 22, 1.6)), 1);
      add('sphere', null, M('#8d6e63', { spec: 0.1 }), M4.chain(g, M4.T(-11, 10, 12), M4.S(4)), 0.8);
    }

    // visage : surface, normales, position des yeux et décalcomanie
    const surf = (y, th, out = 0) => { const r = rad(y, th) + out; return [r * Math.sin(th), y, r * Math.cos(th)]; };
    function normalAt(y, th) {
      const e = 0.02, ey = 1;
      const a = surf(y, th + e), b = surf(y, th - e), u = surf(y + ey, th), d = surf(y - ey, th);
      const pt = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], py = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
      let n = [py[1] * pt[2] - py[2] * pt[1], py[2] * pt[0] - py[0] * pt[2], py[0] * pt[1] - py[1] * pt[0]];
      const p = surf(y, th);
      if (n[0] * p[0] + n[2] * p[2] < 0) n = n.map((v) => -v);
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      return [n[0] / l, n[1] / l, n[2] / l];
    }
    const speed = (y, th) => { const a = surf(y, th + 0.01), b = surf(y, th - 0.01); return Math.hypot(a[0] - b[0], a[2] - b[2]) / 0.02 || 1; };
    const fy = H * c.faceY;
    const eyes = [-11, 11].map((ex) => {
      const th = faceT + ex / speed(fy, faceT);
      const n = normalAt(fy, th);
      const s = surf(fy, th);
      return { pos: [s[0] + n[0] * 2.4, s[1], s[2] + n[2] * 2.4], n };
    });
    const decal = R3D.mesh('decal-' + c.id, () => Geo.grid(16, 16, (u, v) => {
      const du = (u - 0.5) * 64, dv = (v - 0.5) * 64;
      const y = fy - dv;
      const th = faceT + du / speed(y, faceT);
      return [surf(y, th, decalOut), normalAt(y, th)];
    }));
    let band = null;
    if (c.accessory === 'headband') {
      const by = fy + 20, R = rad(by, 0) + 1.5;
      band = { y: by, R };
      add('band-' + c.id, () => Geo.torus(R, 4.5, 30, 10), M('#1565c0', { gloss: 30, spec: 0.3 }), M4.T(0, by, 0), 1.2);
    }
    return { parts, eyes, decal, depth, band, H };
  }
  return {
    get(c) {
      let m = cache.get(c.id);
      if (!m) { m = build(c); cache.set(c.id, m); }
      return m;
    },
  };
})();

// ------------------------ Combattant en 3D ---------------------------------
const FIGHTER_BOX = { x0: -250, x1: 250, y0: -80, y1: 390 };
const EYE_MAT = () => R3D.mat('#ffffff', { gloss: 90, spec: 0.9 });
const PUPIL_MAT = () => R3D.mat('#140804', { gloss: 140, spec: 1.3 });

function faceTexture(c, expr, mouth) {
  const q = Math.round(clamp(mouth, 0, 1) * 4) / 4;
  const eyes3d = expr === 'normal' || expr === 'attack';
  return R3D.texture(`face|${c.id}|${expr}|${q}`, (g, size) => {
    g.translate(size / 2, size / 2);
    g.scale(size / 64, size / 64);
    if (c.accessory === 'moustache') ACCESSORIES.moustache(g, c, 0, 0, 0, 0);
    drawFace(g, c, 0, 0, expr, q, eyes3d);
    if (c.accessory === 'brow' && expr !== 'win' && expr !== 'dizzy') ACCESSORIES.brow(g, c, 0, 0, 0, 0);
  });
}

// cylindre + articulations entre trois points (épaule-coude-main, hanche-genou-pied)
function limb3D(list, a, b, c, r, mt) {
  list.push({ mesh: Mesh.tube(), m: M4.seg(a, b, r), mat: mt, ol: 1.2 });
  list.push({ mesh: Mesh.tube(), m: M4.seg(b, c, r), mat: mt, ol: 1.2 });
  list.push({ mesh: Mesh.ball(), m: M4.chain(M4.T(b[0], b[1], b[2]), M4.S(r)), mat: mt, ol: 1.2 });
}

// point milieu d'une courbe de Bézier quadratique
const bezMid = (a, ctl, b) => [0.25 * a[0] + 0.5 * ctl[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * ctl[1] + 0.25 * b[1]];

const NOFX = {};

function drawFighter3D(ctx, f, scale) {
  const c = f.def, P = computePose(f), col = c.colors, fx = f.fx || NOFX;
  if (fx.hide) return true;
  const T = ctx.getTransform();
  const res = clamp(Math.hypot(T.a, T.b) * scale, 0.18, 2.3);
  if (!R3D.begin(FIGHTER_BOX, res, {
    facing: f.facing, flash: f.flash > 0 ? 1 : 0, char: f.charred || 0, time: f.anim,
    sticky: f.sticky > 0 ? Math.min(1, f.sticky / 40) : 0, tint: fx.tint, outline: res > 0.3,
  })) return false;
  const model = Models3D.get(c);
  const M = R3D.mat;
  const L = c.legLen;
  const items = [];

  // ---- racine : transformations de fatalité puis de la pose ----
  let root = M4.I();
  const piv = fx.pivot || 0;
  if (fx.spinX || fx.spinY || fx.lay || fx.s || fx.sx || fx.sy) {
    const s = fx.s || 1;
    root = M4.chain(M4.T(0, piv, 0), M4.RX(fx.spinX || 0), M4.RY(fx.spinY || 0), M4.RZ(fx.lay || 0),
      M4.S(s * (fx.sx || 1), s * (fx.sy || 1), s * (fx.sz || fx.sx || 1)), M4.T(0, -piv, 0));
  }
  if (P.rot) root = M4.chain(root, M4.T(0, c.bodyW * 0.45 * Math.abs(Math.sin(P.rot)), 0), M4.RZ(-P.rot));
  root = M4.mul(root, M4.T(0, -P.bob, 0));

  // ---- jambes (repère des pieds) ----
  const hy = -P.hipY;
  const zl = Math.max(8, model.depth * 0.42);
  const limbM = M(col.limb, { gloss: 26, spec: 0.3 });
  const shoeM = M(col.shoe, { gloss: 50, spec: 0.55 });
  for (const [x0, foot, z] of [[-8, P.legB, -zl], [8, P.legF, zl]]) {
    const hip = [x0, -hy], ft = [x0 + foot[0], -hy + foot[1]];
    const knee = bezMid(hip, [(hip[0] + ft[0]) / 2 + 9, (hip[1] + ft[1]) / 2], ft);
    const a = [hip[0], hy, z], k = [knee[0], -knee[1], z + 2], b = [ft[0], -ft[1], z];
    limb3D(items, a, k, b, 5.2, limbM);
    items.push({ mesh: Mesh.sphere(), m: M4.chain(M4.T(b[0] + 6, b[1] + 3, z), M4.S(15, 8.5, 10)), mat: shoeM, ol: 1.4 });
  }

  // ---- corps (repère des hanches, penché, éventuellement en toupie) ----
  const bh = c.bodyH * P.squash * P.stretch, bw = c.bodyW * (1 + (1 - P.squash) * 0.35);
  let body = M4.chain(M4.T(0, hy, 0), M4.RZ(-P.lean));
  if (P.spin !== null) body = M4.mul(body, M4.RY(f.anim * 0.9));
  const sx = bw / c.bodyW, sy = bh / c.bodyH;
  const bodyS = M4.mul(body, M4.S(sx, sy, sx));
  for (const p of model.parts) items.push({ mesh: p.mesh, m: M4.mul(bodyS, p.m), mat: p.mat, ol: p.ol });

  // bandeau de Chipolata : les pans flottent derrière
  if (model.band) {
    const t = f.anim, by = model.band.y, R = model.band.R;
    const bandM = M('#1565c0', { gloss: 30, spec: 0.3 });
    for (let k = 0; k < 2; k++) {
      let p0 = [-R + 2, by, k ? -4 : 4];
      for (let s = 1; s <= 3; s++) {
        const p1 = [p0[0] - 11, by - 3 - s * (2 + k * 2) + Math.sin(t * 0.3 + k + s) * 4, p0[2] + (k ? -2 : 2)];
        items.push({ mesh: Mesh.tube(), m: M4.mul(bodyS, M4.seg(p0, p1, 3.2, 1.4)), mat: bandM, ol: 0.9 });
        items.push({ mesh: Mesh.ball(), m: M4.mul(bodyS, M4.chain(M4.T(p1[0], p1[1], p1[2]), M4.S(3.2, 3.2, 1.6))), mat: bandM, ol: 0 });
        p0 = p1;
      }
    }
  }

  // ---- yeux ----
  const boss = c.id === 'charbon';
  const eyes3d = P.expr === 'normal' || P.expr === 'attack';
  if (eyes3d) {
    const blink = !boss && (f.anim % 230) < 7 && f.state !== 'attack';
    for (const e of model.eyes) {
      const [x, y, z] = e.pos;
      if (boss) {
        items.push({ mesh: Mesh.sphere(), m: M4.mul(bodyS, M4.chain(M4.T(x, y, z), M4.S(7.5, 5, 4))),
          mat: M('#ffb74d', { emit: 1.1, emitCol: [1, 0.55, 0.15], spec: 0 }), ol: 1 });
        continue;
      }
      if (blink) {
        items.push({ mesh: Mesh.sphere(), m: M4.mul(bodyS, M4.chain(M4.T(x, y, z), M4.S(7.8, 2.2, 6))), mat: M(col.dark), ol: 1 });
        continue;
      }
      items.push({ mesh: Mesh.sphere(), m: M4.mul(bodyS, M4.chain(M4.T(x, y, z), M4.S(7.6, 9, 6.8))), mat: EYE_MAT(), ol: 1.1 });
      const dx = e.n[0] + 0.75, dz = e.n[2], l = Math.hypot(dx, dz) || 1;
      items.push({ mesh: Mesh.sphere(), m: M4.mul(bodyS, M4.chain(M4.T(x + (dx / l) * 5.2, y - 0.5, z + (dz / l) * 5.2), M4.S(4.3, 4.8, 3))), mat: PUPIL_MAT(), ol: 0 });
    }
  }
  const decal = { mesh: model.decal, m: bodyS, mat: M('#ffffff', { pat: 7, tex: faceTexture(c, P.expr, P.mouth) }), decal: true };

  // ---- bras (repère du corps, non étiré) ----
  const shY = bh * 0.55, shF = bw * 0.32, shB = -bw * 0.2;
  const za = model.depth * 0.62 + 3;
  const mittM = M(col.mitt, { gloss: 12, spec: 0.15 });
  for (const [sxp, arm, z, back] of [[shB, P.armB, -za, true], [shF, P.armF, za, false]]) {
    const s2 = [sxp, -shY], h2 = [sxp + arm[0], -shY + arm[1]];
    const ctl = [(s2[0] + h2[0]) / 2 - (h2[1] - s2[1]) * 0.12, (s2[1] + h2[1]) / 2 + 12 - Math.abs(h2[0] - s2[0]) * 0.05];
    const el = bezMid(s2, ctl, h2);
    const a = [s2[0], -s2[1], z], e = [el[0], -el[1], z + (back ? -3 : 3)], h = [h2[0], -h2[1], z + (back ? -2 : 4)];
    const tmp = [];
    limb3D(tmp, a, e, h, 4.6, limbM);
    tmp.push({ mesh: Mesh.sphere(), m: M4.chain(M4.T(h[0], h[1], h[2]), M4.S(11.5, 11, 10)), mat: mittM, ol: 1.4 });
    tmp.push({ mesh: Mesh.sphere(), m: M4.chain(M4.T(h[0] + 4, h[1] + 9, h[2] + 2), M4.S(5)), mat: mittM, ol: 1 });
    for (const it of tmp) { it.m = M4.mul(body, it.m); items.push(it); }
  }

  // ---- rendu (en tranches si la fatalité l'exige) ----
  const pieces = fx.slices ? sliceTransforms(f, fx.slices) : [{ m: null, clip: null }];
  for (const pc of pieces) {
    R3D.setRoot(pc.m ? M4.mul(pc.m, root) : root, pc.clip);
    for (const it of items) R3D.draw(it.mesh, it.m, it.mat, it.ol);
    R3D.draw(decal.mesh, decal.m, decal.mat, 0, true);
  }

  ctx.save();
  ctx.translate(f.x + (fx.dx || 0), f.y - (fx.lift || 0));
  ctx.scale(scale * f.facing, scale);
  R3D.blit(ctx);
  ctx.restore();
  if (!fx.slices && !fx.lay) drawFighterOverlay(ctx, f, P, scale);
  return true;
}

// découpe en rondelles : chaque tranche s'écarte et bascule pour montrer la coupe
function sliceTransforms(f, sl) {
  const n = sl.n, top = f.def.legLen + f.def.bodyH + 60, y0 = -12, h = (top - y0) / n, p = clamp(sl.prog, 0, 1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = y0 + i * h, b = a + h, cy = (a + b) / 2;
    const gap = Math.max(72, f.def.bodyW * 1.1);
    const ox = (i - (n - 1) / 2) * gap * p;
    const fall = (cy - h * 0.3) * Math.min(1, p * 1.3);
    const hop = Math.sin(clamp(p * 1.3, 0, 1) * Math.PI) * 40;
    const m = M4.chain(M4.T(ox, cy - fall + hop, 0), M4.RX(p * 0.75), M4.RZ((i % 2 ? 1 : -1) * p * 0.4), M4.T(0, -cy, 0));
    out.push({ m, clip: [a, b] });
  }
  return out;
}

// éléments restés en 2D (effets lumineux, pot de yaourt, étoiles)
function drawFighterOverlay(ctx, f, P, scale) {
  const c = f.def, m = f.move;
  const needPot = f.state === 'attack' && m && m.name === 'yogurt' && f.mf <= m.startup + 3;
  if (c.accessory !== 'flamecrown' && !needPot && f.state !== 'dizzy') return;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(scale * f.facing, scale);
  if (P.rot) { ctx.translate(0, -c.bodyW * 0.45 * Math.abs(Math.sin(P.rot))); ctx.rotate(P.rot); }
  ctx.translate(0, P.bob);
  ctx.translate(0, P.hipY);
  ctx.rotate(P.lean);
  const bh = c.bodyH * P.squash * P.stretch, bw = c.bodyW * (1 + (1 - P.squash) * 0.35);
  if (c.accessory === 'flamecrown') ACCESSORIES.flamecrown(ctx, c, bw, bh, 0, 0, f);
  if (needPot) {
    const crush = clamp((f.mf - m.startup * 0.45) / (m.startup * 0.55), 0, 1);
    drawYogurtPot(ctx, bw * 0.32 + P.armF[0] + 4, -bh * 0.55 + P.armF[1] + 2, 0.9, crush);
  }
  if (f.state === 'dizzy') {
    for (let i = 0; i < 3; i++) {
      const a = f.anim * 0.1 + i * 2.1;
      drawStar(ctx, Math.cos(a) * 30, -bh - 18 + Math.sin(a) * 8, 7, '#ffeb3b');
    }
  }
  ctx.restore();
}

// point d'entrée utilisé partout dans le jeu
function drawFighter(ctx, f, scale = 1) {
  if (R3D.ok) {
    try { if (drawFighter3D(ctx, f, scale)) return; } catch (e) { if (window.console) console.warn(e); }
  }
  drawFighter2D(ctx, f, scale);
}

// Vignette mise en cache (écran de sélection) : redessinée une image sur `every`
const FCache = new Map();
function drawFighterCached(ctx, f, key, every = 3) {
  const T = ctx.getTransform(), res = Math.min(2, Math.hypot(T.a, T.b));
  const W = 500, H = 470, w = Math.max(2, Math.ceil(W * res)), h = Math.max(2, Math.ceil(H * res));
  let e = FCache.get(key);
  if (!e) { e = { c: document.createElement('canvas'), t: -999, k: '' }; FCache.set(key, e); }
  const sig = f.state + '|' + Settings.data.gfx3d;
  if (e.c.width !== w || e.c.height !== h || globalT - e.t >= every || e.k !== sig) {
    if (e.c.width !== w || e.c.height !== h) { e.c.width = w; e.c.height = h; }
    const g = e.c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(res, 0, 0, res, 250 * res, 390 * res);
    const ox = f.x, oy = f.y;
    f.x = 0; f.y = 0;
    drawFighter(g, f);
    f.x = ox; f.y = oy;
    e.t = globalT; e.k = sig;
  }
  ctx.drawImage(e.c, f.x - 250, f.y - 390, W, H);
}

// ----------------------------- Projectiles ---------------------------------
const PROJ_BOX = { x0: -48, x1: 48, y0: -48, y1: 48 };
function drawProjectile(ctx, p) {
  if (!R3D.ok) { drawProjectile2D(ctx, p); return; }
  const dir = Math.sign(p.vx) || 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.kind === 'coal') {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    g.addColorStop(0, 'rgba(255,200,80,0.9)'); g.addColorStop(0.5, 'rgba(255,90,0,0.5)'); g.addColorStop(1, 'rgba(255,40,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
  } else if (p.kind === 'yogurt') {
    ctx.fillStyle = '#fffdf4';
    for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(-dir * (22 + k * 11), Math.sin(p.rot + k) * 5, 7 - k * 1.6, 0, Math.PI * 2); ctx.fill(); }
  }
  const T = ctx.getTransform();
  const res = clamp(Math.hypot(T.a, T.b), 0.2, 2.3);
  if (!R3D.begin(PROJ_BOX, res, { facing: 1, time: p.rot * 10 })) { ctx.restore(); drawProjectile2D(ctx, p); return; }
  const M = R3D.mat;
  if (p.kind === 'onion') {
    R3D.draw(R3D.mesh('onion-ring', () => Geo.torus(15, 5.5, 32, 12)), M4.chain(M4.RY(p.rot * 0.6), M4.RX(0.9 + Math.sin(p.rot) * 0.3)),
      M('#f3e5f5', { gloss: 60, spec: 0.6 }), 1.4);
  } else if (p.kind === 'pepper') {
    const r = M4.chain(M4.RZ(-p.rot * dir), M4.RY(p.rot * 0.5));
    R3D.draw(R3D.mesh('pepper', () => Geo.blob(16, 14, 14, 0.7, 1.5, 2)), r, M('#e53935', { gloss: 80, spec: 1 }), 1.4);
    R3D.draw(Mesh.tube(), M4.mul(r, M4.seg([0, 12, 0], [4, 22, 0], 3)), M('#2e7d32', { gloss: 20 }), 1);
  } else if (p.kind === 'coal') {
    R3D.draw(R3D.mesh('coal-proj', () => Geo.blob(15, 13, 13, 0.5, 2.5, 5)), M4.chain(M4.RZ(p.rot), M4.RY(p.rot * 0.7)),
      M('#2a2422', { pat: 3, p: [0, 0, 0, 0.5], gloss: 16, spec: 0.3, emitCol: [1, 0.5, 0.05] }), 1.4);
  } else if (p.kind === 'yogurt') {
    R3D.draw(R3D.mesh('yogurt-blob', () => Geo.blob(25, 20, 18, 1, 6, 11)), M4.chain(M4.RZ(p.rot * 0.3), M4.S(1 + Math.sin(p.rot) * 0.08, 1, 1)),
      M('#fffaf0', { gloss: 70, spec: 0.9 }), 1.3);
  }
  ctx.scale(dir, 1);
  R3D.blit(ctx);
  ctx.restore();
}

// -------------------- Accessoires de fatalité (props) ----------------------
// pr : { kind, x, y (point d'ancrage au sol ou bas de l'objet), s, rot, a (opacité) }
const PROPS3D = {
  // pain à hot-dog (moitié du bas / du haut)
  bunBottom: {
    box: { x0: -170, x1: 170, y0: -20, y1: 80 },
    draw(M, pr) {
      R3D.draw(R3D.mesh('bun-bottom', () => Geo.lathe([[0, 0], [70, 1], [115, 8], [132, 22], [134, 30], [130, 34], [0, 34]], 36, (v) => [v[0], v[1], v[2] * 0.42])),
        M4.I(), M('#c77a32', { pat: 8, col2: '#f6e2b5', p: [1, 0, 0, 0], gloss: 20, spec: 0.25 }), 1.8);
    },
  },
  bunTop: {
    box: { x0: -170, x1: 170, y0: -20, y1: 100 },
    draw(M, pr) {
      R3D.draw(R3D.mesh('bun-top', () => Geo.lathe([[0, 0], [128, 0], [134, 8], [124, 28], [96, 44], [52, 54], [0, 57]], 36, (v) => [v[0], v[1], v[2] * 0.42])),
        M4.RZ(pr.rot || 0), M('#c77a32', { pat: 8, col2: '#f6e2b5', p: [-1, 0, 0, 0], gloss: 30, spec: 0.35 }), 1.8);
    },
  },
  // attendrisseur à viande géant
  mallet: {
    box: { x0: -90, x1: 90, y0: -10, y1: 330 },
    draw(M, pr) {
      const r = M4.RZ(pr.rot || 0);
      R3D.draw(Mesh.cyl(), M4.mul(r, M4.chain(M4.T(0, 60, 0), M4.S(10, 250, 10))), M('#8d5a2b', { pat: 4, gloss: 14, spec: 0.15 }), 1.6);
      R3D.draw(R3D.mesh('mallet-head', () => Geo.blob(70, 32, 46, 0.3)), M4.mul(r, M4.T(0, 34, 0)), M('#b0bec5', { pat: 9, gloss: 70, spec: 1.1 }), 2);
      for (let i = -2; i <= 2; i++) {
        for (let j = -1; j <= 1; j++) {
          R3D.draw(R3D.mesh('stud', () => Geo.lathe([[0, 0], [7, 8], [8, 9], [0, 9]], 8)),
            M4.mul(r, M4.T(i * 24, -5, j * 26)), M('#90a4ae', { gloss: 60, spec: 1 }), 0.8);
        }
      }
    },
  },
  // cure-dent à cocktail avec son frou-frou
  toothpick: {
    box: { x0: -50, x1: 50, y0: -10, y1: 280 },
    draw(M, pr) {
      R3D.draw(R3D.mesh('pick', () => Geo.lathe([[0, 0], [3.5, 18], [3.5, 200], [0, 206]], 10)), M4.RZ(pr.rot || 0), M('#e8c88f', { pat: 4, gloss: 10, spec: 0.1 }), 1.2);
      const cols = ['#e53935', '#43a047', '#fdd835', '#1e88e5'];
      for (let i = 0; i < 4; i++) {
        R3D.draw(R3D.mesh('frill', () => Geo.lathe([[3, 0], [14, 8], [16, 12], [3, 14]], 18, (v, a) => [v[0] * (1 + 0.15 * Math.sin(a * 9)), v[1], v[2] * (1 + 0.15 * Math.sin(a * 9))])),
          M4.chain(M4.RZ(pr.rot || 0), M4.T(0, 196 + i * 9, 0), M4.RY(i)), M(cols[i], { gloss: 40, spec: 0.5 }), 1);
      }
    },
  },
  // tournebroche
  spit: {
    box: { x0: -240, x1: 240, y0: -10, y1: 220 },
    draw(M, pr) {
      const h = pr.h || 130;
      const metal = M('#9e9e9e', { pat: 9, gloss: 80, spec: 1.2 });
      R3D.draw(Mesh.cyl(), M4.seg([-225, h, 0], [225, h, 0], 5), metal, 1.4);
      for (const sx of [-1, 1]) {
        R3D.draw(Mesh.cyl(), M4.seg([sx * 200, 0, -30], [sx * 205, h + 6, 0], 4.5), metal, 1.2);
        R3D.draw(Mesh.cyl(), M4.seg([sx * 200, 0, 30], [sx * 205, h + 6, 0], 4.5), metal, 1.2);
      }
      R3D.draw(Mesh.cyl(), M4.chain(M4.T(225, h, 0), M4.RZ(pr.crank || 0), M4.seg([0, 0, 0], [0, 26, 0], 3.5)), metal, 1);
    },
  },
  // flacon de moutarde géant, tête en bas
  mustard: {
    box: { x0: -80, x1: 80, y0: -10, y1: 260 },
    draw(M, pr) {
      const sq = 1 + (pr.squeeze || 0) * 0.15;
      const r = M4.chain(M4.RZ(pr.rot || 0), M4.T(0, 250, 0), M4.RX(Math.PI), M4.S(sq, 1, sq));
      R3D.draw(R3D.mesh('mustard-body', () => Geo.lathe([[0, 0], [34, 2], [40, 14], [40, 150], [34, 170], [18, 182], [14, 186], [0, 188]], 28)),
        r, M('#fbc02d', { gloss: 70, spec: 0.8 }), 1.8);
      R3D.draw(R3D.mesh('mustard-cap', () => Geo.lathe([[14, 0], [14, 14], [8, 40], [2, 62], [0, 64]], 18)),
        M4.mul(r, M4.T(0, 184, 0)), M('#d32f2f', { gloss: 60, spec: 0.7 }), 1.4);
      R3D.draw(R3D.mesh('mustard-label', () => Geo.lathe([[41, 0], [41, 60]], 28)), M4.mul(r, M4.T(0, 50, 0)), M('#fff3e0', { gloss: 30, spec: 0.3 }), 0);
    },
  },
  // pot de yaourt géant (renversé)
  pot: {
    box: { x0: -150, x1: 150, y0: -10, y1: 330 },
    draw(M, pr) {
      // renversé : l'ouverture en bas, le fond en haut
      const r = M4.chain(M4.RZ(pr.rot || 0), M4.S(1, pr.sy || 1, 1), M4.T(0, 300, 0), M4.RX(Math.PI));
      R3D.draw(R3D.mesh('pot-body', () => Geo.lathe([[0, 300], [128, 300], [128, 296], [112, 6], [104, 0], [0, 0]], 36)),
        r, M('#fafafa', { gloss: 60, spec: 0.6 }), 2);
      R3D.draw(R3D.mesh('pot-band', () => Geo.lathe([[121, 0], [127.5, 110]], 36)), M4.mul(r, M4.T(0, 150, 0)), M('#1e88e5', { gloss: 50, spec: 0.5 }), 0);
      R3D.draw(R3D.mesh('pot-rim', () => Geo.torus(127, 5, 36, 8)), M4.mul(r, M4.T(0, 298, 0)), M('#eceff1', { gloss: 60, spec: 0.6 }), 1.2);
    },
  },
};

function drawProp(ctx, pr) {
  const def = PROPS3D[pr.kind];
  if (!def) return;
  const T = ctx.getTransform();
  const s = pr.s || 1;
  const res = clamp(Math.hypot(T.a, T.b) * s, 0.2, 2.2);
  ctx.save();
  ctx.translate(pr.x, pr.y);
  if (pr.a !== undefined) ctx.globalAlpha = clamp(pr.a, 0, 1);
  if (R3D.ok && R3D.begin(def.box, res, { facing: 1, time: globalT })) {
    def.draw(R3D.mat, pr);
    ctx.scale(s, s);
    R3D.blit(ctx);
  } else {
    // repli 2D très simple
    const b = def.box;
    ctx.scale(s, s);
    ctx.fillStyle = { bunBottom: '#c77a32', bunTop: '#d08a40', mallet: '#90a4ae', toothpick: '#e8c88f', spit: '#9e9e9e', mustard: '#fbc02d', pot: '#fafafa' }[pr.kind];
    roundRectPath(ctx, b.x0 * 0.8, -b.y1 * 0.9, (b.x1 - b.x0) * 0.8, b.y1 * 0.85, 20);
    ctx.fill();
  }
  ctx.restore();
}
