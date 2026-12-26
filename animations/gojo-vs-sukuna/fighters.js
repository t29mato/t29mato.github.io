// The cast: skinned meshes baked by _scripts/gojo/bake.mjs, an analytic two-bone
// IK rig, an anime-style material (two-step light, rim, ink line) and faces
// painted on canvas. Original stylised figures; no traced artwork.
import * as THREE from '../lib/three.module.min.js';
const { min, max, sin, cos, sqrt, PI, abs, exp } = Math;
const V3 = (a = [0, 0, 0]) => new THREE.Vector3(a[0], a[1], a[2]);
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

export async function loadCast(url) {
  const res = await fetch(url); if (!res.ok) throw Error('fighters ' + res.status);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n, geos = {};
  for (const e of head.parts) {
    const P = new Uint16Array(buf, base + e.p, e.n * 4), Q = new Int8Array(buf, base + e.q, e.n * 4), pos = new Float32Array(e.n * 3), nor = new Float32Array(e.n * 3), at = new Float32Array(e.n * 2);
    for (let i = 0; i < e.n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = e.lo[k] + P[i * 4 + k] / 65535 * (e.hi[k] - e.lo[k]); nor[i * 3 + k] = Q[i * 4 + k] / 127; } at[i * 2] = Q[i * 4 + 3]; at[i * 2 + 1] = P[i * 4 + 3] / 65535; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aM', new THREE.BufferAttribute(at, 2));
    // indices are stored as differences, which is what makes the file compress
    const D = new Int32Array(buf, base + e.i, e.count), id = new Uint32Array(e.count); let a = 0; for (let i = 0; i < e.count; i++) id[i] = a += D[i];
    g.setIndex(new THREE.BufferAttribute(id, 1));
    if (e.w !== undefined) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, base + e.ix, e.n * 4).slice(), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + e.w, e.n * 4).slice(), 4, true)); }
    geos[e.name] = g;
  }
  return { J: head.J, geos };
}

/* ---------- shared light: one key, one rim from each side, plus whatever is exploding ---------- */
export const light = {
  uKey: { value: new THREE.Vector3(.45, .75, .5).normalize() }, uKeyC: { value: new THREE.Color(.92, .95, 1.1) }, uAmb: { value: new THREE.Color(.34, .36, .62) },
  uRimL: { value: new THREE.Color(.25, .55, 1.6) }, uRimR: { value: new THREE.Color(1.6, .3, .45) }, uFxP: { value: new THREE.Vector3(0, 1, 0) }, uFxC: { value: new THREE.Color(0, 0, 0) },
  uFogC: { value: new THREE.Color(.05, .05, .14) }, uFogD: { value: .006 }, uPx: { value: 1 / 800 }, uFlat: { value: 0 }, uFlatC: { value: new THREE.Color(0, 0, 0) }
};
const VS = `
#include <common>
#include <skinning_pars_vertex>
attribute vec2 aM;varying vec3 vN,vW,vR,vRN;varying vec2 vM;varying float vD;
#ifdef INK
uniform float uPx,uInk;
#endif
void main(){vM=aM;vR=position;vRN=normal;
#include <beginnormal_vertex>
#ifdef FACE
objectNormal=normalize(mix(objectNormal,normalize(position-vec3(0.,1.685,-.05)),.72*smoothstep(-.02,.05,position.z)*smoothstep(1.6,1.65,position.y)));
#endif
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vN=normalize(mat3(modelMatrix)*objectNormal);vec4 w=modelMatrix*vec4(transformed,1.);
#ifdef INK
float d0=-(viewMatrix*w).z;w.xyz+=vN*clamp(d0*uPx*uInk,.0009,.05*length(modelMatrix[0].xyz));
#endif
vW=w.xyz;vec4 v=viewMatrix*w;vD=-v.z;gl_Position=projectionMatrix*v;
#ifdef INK
gl_Position.z+=.00015*gl_Position.w;
#endif
}`;
const FS = `
#include <common>
uniform vec3 uKey,uKeyC,uAmb,uRimL,uRimR,uFxP,uFxC,uFogC,uFlatC;uniform float uFogD,uFlat;
uniform vec3 uCol[5],uSh[5];uniform float uKind,uGlow,uCut;uniform sampler2D uFace;uniform vec3 uAura;uniform mat3 uHeadI;
varying vec3 vN,vW,vR,vRN;varying vec2 vM;varying float vD;
float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mix(mix(h2(i.xy+i.z*17.),h2(i.xy+vec2(1.,0.)+i.z*17.),f.x),mix(h2(i.xy+vec2(0.,1.)+i.z*17.),h2(i.xy+1.+i.z*17.),f.x),f.y);i.z+=1.;float b=mix(mix(h2(i.xy+i.z*17.),h2(i.xy+vec2(1.,0.)+i.z*17.),f.x),mix(h2(i.xy+vec2(0.,1.)+i.z*17.),h2(i.xy+1.+i.z*17.),f.x),f.y);return mix(a,b,f.z);}
float ln(float d,float w){float a=fwidth(d)+1e-6;return 1.-smoothstep(w,w+a*1.4,abs(d));}
void main(){
  #ifdef INK
  vec3 c=uCol[0];float fg=1.-exp(-vD*uFogD);c=mix(c,uFogC,fg);c=mix(c,uFlatC,uFlat);gl_FragColor=vec4(c,1.);
  #else
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW);int m=int(vM.x+.5);vec3 base=uCol[m],sh=uSh[m];float gloss=0.,soft=.035;vec3 add=vec3(0.);
  float ax=abs(vR.x);
  if(uKind<.5){ // dark uniform: seams, placket, pocket piping, wet sheen
    if(m==1){float k=max(ln(vR.x-.012,.0012)*step(0.,vR.z)*step(.93,vR.y),ln(vR.y-.93,.0014));k=max(k,ln(vR.y-1.335-(ax-.09)*.12,.001)*step(.045,ax)*step(ax,.125)*step(.05,vR.z));base=mix(base,sh*.55,k*.8);gloss=.5;
      for(int i=0;i<5;i++){float d=length(vec2(vR.x+.004,vR.y-1.45+float(i)*.1));if(vR.z>0.&&d<.009){base=vec3(.75,.62,.32);sh=vec3(.32,.22,.16);gloss=1.;}}}
    if(m==3)gloss=.9;}
  else if(uKind<1.5){ // white kimono with dark bands
    if(m==3&&vR.y>.3)m=1;if(m!=3&&vR.y>.99&&ax<.24){float vy=max((1.545-vR.y)/.3,0.),iv=.088*(1.-vy)+.004-ax;m=1;if(vR.y>1.13&&vR.z>-.03&&ax<.2){if(vR.y>1.245&&iv>.002&&vR.z>-.02)m=0;else if(abs(iv+.0185)<.0205)m=4;}if(abs(vR.y-1.068)<.071)m=4;base=uCol[m];sh=uSh[m];
      if(m==4&&vR.y<1.2){float k=ln(vR.y-1.068,.004);base=mix(base,vec3(.62,.16,.14),k);}}
    else if(m!=3){m=vR.y<1.?2:1;base=uCol[m];sh=uSh[m];}
    if(m==0){float s=1.;float y=vR.y,k=0.;k=max(k,ln(ax-.05-.02*sin((y-1.3)*18.),.0045)*step(1.27,y)*step(y,1.47));k=max(k,ln(y-1.475+ax*.35,.0045)*step(ax,.11));k=max(k,ln(ax-.012,.004)*step(1.28,y)*step(y,1.4));base=mix(base,vec3(.045,.03,.05),k*step(0.,vR.z));sh=mix(sh,vec3(.02,.012,.03),k*step(0.,vR.z));}
    gloss=.12;}
  else if(uKind<2.5){ // giant: chalk skin, hemp
    float g=ns(vR*26.);if(m==0){base*=.9+.16*g;}else{base*=.72+.5*step(.5,fract(vR.y*34.+ns(vR*vec3(30.,4.,30.))*1.4));}gloss=.2;}
  else if(uKind<3.5){ // face: features are painted on, everything else is skin
    vec2 q=vec2(vR.x/.176+.5,(vR.y-1.615)/.176);if(vRN.z>.02&&vR.z>.0&&q.y>0.&&q.y<1.){vec4 t=texture2D(uFace,q);float k=t.a*smoothstep(.02,.16,vRN.z);vec3 tc=t.rgb;float lum=smoothstep(.0,.03,vR.z);base=mix(base,tc,k*lum);sh=mix(sh,tc*vec3(.66,.66,.86),k*lum);add+=tc*k*uGlow*smoothstep(.35,.8,tc.b-tc.r*.35)*lum;}
    soft=.05;}
  else if(uKind<4.5){ // hair: root shadow, light tips, a broken ring of light
    float tip=vM.y;base=mix(uCol[1],uCol[0],smoothstep(.0,.55,tip+.25*ns(vR*60.)));sh=mix(uSh[1],uSh[0],smoothstep(0.,.8,tip));
    vec3 H=normalize(uKey+V);float ring=dot(N,H);base+=uCol[2]*smoothstep(.78,.95,ring+.16*(ns(vec3(vR.xz*70.,1.))-.5))*.22;}
  float occ=1.;if(uKind>2.5&&uKind<3.5)occ=mix(.0,1.,smoothstep(1.585,1.64,vR.y+vR.z*.25));
  float wob=(ns(vR*11.)-.5)*.10;
  float d=dot(N,uKey)+wob;float lit=smoothstep(.04-soft,.04+soft,d)*occ,mid=smoothstep(-.5,-.42,d);
  vec3 c=mix(sh*uAmb*mix(.72,1.,mid)*1.65,base*uKeyC,lit);
  float hl=smoothstep(.9,.93,dot(N,normalize(uKey+V))+wob*.3)*gloss;c+=uKeyC*hl*.22*(.35+base);
  // rims follow the silhouette, brightest facing away from the camera's own side
  float f=1.-max(dot(N,V),0.);vec3 R=normalize(cross(V,vec3(0.,1.,0.)));float side=dot(N,R);if(uKind>.5&&uKind<1.5&&(m==0||m==4))f*=.8;float rim=smoothstep(.56,.68,f+wob*.4);
  c+=(uRimR*smoothstep(.12,.4,side)+uRimL*smoothstep(-.12,-.4,side))*rim*(.35+.65*smoothstep(-.6,.5,N.y+.4))*(.32+base*.9);
  vec3 L=uFxP-vW;float r2=dot(L,L);L*=inversesqrt(r2);float fx=smoothstep(-.05,.12,dot(N,L)+wob)*1./(1.+r2*.05);c+=uFxC*fx*(base*.85+.07);
  c+=uAura*smoothstep(.35,.95,f)+add;
  float fg=1.-exp(-vD*uFogD);c=mix(c,uFogC,fg);c=mix(c,uFlatC,uFlat);
  gl_FragColor=vec4(c,1.);
  #endif
}`;
const col = a => a.map(h => new THREE.Color(h));
function material(kind, cols, shades, extra = {}) {
  const pad = (a, n = 5) => { a = col(a); while (a.length < n) a.push(a.at(-1).clone()); return a; };
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...light, uCol: { value: pad(cols) }, uSh: { value: pad(shades) }, uKind: { value: kind }, uGlow: { value: 0 }, uCut: { value: 0 }, uFace: { value: null }, uAura: { value: new THREE.Color(0, 0, 0) }, ...extra } });
}
const ink = (c, w = 1.6) => new THREE.ShaderMaterial({ defines: { INK: 1 }, side: THREE.BackSide, vertexShader: VS, fragmentShader: FS, uniforms: { ...light, uCol: { value: col([c, c, c, c, c]) }, uSh: { value: col([c, c, c, c, c]) }, uKind: { value: 0 }, uInk: { value: w }, uAura: { value: new THREE.Color() }, uFace: { value: null }, uGlow: { value: 0 }, uCut: { value: 0 } } });

/* ---------- faces ---------- */
// Canvas covers 17.6 cm square, x -8.8..8.8, y 1.615..1.791 (up). Units below are millimetres from the centre line.
function paintFace(who, ex) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), k = N / 176; g.setTransform(k, 0, 0, -k, N / 2, N); g.lineCap = g.lineJoin = 'round'; const Y = y => y - 1615; // y in mm above ground
  const G = who === 'gojo', { open = 1, look = [0, 0], mouth = 'line', brow = 0, lid = 0 } = ex, line = G ? '#2b2130' : '#1d0d12';
  const path = (pts, close) => { g.beginPath(); g.moveTo(pts[0][0], Y(pts[0][1])); for (let i = 1; i < pts.length; i++) { const p = pts[i]; p.length === 2 ? g.lineTo(p[0], Y(p[1])) : p.length === 4 ? g.quadraticCurveTo(p[0], Y(p[1]), p[2], Y(p[3])) : g.bezierCurveTo(p[0], Y(p[1]), p[2], Y(p[3]), p[4], Y(p[5])); } close && g.closePath(); };
  for (const s of [1, -1]) {
    g.save(); g.scale(s, 1);
    const cx = 31, cy = 1712, w = G ? 18.4 : 17, h = (G ? 12 : 9) * open, up = cy + h, dn = cy - h * (G ? .72 : .62), tilt = G ? 1.6 : 3.2;
    const eye = () => path([[cx - w, cy - 2.2 - (G ? 0 : 1.6)], [cx - w * .7, up - 1 - lid, cx + w * .1, up + 1 - lid, cx + w, cy + tilt], [cx + w * .75, dn + 1.4, cx - w * .1, dn - .8, cx - w, cy - 2.2 - (G ? 0 : 1.6)]], true);
    if (open > .12) {
      g.save(); eye(); g.fillStyle = G ? '#eef3ff' : '#f3e6e2'; g.fill(); g.clip();
      g.fillStyle = 'rgba(70,72,130,.42)'; g.fillRect(cx - 20, Y(cy + h * .28), 40, 14); // lash shadow
      const ix = cx - 1.5 + look[0] * s, iy = cy + .7 + look[1], r = G ? 11 : 8.4; const gr = g.createRadialGradient(ix, Y(iy) - 2, .6, ix, Y(iy), r);
      if (G) { gr.addColorStop(0, '#f4fdff'); gr.addColorStop(.32, '#9be8ff'); gr.addColorStop(.62, '#2fa4f5'); gr.addColorStop(.9, '#1450b8'); gr.addColorStop(1, '#0b2566'); } else { gr.addColorStop(0, '#ff9a6a'); gr.addColorStop(.4, '#ea2a2a'); gr.addColorStop(.86, '#7c0716'); gr.addColorStop(1, '#2a0208'); }
      g.fillStyle = gr; g.beginPath(); g.ellipse(ix, Y(iy), r * .94, r, 0, 0, 7); g.fill();
      if (G) { g.strokeStyle = 'rgba(235,252,255,.85)'; g.lineWidth = .55; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + .2, a0 = 2.9 + (i % 3) * .7, a1 = 5.4 + ((i * 7) % 5) * .5; g.beginPath(); g.moveTo(ix + cos(a) * a0, Y(iy) + sin(a) * a0); g.lineTo(ix + cos(a) * a1, Y(iy) + sin(a) * a1); g.stroke(); } g.fillStyle = '#0c2f7a'; g.beginPath(); g.arc(ix, Y(iy), 2.1, 0, 7); g.fill(); }
      else { g.strokeStyle = '#26030a'; g.lineWidth = 1; g.beginPath(); g.arc(ix, Y(iy), r * .6, 0, 7); g.stroke(); g.fillStyle = '#16020a'; g.beginPath(); g.ellipse(ix, Y(iy), 1.5, 3, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(10,14,50,.38)'; g.fillRect(cx - 20, Y(up - 2.6 - lid), 40, 9); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ix - 2.9 * s, Y(iy + 3.1), 1.9, 1.5, .4, 0, 7); g.fill(); g.beginPath(); g.arc(ix + 2.6 * s, Y(iy - 3), .85, 0, 7); g.fill();
      g.restore();
      // upper lash as a tapering shape, with a flick
      path([[cx - w - 1.6, cy - 3.2 - (G ? 0 : 1.8)], [cx - w * .75, up - .2 - lid, cx + w * .1, up + 3.5 - lid, cx + w + 4.6, cy + tilt + 2.6], [cx + w * .6, up - .6 - lid, cx - w * .3, up + .1 - lid, cx - w - 1.6, cy - 3.2 - (G ? 0 : 1.8)]], true); g.fillStyle = line; g.fill();
      if (G) { g.strokeStyle = '#f6f8ff'; g.lineWidth = 1.25; for (const [a, b, d] of [[.25, 4.6, 3.6], [.5, 5.4, 4.2], [.75, 6.4, 3.9], [.98, 6, 2.2]]) { const x = cx - w + 2 * w * a, y = lerp(up - lid, cy + tilt, Math.pow(a, 3)) + 1; g.beginPath(); g.moveTo(x, Y(y)); g.quadraticCurveTo(x + b * .4, Y(y + d * .5), x + b, Y(y + d)); g.stroke(); } }
      g.strokeStyle = line; g.lineWidth = .8; path([[cx + w * .85, cy - .8], [cx + w * .5, dn + .4, cx - w * .1, dn - 1]]); g.stroke();
      g.lineWidth = .7; g.strokeStyle = G ? 'rgba(120,70,80,.75)' : 'rgba(110,40,40,.8)'; path([[cx - w * .7, up + 2.4 - lid * .4], [cx, up + 5.6 - lid * .4, cx + w * .95, cy + tilt + 6.6]]); g.stroke();
    } else { g.strokeStyle = line; g.lineWidth = 2; path([[cx - w, cy - 1], [cx, cy - 5.4, cx + w + 2, cy + 1.4]]); g.stroke(); }
    // brow
    const by = 1729 + (G ? 1 : -1.4); path([[cx - w - 1 + (G ? 0 : -2), by - 1 - brow * 4.6], [cx - w * .2, by + 4.2 - brow, cx + w + 4, by + 2.4 + brow * 1.5], [cx + w * .1, by + 7 - brow * .6, cx - w - 1, by + 3 - brow * 4.4]], true); g.fillStyle = G ? '#dfe5f4' : '#5b2527'; g.fill(); g.strokeStyle = G ? 'rgba(80,80,120,.65)' : 'rgba(40,10,20,.6)'; g.lineWidth = .5; g.stroke();
    if (!G) { // markings and the second, smaller eye
      g.fillStyle = '#170b12'; path([[cx - 17, 1702], [cx - 4, 1696, cx + 10, 1699.5], [cx - 3, 1693.5, cx - 17, 1702]], true); g.fill();
      path([[cx + 5, 1690], [cx + 24, 1691, cx + 36, 1702], [cx + 24, 1686, cx + 5, 1690]], true); g.fill(); path([[cx + 9, 1680], [cx + 22, 1679, cx + 33, 1688], [cx + 20, 1675.5, cx + 9, 1680]], true); g.fill();
      path([[2, 1752], [5, 1748, 8, 1757], [16, 1760, 25, 1752], [17, 1764.5, 7, 1762], [4, 1764, 0, 1768], [0, 1752]], true); g.fill(); path([[30, 1750], [38, 1748, 47, 1741], [40, 1753, 30, 1750]], true); g.fill();
      path([[cx - 9, 1695.6], [cx - 2, 1698.6, cx + 5, 1697], [cx - 1, 1693, cx - 9, 1695.6]], true); g.fillStyle = '#d42a2a'; g.fill(); g.fillStyle = '#14020a'; g.beginPath(); g.arc(cx - 1.8, Y(1696), .95, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(120,60,64,.7)'; g.lineWidth = .7; path([[2.6, 1683.4], [4.6, 1682, 7, 1684.6]]); g.stroke();
    g.restore();
  }
  g.strokeStyle = 'rgba(140,76,76,.55)'; g.lineWidth = .8; path([[3.4, 1701], [5, 1692, 4.4, 1687.6]]); g.stroke();
  // chin markings
  if (!G) { g.fillStyle = '#170b12'; for (const s of [1, -1]) { g.save(); g.scale(s, 1); path([[4, 1642], [7, 1634, 5, 1626], [9.5, 1634, 7.6, 1643]], true); g.fill(); g.restore(); } }
  const M = 1656.4;
  if (mouth === 'line') { g.strokeStyle = '#5a2a34'; g.lineWidth = 1.2; path([[-9, M + .3], [0, M - 1.2, 10, M + 1.2]]); g.stroke(); }
  if (mouth === 'smirk') { g.strokeStyle = '#4a1c26'; g.lineWidth = 1.5; path([[-9, M - .4], [2, M - 2.8, 15, M + 4.4]]); g.stroke(); g.lineWidth = .8; path([[14, M + 6], [17, M + 4.6, 16.4, M + 1.6]]); g.stroke(); }
  if (mouth === 'grin' || mouth === 'shout') { const o = mouth === 'shout' ? 13 : 7.5, w = mouth === 'shout' ? 12.5 : 18; path([[-w, M + 2.6], [0, M + (mouth === 'shout' ? 3.6 : -1.4), w, M + 3.6], [w * .7, M - o, -w * .6, M - o, -w, M + 2.6]], true); g.fillStyle = '#4a0f1c'; g.fill(); g.save(); g.clip(); g.fillStyle = '#fbf6f2'; g.fillRect(-w, Y(M + 5), w * 2, 0); path([[-w, M + 5], [w, M + 5], [w, M - .6], [0, M - 3.6, -w, M - .6]], true); g.fill(); if (mouth === 'grin') { path([[-w, M - 12], [w, M - 12], [w, M - 5], [0, M - 6.4, -w, M - 5]], true); g.fill(); g.strokeStyle = 'rgba(70,30,50,.5)'; g.lineWidth = .4; for (let x = -15; x < 16; x += 3.6) { g.beginPath(); g.moveTo(x, Y(M + 5)); g.lineTo(x * .95, Y(M - 9)); g.stroke(); } } else { g.fillStyle = '#c4555e'; g.beginPath(); g.ellipse(0, Y(M - 11), 8, 4, 0, 0, 7); g.fill(); } g.restore(); g.strokeStyle = '#3a1018'; g.lineWidth = 1.1; path([[-w, M + 2.6], [0, M + (mouth === 'shout' ? 3.6 : -1.4), w, M + 3.6], [w * .7, M - o, -w * .6, M - o, -w, M + 2.6]], true); g.stroke(); }
  g.strokeStyle = 'rgba(130,70,70,.5)'; g.lineWidth = .8; path([[-5, M - 7.4 - (mouth === 'shout' ? 8 : 0)], [0, M - 8.4 - (mouth === 'shout' ? 8 : 0), 5, M - 7.4 - (mouth === 'shout' ? 8 : 0)]]); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const EXP = {
  gojo: { calm: { open: .82, lid: 1.2 }, stare: { open: 1.12, brow: .25 }, smile: { open: .86, mouth: 'smirk', lid: 1 }, fierce: { open: 1, brow: .9, mouth: 'grin' }, shout: { open: 1.1, brow: .9, mouth: 'shout' }, shut: { open: 0 } },
  sukuna: { calm: { open: .8, lid: .6, mouth: 'smirk' }, stare: { open: 1.05, brow: .5 }, smile: { open: .9, mouth: 'grin', brow: .5 }, fierce: { open: 1.2, brow: 1, mouth: 'grin' }, shout: { open: 1.2, brow: 1, mouth: 'shout' }, shut: { open: 0, mouth: 'smirk' } }
};

/* ---------- rig ---------- */
const Q = () => new THREE.Quaternion(), _a = V3(), _b = V3(), _c = V3(), _m = new THREE.Matrix4();
const basis = (x, y) => { const X = x.clone().normalize(), Z = X.clone().cross(y).normalize(), Y = Z.clone().cross(X); return Q().setFromRotationMatrix(_m.makeBasis(X, Y, Z)); }; // x exact, y as near as possible
const eul = (r, o = 'YXZ') => Q().setFromEuler(new THREE.Euler(r[0], r[1], r[2], o));
// Pose: h hips offset, hr hips [pitch,yaw,roll], sp spine, ch chest, hd head; L/R hand targets in body space
// (origin on the ground between the feet, facing +z, +x is the figure's left), le/re elbow poles, lb/rb where the
// back of the hand points, lf/rf finger direction (optional), l/r feet [x,y,z,yaw,pitch], lk/rk knee poles, lh/rh hand shapes.
export const STAND = { h: [0, -.02, 0], hr: [0, 0, 0], sp: [0, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0], L: [.3, .93, .06], R: [-.3, .93, .06], le: [.5, 1.2, -.5], re: [-.5, 1.2, -.5], lb: [1, .1, .1], rb: [-1, .1, .1], lf: [0, 0, 0], rf: [0, 0, 0], l: [.13, 0, .02, .25, 0], r: [-.13, 0, -.02, -.25, 0], lk: [.35, .5, 1], rk: [-.35, .5, 1], lh: 'relax', rh: 'relax' };
export function mixPose(a, b, u) { const o = {}; for (const k in STAND) { const x = a[k] ?? STAND[k], y = b[k] ?? STAND[k]; o[k] = typeof x === 'string' ? (u < .5 ? x : y) : x.map((v, i) => v + (y[i] - v) * u); } return o; }

export class Fighter {
  constructor(cast, who, { scale = 1 } = {}) {
    const { J, geos } = cast, G = who === 'gojo', S = who === 'sukuna'; this.who = who; this.J = J; this.root = new THREE.Group(); this.scale = scale;
    const at = [J.hips, J.spine, J.chest, J.neck, J.head, J.sh[0], J.sh[1], J.el[0], J.el[1], J.hj[0], J.hj[1], J.kn[0], J.kn[1], J.an[0], J.an[1], J.el[0], J.el[1], J.hips], par = [-1, 0, 1, 2, 3, 2, 2, 5, 6, 0, 0, 9, 10, 11, 12, 7, 8, 0];
    const bones = this.bones = at.map(() => new THREE.Bone()); at.forEach((p, i) => { const q = par[i] < 0 ? [0, 0, 0] : at[par[i]]; bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (par[i] >= 0) bones[par[i]].add(bones[i]); }); this.at = at; this.par = par;
    const pal = G ? { skin: ['#ffe9dc', '#c08fa6'], top: ['#262c4a', '#10122a'], bot: ['#1f2440', '#0d0f24'], shoe: ['#1a1b28', '#0a0a14'], trim: ['#39406a', '#15183a'], ink: '#07081a' } : S ? { skin: ['#fbd3b6', '#a5667a'], top: ['#f3efe9', '#8f86b0'], bot: ['#ece7e2', '#847ba8'], shoe: ['#efe9df', '#8a80a4'], trim: ['#2a2035', '#120d1e'], ink: '#12060f' } : { skin: ['#e9e6e0', '#7d7a9c'], top: ['#e9e6e0', '#7d7a9c'], bot: ['#e9e6e0', '#7d7a9c'], shoe: ['#e9e6e0', '#7d7a9c'], trim: ['#7a5a3a', '#33233a'], ink: '#14101f' };
    const L = k => ['skin', 'top', 'bot', 'shoe', 'trim'].map(n => pal[n][k]); this.mats = []; const mat = (...a) => { const m = material(...a); this.mats.push(m); return m; };
    this.root.add(bones[0]); this.root.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones), body = geos[S ? 'sukuna' : G ? 'gojo' : 'giant'], bm = this.bodyMat = mat(G ? 0 : S ? 1 : 2, L(0), L(1)), im = this.ink = ink(pal.ink, 1.7);
    this.root.scale.setScalar(scale);
    for (const m of [bm, im]) { const k = new THREE.SkinnedMesh(body, m); k.frustumCulled = false; k.bind(skel, new THREE.Matrix4()); k.renderOrder = m === im ? 1 : 0; this.root.add(k); if (m === bm) this.body = k; }
    const rigid = (geo, m, bone, off, line = im) => { const g = new THREE.Group(); g.position.set(-off[0], -off[1], -off[2]); for (const q of [m, line]) if (q) { const k = new THREE.Mesh(geo, q); k.frustumCulled = false; g.add(k); } bones[bone].add(g); return g; };
    this.faces = {}; if (G || S) for (const e in EXP[who]) this.faces[e] = paintFace(who, EXP[who][e]);
    this.faceMat = mat(G || S ? 3 : 2, L(0), L(1)); if (G || S) this.faceMat.defines = { FACE: 1 }; this.faceMat.uniforms.uFace.value = this.faces.calm || null; if (G) this.faceMat.uniforms.uGlow.value = .9;
    rigid(geos[who + '.head'] || geos['giant.head'], this.faceMat, 4, J.head);
    if (G) this.hair = mat(4, ['#fbfcff', '#c3cbe6', '#ffffff'], ['#8d93c8', '#565c98']); if (S) this.hair = mat(4, ['#f3a08e', '#a8525e', '#ffd2bd'], ['#94485f', '#4a1f3c']);
    if (this.hair) rigid(geos[who + '.hair'], this.hair, 4, J.head);
    this.hand = [0, 1].map(k => { const g = new THREE.Group(), m = this.handMat ||= mat(G || S ? 5 : 2, L(0), L(1)); g.position.set(J.wr[k][0] - J.el[k][0], J.wr[k][1] - J.el[k][1], J.wr[k][2] - J.el[k][2]); g.shapes = {}; for (const s of ['relax', 'fist', 'open', 'sign']) { const q = new THREE.Group(); for (const n of [m, im]) { const e = new THREE.Mesh(geos[`hand.${s}.${1 - k}`], n); e.frustumCulled = false; q.add(e); } q.visible = false; q.scale.setScalar(G || S ? 1 : 1.12); g.add(q); g.shapes[s] = q; } bones[7 + k].add(g); return g; });
    if (!G && !S) this.extras(im, mat);
    this.wq = at.map(Q); this.wp = at.map(p => V3(p)); this.tipW = [V3(), V3()]; this.set({ pose: STAND });
  }
  // the giant's wheel and arm blade
  extras(im, mat) {
    const m = mat(5, ['#d8b25a'], ['#5a3a52']), w = this.wheel = new THREE.Group(), add = (g, x = 0, y = 0, r = 0) => { const n = g.attributes.position.count; g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); for (const q of [m, im]) { const e = new THREE.Mesh(g, q); e.position.set(x, y, 0); e.rotation.z = r; e.frustumCulled = false; w.add(e); } };
    add(new THREE.TorusGeometry(.3, .024, 12, 72)); add(new THREE.TorusGeometry(.225, .008, 8, 60)); add(new THREE.TorusGeometry(.06, .02, 10, 32)); for (let i = 0; i < 8; i++) { const a = i * PI / 4; add(new THREE.CylinderGeometry(.011, .015, .26, 10), cos(a) * .18, sin(a) * .18, a - PI / 2); add(new THREE.SphereGeometry(.036, 14, 10), cos(a) * .395, sin(a) * .395, 0); add(new THREE.CylinderGeometry(.012, .012, .09, 8), cos(a) * .345, sin(a) * .345, a - PI / 2); }
    w.position.set(0, .5, -.06); w.rotation.x = -.5 + PI / 2 * .0; this.bones[4].add(w);
    const s = new THREE.Shape(); s.moveTo(-.05, .05); s.lineTo(.62, .035); s.quadraticCurveTo(.86, .02, .98, -.05); s.quadraticCurveTo(.8, -.055, .6, -.05); s.lineTo(-.05, -.05); const bg = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelSize: .014, bevelThickness: .008, bevelSegments: 2 }); bg.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(bg.attributes.position.count * 2), 2)); const sm = mat(5, ['#dfe6f5'], ['#5c628f']); this.blade = new THREE.Group(); for (const q of [sm, im]) { const e = new THREE.Mesh(bg, q); e.frustumCulled = false; this.blade.add(e); } this.blade.position.set(.02, 0, .04); this.blade.rotation.x = PI / 2; this.hand[1].add(this.blade);
  }
  // Everything is solved in body space, then written to the bones as local rotations.
  set({ pose, pos = [0, 0, 0], yaw = 0, pitch = 0, roll = 0, face, sway = [0, 0, 0], t = 0, breath = 1 }) {
    const P = { ...STAND, ...pose }, J = this.J, at = this.at, W = this.wq, X = this.wp, br = sin(t * 1.9 + (this.who === 'gojo' ? 0 : 1.7)) * .012 * breath;
    this.root.position.set(...pos); this.root.rotation.set(pitch, yaw, roll, 'YXZ');
    const rel = (i, p) => X[i].copy(V3(at[i])).sub(_a.fromArray(at[p])).applyQuaternion(W[p]).add(X[p]);
    X[0].set(at[0][0] + P.h[0], at[0][1] + P.h[1] + br * .35, at[0][2] + P.h[2]); W[0].copy(eul(P.hr)); rel(1, 0); W[1].copy(W[0]).multiply(eul([P.sp[0] + br * .6, P.sp[1], P.sp[2]])); rel(2, 1); W[2].copy(W[1]).multiply(eul([P.ch[0] - br, P.ch[1], P.ch[2]])); rel(3, 2); W[3].copy(W[2]).multiply(eul([P.hd[0] * .35, P.hd[1] * .4, P.hd[2] * .4])); rel(4, 3); W[4].copy(W[2]).multiply(eul([P.hd[0], P.hd[1], P.hd[2]]));
    const limb = (a, b, e, target, pole, par, bend) => { // bend: rest direction the joint points toward
      rel(a, par); const A = X[a], l1 = _a.fromArray(at[b]).distanceTo(_b.fromArray(at[a])), l2 = _a.fromArray(e).distanceTo(_b.fromArray(at[b])); const d = V3(target).sub(A), L = clamp(d.length(), abs(l1 - l2) + .02, (l1 + l2) * .9995); d.normalize(); const pv = V3(pole).sub(A); pv.addScaledVector(d, -pv.dot(d)); if (pv.lengthSq() < 1e-5) pv.set(0, 0, 1); pv.normalize(); const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = sqrt(1 - ca * ca), u = d.clone().multiplyScalar(ca).addScaledVector(pv, sa), K = A.clone().addScaledVector(u, l1), E = A.clone().addScaledVector(d, L), v = E.clone().sub(K).normalize();
      const r1 = V3(at[b]).sub(_b.fromArray(at[a])).normalize(), r2 = V3(e).sub(_b.fromArray(at[b])).normalize(), rn = V3(bend); W[a].copy(basis(u, pv)).multiply(basis(r1, rn).invert()); W[b].copy(basis(v, pv)).multiply(basis(r2, rn).invert()); X[b].copy(K); return [E, v];
    };
    const arm = (k, T, pole, back, fing, shape) => {
      const [E, v] = limb(5 + k, 7 + k, J.wr[k], T, pole, 2, [0, 0, -1]); const f = V3(fing).lengthSq() > .01 ? V3(fing).normalize() : v, bk = V3(back), z = bk.addScaledVector(f, -bk.dot(f)).normalize(), y = z.clone().cross(f), H = Q().setFromRotationMatrix(_m.makeBasis(f, y, z)); if (k === 0) { /* left hand mesh is mirrored: its index finger lies on -y */ }
      this.hand[k].quaternion.copy(W[7 + k]).invert().multiply(H); for (const s in this.hand[k].shapes) this.hand[k].shapes[s].visible = s === shape; this.tipW[k].copy(E).addScaledVector(f, .12);
      // sleeve hangs from the forearm and lags behind it
      W[15 + k].copy(W[7 + k]); X[15 + k].copy(X[7 + k]); const s = k ? -1 : 1, rf = V3(J.wr[k]).sub(_b.fromArray(J.el[k])).normalize(), rd = V3([-s * .55, -.83, -.06]); rd.addScaledVector(rf, -rd.dot(rf)).normalize(); const g = V3([-sway[0] * 1.2, -1, -sway[2] * 1.2]).applyQuaternion(_q.copy(this.root.quaternion).invert()); g.addScaledVector(v, -g.dot(v)); const gl = g.length(); if (gl > .05) { g.normalize(); const rest = rd.clone().applyQuaternion(W[7 + k]); g.lerp(rest, clamp(1 - gl) * .7 + .12).normalize(); W[15 + k].copy(basis(v, g)).multiply(basis(rf, rd).invert()); }
    };
    arm(0, P.L, P.le, P.lb, P.lf, P.lh); arm(1, P.R, P.re, P.rb, P.rf, P.rh);
    const leg = (k, F, pole) => { const s = k ? -1 : 1, fq = eul([F[4], F[3], 0]), ank = V3([0, .09, 0]).applyQuaternion(eul([F[4] * .0, F[3], 0])).add(_a.set(F[0], F[1] + max(0, sin(F[4])) * .13, F[2])); limb(9 + k, 11 + k, at[13 + k], ank.toArray(), pole, 0, [0, 0, 1]); X[13 + k].copy(ank); W[13 + k].copy(fq).multiply(eul([0, -.1 * s, 0])); };
    leg(0, P.l, P.lk); leg(1, P.r, P.rk);
    W[17].copy(W[0]).slerp(_q.identity(), .6).multiply(eul([-sway[2] * .3, 0, sway[0] * .3]));
    const inv = Q(); for (let i = 0; i < 18; i++) { const b = this.bones[i], p = this.par[i]; if (p < 0) { b.quaternion.copy(W[i]); b.position.copy(X[i]); } else { b.quaternion.copy(inv.copy(W[p]).invert()).multiply(W[i]); } }
    if (face && this.faces[face]) this.faceMat.uniforms.uFace.value = this.faces[face];
    this.root.updateMatrixWorld(true);
  }
  aura(c, k) { for (const m of this.mats) m.uniforms.uAura.value.set(c).multiplyScalar(k); }
  tip(k, out = V3()) { return out.copy(this.tipW[k]).applyMatrix4(this.root.matrixWorld); }
  joint(i, out = V3()) { return out.copy(this.wp[i]).applyMatrix4(this.root.matrixWorld); }
}
const _q = Q();
