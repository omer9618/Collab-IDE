/**
 * @fileoverview GPU WebGL Volumetric Galaxy Collision Canvas (GalaxyCanvas.jsx).
 *
 * Renders two colliding logarithmic spiral galaxies, a sweeping sapphire-violet
 * tidal bridge, an Event Horizon gravitational eclipse, and up to 28,000 pinpoint
 * optical micro-stars with ACES filmic tone mapping and cinema micro-grain.
 *
 * Supports two modes:
 * - "scroll": full 5-act interactive scroll choreography (driven via mutable ref for 0 React re-renders)
 * - "eclipse": calm ambient glowing gravitational ring for the Auth Gateway
 *
 * @module components/GalaxyCanvas
 */

import React, { useEffect, useRef } from 'react';

const BG_VS = `
  attribute vec2 aPos;
  void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const BG_FS = `
  precision highp float;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  uniform float uEclipseMode;

  mat2 rot(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
  }

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = m * p * 2.04 + vec2(3.1, 7.4);
      a *= 0.50;
    }
    return v;
  }

  vec3 evalGalaxy(vec2 uv, vec2 center, float tilt, vec2 aspect, float spin, float scale) {
    vec2 q = rot(tilt) * ((uv - center) / scale) / aspect;
    float r = length(q) + 0.0001;
    float a = atan(q.y, q.x);

    float n1 = fbm(q * 3.6 + vec2(spin * 0.14, -spin * 0.10));
    float n2 = fbm(q * 7.2 + vec2(n1 * 1.8) - vec2(spin * 0.18));

    float sp = a + 3.45 * log(r + 0.055) - spin;
    float armMain = pow(max(0.0001, 0.5 + 0.5 * cos(2.0 * sp + (n1 - 0.5) * 1.85)), 3.6);
    float armSilk = pow(max(0.0001, 0.5 + 0.5 * cos(2.0 * sp + 0.35 + (n2 - 0.5) * 2.4)), 5.0);
    float dustCut = smoothstep(0.20, 0.78, n2);

    float core = exp(-r * r * 84.0) * 1.68 + exp(-r * 13.5) * 0.48;
    float disk = exp(-r * 3.05) * (0.07 + 1.18 * armMain + 0.56 * armSilk) * (0.58 + 0.52 * dustCut);
    float halo = exp(-r * 1.72) * (0.14 + 0.76 * armMain) * (0.45 + 0.55 * n1);
    return vec3(core, disk, halo);
  }

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
    uv += uMouse * 0.034;

    float s = mix(uScroll, 0.76, uEclipseMode);
    float t = uTime;

    float bridgeT = smoothstep(0.12, 0.36, s) * (1.0 - smoothstep(0.64, 0.84, s)) * (1.0 - uEclipseMode);
    float vortexT = mix(smoothstep(0.62, 0.85, s), 1.0, uEclipseMode);
    float portalT = smoothstep(0.80, 0.98, s) * (1.0 - uEclipseMode);

    // Frame galaxy cleanly to the right during left-aligned Acts II-III so editorial copy sits on calm space
    float shiftX = smoothstep(0.15, 0.32, s) * (1.0 - smoothstep(0.64, 0.80, s)) * 0.30 * (1.0 - uEclipseMode);
    float cy = mix(0.0, 0.22, portalT);

    float sepX;
    float sepY;
    if (s < 0.25) {
      float k = smoothstep(0.0, 0.25, s);
      sepX = mix(0.44, 0.09, k);
      sepY = mix(0.04, -0.015, k);
    } else if (s < 0.62) {
      float k = smoothstep(0.25, 0.62, s);
      sepX = mix(0.09, 0.35, k);
      sepY = mix(-0.015, 0.03, k);
    } else {
      float k = smoothstep(0.62, 0.84, s);
      sepX = mix(0.35, 0.0, k);
      sepY = mix(0.03, 0.0, k);
    }

    vec2 origin = vec2(shiftX, cy);
    vec2 cA = origin + vec2(-sepX,  sepY);
    vec2 cB = origin + vec2( sepX, -sepY);

    float drift = 0.010 * (1.0 - vortexT);
    cA += vec2(cos(t * 0.38), sin(t * 0.38)) * drift;
    cB -= vec2(cos(t * 0.38), sin(t * 0.38)) * drift;

    vec3 gA = vec3(0.0);
    vec3 gB = vec3(0.0);
    if (uEclipseMode < 0.99 && vortexT < 0.98) {
      float gScale = mix(0.64, 0.53, bridgeT) * (1.0 - 0.56 * vortexT);
      gA = evalGalaxy(uv, cA, -0.18 + 0.14 * bridgeT, vec2(1.08, 0.30),  t * 0.48, gScale);
      gB = evalGalaxy(uv, cB,  0.58 - 0.26 * bridgeT, vec2(0.42, 0.96), -t * 0.42, gScale * 0.92);
    }

    float bCore = 0.0;
    float bHalo = 0.0;
    if (bridgeT > 0.004) {
      vec2 ab = cB - cA;
      float abLen = max(length(ab), 0.14);
      vec2 dir = ab / abLen;
      vec2 nrm = vec2(-dir.y, dir.x);
      vec2 rel = uv - cA;
      float along = dot(rel, dir) / abLen;
      float perp = dot(rel, nrm);

      float sCurve = sin((along - 0.5) * 3.75) * (0.105 * abLen + 0.030);
      float nFlow = fbm(vec2(along * 4.8 - t * 0.22, perp * 8.0 + t * 0.05));
      float nSilk = fbm(vec2(along * 11.0 + t * 0.28, perp * 16.0));

      float dCurve = abs(perp - sCurve - (nFlow - 0.5) * 0.042);
      float env = smoothstep(-0.55, 0.04, along) * (1.0 - smoothstep(0.96, 1.55, along));
      float wCore = mix(0.011, 0.030, abs(along - 0.5) * 1.25);

      float kC = dCurve / wCore;
      float kH = dCurve / (wCore * 3.8);
      bCore = exp(-(kC * kC)) * env * (0.50 + 0.85 * nSilk) * bridgeT;
      bHalo = exp(-(kH * kH)) * env * (0.32 + 0.68 * nFlow) * bridgeT;

      // Delicate outer tidal plume
      float arcUp = 0.135 * sin(along * 3.14159) + (nFlow - 0.5) * 0.04;
      float dUp = abs(perp - arcUp) / 0.055;
      float upEnv = smoothstep(-0.18, 0.18, along) * (1.0 - smoothstep(0.82, 1.18, along));
      bHalo += exp(-(dUp * dUp)) * upEnv * (0.35 + 0.65 * nFlow) * 0.65 * bridgeT;
    }

    float rCore = 0.0;
    float rHalo = 0.0;
    float eclipseMask = 1.0;
    if (vortexT > 0.004) {
      vec2 vc = uv - origin;
      float vr = length(vc);
      float va = atan(vc.y, vc.x);
      float vn1 = fbm(vec2(cos(va) * 2.5 + t * 0.22, sin(va) * 2.5 - t * 0.16) + vc * 3.4);
      float vn2 = fbm(rot(t * 0.20) * vc * 6.0 + vec2(vn1 * 1.4));

      float targetR = mix(0.26, 0.32, portalT) + (vn1 - 0.5) * 0.025;
      float dr = abs(vr - targetR);
      float k1 = dr / 0.022;
      float k2 = dr / 0.125;
      rCore = exp(-(k1 * k1)) * (0.65 + 0.85 * vn2) * vortexT;
      rHalo = exp(-(k2 * k2)) * (0.35 + 0.65 * vn1) * vortexT;

      eclipseMask = mix(1.0, smoothstep(targetR * 0.62, targetR * 0.96, vr), vortexT * 0.92);
    }

    // Event Horizon Palette
    vec3 spaceBg = vec3(0.006, 0.006, 0.018);
    vec3 colHot  = vec3(0.92, 0.97, 1.00);
    vec3 colViol = vec3(0.48, 0.30, 1.00);
    vec3 colCyan = vec3(0.14, 0.68, 0.98);
    vec3 colDeep = vec3(0.16, 0.08, 0.42);

    float cores = (gA.x + gB.x) * (1.0 - 0.78 * vortexT);
    float ds = (s - 0.25) / 0.075;
    float impact = exp(-(ds * ds)) * exp(-dot(uv - origin, uv - origin) * 38.0) * 0.72 * (1.0 - uEclipseMode);

    vec3 col = spaceBg;
    col += colDeep * ((gA.z + gB.z) * (1.0 - 0.60 * vortexT) + bHalo * 0.55);
    col += colCyan * (gB.y * 0.58 + (gA.z + gB.z) * 0.54 * (1.0 - 0.6 * vortexT) + bHalo * 0.75 + rHalo * 0.92);
    col += colViol * ((gA.y * 1.15 + gB.y * 0.68) * (1.0 - 0.65 * vortexT) + bCore * 1.30 + rCore * 1.25);
    col += colHot  * (cores * 1.08 + bCore * 0.42 + rCore * 0.46 + impact);

    col = mix(spaceBg, col, eclipseMask);

    float vig = 1.0 - dot(uv * vec2(0.56, 0.86), uv * vec2(0.56, 0.86)) * 0.52;
    col *= clamp(vig, 0.22, 1.0);
    col = aces(col * 1.10);
    col += (hash(gl_FragCoord.xy + fract(t) * 97.0) - 0.5) * 0.015;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VS = `
  precision highp float;
  attribute vec4 aSeed;
  attribute vec2 aExtra;

  uniform vec2 uRes;
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uMouse;
  uniform float uDpr;
  uniform float uEclipseMode;

  varying vec3 vColor;
  varying float vAlpha;

  mat2 rot(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float r = aSeed.x;
    float baseA = aSeed.y;
    float gal = aSeed.z;
    float rnd = aSeed.w;
    float zJit = aExtra.x;
    float st = aExtra.y;

    float s = mix(uScroll, 0.76, uEclipseMode);
    float t = uTime;

    float bridgeT = smoothstep(0.12, 0.36, s) * (1.0 - smoothstep(0.64, 0.84, s)) * (1.0 - uEclipseMode);
    float vortexT = mix(smoothstep(0.62, 0.85, s), 1.0, uEclipseMode);
    float portalT = smoothstep(0.80, 0.98, s) * (1.0 - uEclipseMode);
    float shiftX = smoothstep(0.15, 0.32, s) * (1.0 - smoothstep(0.64, 0.80, s)) * 0.30 * (1.0 - uEclipseMode);
    float cy = mix(0.0, 0.22, portalT);

    float sepX;
    float sepY;
    if (s < 0.25) {
      float k = smoothstep(0.0, 0.25, s);
      sepX = mix(0.44, 0.09, k);
      sepY = mix(0.04, -0.015, k);
    } else if (s < 0.62) {
      float k = smoothstep(0.25, 0.62, s);
      sepX = mix(0.09, 0.35, k);
      sepY = mix(-0.015, 0.03, k);
    } else {
      float k = smoothstep(0.62, 0.84, s);
      sepX = mix(0.35, 0.0, k);
      sepY = mix(0.03, 0.0, k);
    }

    vec2 origin = vec2(shiftX, cy);
    vec2 cA = origin + vec2(-sepX,  sepY);
    vec2 cB = origin + vec2( sepX, -sepY);

    float isA = 1.0 - gal;
    vec2 center = mix(cB, cA, isA);
    float gScale = mix(0.64, 0.53, bridgeT) * (1.0 - 0.56 * vortexT);
    float spin = (isA > 0.5 ? 1.0 : -0.88) * t * 0.38 * (1.3 - 0.6 * r);

    float ang = baseA + 3.45 * log(r + 0.055) - spin;
    vec2 local = vec2(cos(ang), sin(ang)) * (r * gScale * 0.62);
    local *= isA > 0.5 ? vec2(1.08, 0.30) : vec2(0.42, 0.96);
    local = rot(-(isA > 0.5 ? (-0.18 + 0.14 * bridgeT) : (0.58 - 0.26 * bridgeT))) * local;

    vec2 pos = center + local + vec2(0.0, zJit * 0.018 * (1.0 - r * 0.4));

    if (bridgeT > 0.005 && r > 0.32) {
      float pull = smoothstep(0.32, 0.92, r) * bridgeT * 0.88;
      vec2 ab = cB - cA;
      float abLen = max(length(ab), 0.14);
      vec2 dir = ab / abLen;
      vec2 nrm = vec2(-dir.y, dir.x);
      float along = mix(-0.42, 1.42, st);
      float sCurve = sin((along - 0.5) * 3.75) * (0.105 * abLen + 0.030);
      pos = mix(pos, cA + dir * (along * abLen) + nrm * (sCurve + zJit * 0.030), pull);
    }

    if (vortexT > 0.005) {
      float ringR = mix(0.26, 0.32, portalT) + (r - 0.45) * mix(0.15, 0.10, portalT);
      float vAng = baseA * 1.4 + t * (0.30 + 0.24 * (1.0 - r)) + gal * 3.14159;
      pos = mix(pos, origin + vec2(cos(vAng), sin(vAng)) * ringR, vortexT);
    }

    // 14% distant pinpoint starfield
    float isBg = step(0.86, rnd);
    pos = mix(pos, vec2((fract(rnd * 97.3) - 0.5) * 2.4, (fract(st * 53.7) - 0.5) * 1.35), isBg);
    pos -= uMouse * mix(0.034, 0.009, isBg);

    gl_Position = vec4((pos * min(uRes.x, uRes.y)) / (0.5 * uRes), 0.0, 1.0);
    gl_PointSize = mix(1.0 + pow(max(0.0001, 1.0 - r), 2.4) * 1.9 + fract(rnd * 19.0) * 0.55, 1.15, isBg) * uDpr;

    vec3 c = mix(
      vec3(0.96, 0.98, 1.0),
      mix(vec3(0.72, 0.58, 1.0), vec3(0.32, 0.86, 1.0), gal * 0.72 + r * 0.35),
      smoothstep(0.03, 0.52, r)
    );
    vColor = mix(c, vec3(0.84, 0.90, 1.0), isBg);
    vAlpha = mix((0.20 + 0.48 * (1.0 - r)) * (0.82 + 0.18 * sin(t * 2.0 + rnd * 45.0)), 0.32, isBg);
  }
`;

const STAR_FS = `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float g = exp(-r2 * 24.0);
    gl_FragColor = vec4(vColor * g, vAlpha * g);
  }
`;

export default function GalaxyCanvas({
  mode = 'scroll',
  scrollProgressRef,
  paused = false,
  className = '',
}) {
  const canvasRef = useRef(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });

    if (!gl) return;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const makeProgram = (vsSrc, fsSrc) => {
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return prog;
    };

    const bgProg = makeProgram(BG_VS, BG_FS);
    const starProg = makeProgram(STAR_VS, STAR_FS);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const isCompact = window.innerWidth < 768 || mode === 'eclipse';
    const starCount = isCompact ? 14000 : 26000;
    const seedData = new Float32Array(starCount * 4);
    const extraData = new Float32Array(starCount * 2);

    let rng = 918273;
    const nextR = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    for (let i = 0; i < starCount; i++) {
      const gal = i < starCount / 2 ? 0 : 1;
      const arm = i % 2;
      const r = Math.pow(nextR(), 1.6);
      const spread = (nextR() + nextR() - 1) * (0.34 + r * 0.45);
      seedData[i * 4 + 0] = r;
      seedData[i * 4 + 1] = arm * Math.PI + spread;
      seedData[i * 4 + 2] = gal;
      seedData[i * 4 + 3] = nextR();
      extraData[i * 2 + 0] = nextR() + nextR() - 1;
      extraData[i * 2 + 1] = nextR();
    }

    const seedBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
    gl.bufferData(gl.ARRAY_BUFFER, seedData, gl.STATIC_DRAW);

    const extraBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, extraBuf);
    gl.bufferData(gl.ARRAY_BUFFER, extraData, gl.STATIC_DRAW);

    const bLoc = {
      aPos: gl.getAttribLocation(bgProg, 'aPos'),
      uRes: gl.getUniformLocation(bgProg, 'uRes'),
      uTime: gl.getUniformLocation(bgProg, 'uTime'),
      uScroll: gl.getUniformLocation(bgProg, 'uScroll'),
      uMouse: gl.getUniformLocation(bgProg, 'uMouse'),
      uEclipseMode: gl.getUniformLocation(bgProg, 'uEclipseMode'),
    };

    const sLoc = {
      aSeed: gl.getAttribLocation(starProg, 'aSeed'),
      aExtra: gl.getAttribLocation(starProg, 'aExtra'),
      uRes: gl.getUniformLocation(starProg, 'uRes'),
      uTime: gl.getUniformLocation(starProg, 'uTime'),
      uScroll: gl.getUniformLocation(starProg, 'uScroll'),
      uMouse: gl.getUniformLocation(starProg, 'uMouse'),
      uDpr: gl.getUniformLocation(starProg, 'uDpr'),
      uEclipseMode: gl.getUniformLocation(starProg, 'uEclipseMode'),
    };

    let dpr = 1;
    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.floor(w * dpr));
      const nextH = Math.max(1, Math.floor(h * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const handlePointerMove = (e) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    const handlePointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas.parentElement);
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    resize();

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let smoothScroll = scrollProgressRef?.current ?? 0;
    const eclipseVal = mode === 'eclipse' ? 1.0 : 0.0;

    const frame = (ts) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const targetScroll = scrollProgressRef ? scrollProgressRef.current : 0;
      if (!pausedRef.current) {
        elapsed += dt;
        smoothScroll += (targetScroll - smoothScroll) * 0.085;
      } else {
        smoothScroll = targetScroll;
      }

      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(bLoc.aPos);
      gl.vertexAttribPointer(bLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(bLoc.uRes, canvas.width, canvas.height);
      gl.uniform1f(bLoc.uTime, elapsed);
      gl.uniform1f(bLoc.uScroll, smoothScroll);
      gl.uniform2f(bLoc.uMouse, pointer.x, pointer.y);
      gl.uniform1f(bLoc.uEclipseMode, eclipseVal);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disableVertexAttribArray(bLoc.aPos);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(starProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, seedBuf);
      gl.enableVertexAttribArray(sLoc.aSeed);
      gl.vertexAttribPointer(sLoc.aSeed, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, extraBuf);
      gl.enableVertexAttribArray(sLoc.aExtra);
      gl.vertexAttribPointer(sLoc.aExtra, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(sLoc.uRes, canvas.width, canvas.height);
      gl.uniform1f(sLoc.uTime, elapsed);
      gl.uniform1f(sLoc.uScroll, smoothScroll);
      gl.uniform2f(sLoc.uMouse, pointer.x, pointer.y);
      gl.uniform1f(sLoc.uDpr, dpr);
      gl.uniform1f(sLoc.uEclipseMode, eclipseVal);
      gl.drawArrays(gl.POINTS, 0, starCount);
      gl.disableVertexAttribArray(sLoc.aSeed);
      gl.disableVertexAttribArray(sLoc.aExtra);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(seedBuf);
      gl.deleteBuffer(extraBuf);
      gl.deleteProgram(bgProg);
      gl.deleteProgram(starProg);
    };
  }, [mode, scrollProgressRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full h-full ${className}`}
    />
  );
}
