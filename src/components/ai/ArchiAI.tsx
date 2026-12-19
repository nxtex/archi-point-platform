// ArchiAI.tsx
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./archi-ai.css";
import { useSettings } from "@/lib/settings";
import { readGeminiConfig } from "@/lib/gemini";
import { GeminiLiveSession, GeminiTranscriptionSession, type GeminiLiveStatus } from "@/lib/geminiLive";
import { plainSpeech, spokenText, stripPayload } from "@/lib/archi/contract";

/* ───────────────────────────── copy ───────────────────────────── */
const COPY = {
  placeholder: "Posez votre question…",
  labels: ["Analyse en cours"],
  done: "Terminé",
  answerTitle: "Réponse",
  answerBody: "La réponse apparaîtra ici.",
  reset: "Nouvelle question",
  send: "Envoyer",
};

type Phase = "idle" | "launch" | "assemble" | "think" | "resolve" | "condense" | "unfold" | "answered" | "reset";

/** Outils fournis au rendu des réponses : relancer Archi et suivre la progression de la parole (Live). */
export interface ArchiRenderHelpers {
  ask: (prompt: string) => void;
  live: { active: boolean; progress: number };
}

export interface ArchiAIProps {
  onSubmit?: (text: string) => Promise<string> | string;
  minThinkMs?: number;
  speed?: number;
  onClose?: () => void;
  renderAnswer?: (answer: string, question: string, onStructuredSubmit: (payload: string) => void, helpers: ArchiRenderHelpers) => React.ReactNode;
  demoQuestions?: string[];
}

/* ─────────────────────────── geometry ─────────────────────────── */
const PILL_H = 60, BALL_SMALL = 60, ORB_D = 132, ORB_R = 66, CANVAS = 220;
const CARD_H = 108;
const FLY_D = 138;
const pillW = () => Math.min(560, window.innerWidth - 32);
const cardW = () => Math.min(940, window.innerWidth - 32);
const homeDy = () => window.innerHeight * 0.54 - 96; // pill centre is 96px above the viewport bottom; stage centre is at top:46%

/* ───────────────────────── math + easing ───────────────────────── */
type Ease = (t: number) => number;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fmt = (v: number) => String(Math.round(v * 1e4) / 1e4);
const TAU = Math.PI * 2;

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      if (Math.abs(e) < 1e-6) return t;
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const e = sx(t);
      if (Math.abs(e - x) < 1e-6) break;
      if (x > e) lo = t; else hi = t;
      t = (hi - lo) / 2 + lo;
    }
    return t;
  };
  return (x) => (x <= 0 ? 0 : x >= 1 ? 1 : sy(solve(x)));
}

const E = {
  out: cubicBezier(0.22, 1, 0.36, 1),
  io: cubicBezier(0.65, 0, 0.35, 1),
  in: cubicBezier(0.4, 0, 1, 1),
  fly: cubicBezier(0.5, 0, 0.1, 1),
  grow: cubicBezier(0.3, 0, 0.2, 1),
  vortex: cubicBezier(0.6, 0, 0.2, 1),
  spring: cubicBezier(0.34, 1.4, 0.64, 1),
  card: cubicBezier(0.65, 0, 0.2, 1),
  lin: (t: number) => t,
};

const bez = (t: number, p0: number, c: number, p2: number) => (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2;

/* ───────────────────────── timeline data ───────────────────────── */
interface Track { ch: string; from: number; to: number; t0: number; t1: number; ease?: Ease }
const T = (ch: string, from: number, to: number, t0: number, t1: number, ease: Ease = E.io): Track => ({ ch, from, to, t0, t1, ease });

interface Geo { pw: number; cw: number; H: number; dir: number }

const launchTracks = (g: Geo): Track[] => [
  T("w", g.pw, g.pw - 12, 0, 100, E.out),
  T("oInput", 1, 0, 0, 160, E.in),
  T("inScale", 1, 0.6, 0, 160, E.in),
  T("oGlow", 1, 0, 0, 300, E.out),
  T("oAur", 1, 0, 0, 300, E.out),
  T("w", g.pw - 12, BALL_SMALL, 100, 560, E.io),
  T("h", PILL_H, PILL_H + 6, 380, 500, E.out),
  T("h", PILL_H + 6, BALL_SMALL, 500, 620, E.out),
  T("oPill", 1, 0, 300, 560, E.out),
  T("oBall", 0, 1, 300, 560, E.out),
  T("u", 0, 1, 620, 1500, E.fly),
  T("w", BALL_SMALL, FLY_D, 620, 1300, E.grow),
  T("h", BALL_SMALL, FLY_D, 620, 1300, E.grow),
  T("w", FLY_D, ORB_D, 1300, 1500, E.out),
  T("h", FLY_D, ORB_D, 1300, 1500, E.out),
  T("cHalo", 0, 0.6, 620, 1500, E.out),
  T("trail", 0, 1, 700, 800, E.out),
  T("trail", 1, 0, 1300, 1500, E.in),
];

const ASSEMBLE: Track[] = [
  T("oRing", 1, 0, 0, 300, E.out),
  T("oBall", 1, 0, 0, 260, E.out),
  T("orb.k", 0, 1, 0, 800, E.out),
  T("orb.alpha", 0, 1, 0, 800, E.out),
  T("orb.spin", 0, 0.9, 0, 800, E.out),
  T("orb.pop", 1, 1.05, 0, 420, E.out),
  T("orb.pop", 1.05, 1, 420, 800, E.io),
  T("sOp", 0, 1, 300, 620, E.out),
  T("sTy", 6, 0, 300, 620, E.out),
];

const RESOLVE: Track[] = [
  T("orb.sweep", 0, 1, 0, 700, E.io),
  T("orb.spin", 0.9, 0.3, 0, 700, E.out),
  T("orb.gain", 1, 0, 0, 700, E.out),
  T("orb.floor", 0, 0.95, 400, 900, E.out),
  T("orb.rad", 0, 0.15, 400, 900, E.out),
  T("orb.pop", 1, 1.04, 600, 800, E.out),
  T("orb.pop", 1.04, 1, 800, 900, E.out),
];

const CONDENSE: Track[] = [
  T("orb.pop", 1, 1.06, 0, 120, E.out),
  T("sOp", 1, 0, 0, 160, E.in),
  T("sTy", 0, -6, 0, 160, E.in),
  T("orb.k", 1, 0, 120, 640, E.vortex),
  T("orb.vortex", 0, 1.6, 120, 640, E.vortex),
  T("oCore", 0, 1, 260, 700, E.spring),
  T("gs", 0.55, 1, 260, 700, E.spring),
  T("pulse", 0, 1, 320, 760, E.out),
  T("oHalo", 0, 0.35, 380, 700, E.out),
  T("orb.alpha", 1, 0, 500, 800, E.out),
];

const unfoldTracks = (g: Geo, tw: number): Track[] => [
  T("w", ORB_D, 124, 0, 90, E.in),
  T("h", ORB_D, 124, 0, 90, E.in),
  T("w", 124, g.cw, 90, 700, E.card),
  T("h", 124, Math.min(window.innerHeight * 0.68, 720), 90, 700, E.out),
  T("r", ORB_D / 2, 20, 90, 700, E.io),
  T("oCore", 1, 0, 200, 560, E.out),
  T("oCard", 0, 1, 200, 560, E.out),
  T("oHalo", 0.35, 0, 300, 700, E.out),
  T("cHalo", 0.6, 0.22, 300, 700, E.out),
  T("hOp", 0, 1, 520, 840, E.out),
  T("dotS", 0, 1, 520, 840, E.spring),
  T("wp", 0, 1, 600, 600 + tw, E.lin),
  T("bloom", 1, 0.625, 700, 1200, E.io),
];

/* reduced-motion: pure cross-fades */
const R_OUT: Track[] = [
  T("oInput", 1, 0, 0, 140, E.out),
  T("oPill", 1, 0, 0, 200, E.out),
  T("oGlow", 1, 0, 0, 200, E.out),
  T("oAur", 1, 0, 0, 200, E.out),
  T("oRing", 1, 0, 0, 200, E.out),
];
const R_IN: Track[] = [
  T("orb.alpha", 0, 1, 0, 200, E.out),
  T("sOp", 0, 1, 0, 200, E.out),
  T("cHalo", 0, 0.6, 0, 200, E.out),
];
const R_RESOLVE: Track[] = [T("orb.sweep", 0, 1, 0, 250, E.io), T("orb.floor", 0, 0.95, 0, 250, E.out)];
const R_CONDENSE: Track[] = [
  T("oCore", 0, 1, 0, 250, E.out),
  T("orb.alpha", 1, 0, 0, 250, E.out),
  T("sOp", 1, 0, 0, 250, E.out),
];
const R_CORE_OUT: Track[] = [T("oCore", 1, 0, 0, 120, E.out)];
const rCardIn = (tw: number): Track[] => [
  T("oCard", 0, 1, 0, 250, E.out),
  T("hOp", 0, 1, 0, 250, E.out),
  T("wp", 0, 1, 0, tw, E.lin),
  T("bloom", 1, 0.625, 0, 250, E.out),
];

const FADE = ["oGlow", "oAur", "oPill", "oBall", "oCore", "oCard", "oRing", "oInput", "oHalo", "sOp", "orb.alpha", "trail"];

const INIT: Record<string, number> = {
  h: PILL_H, r: 999, oGlow: 1, oHalo: 0, oPill: 1, oBall: 0, oCore: 0, oCard: 0, oRing: 1, oInput: 1, inScale: 1, oAur: 1,
  gs: 0.55, cs: 1, hOp: 0, dotS: 0, bloom: 1, u: 0, yOff: 0, trail: 0, pulse: -1, sOp: 0, sTy: 6, cHalo: 0, wp: 0,
  "orb.k": 0, "orb.alpha": 0, "orb.spin": 0, "orb.pop": 1, "orb.sweep": 0, "orb.vortex": 0, "orb.gain": 1, "orb.floor": 0, "orb.rad": 0,
};

/* ─────────────────────────── async utils ─────────────────────────── */
const ABORT = Symbol("abort");

function sleep(ms: number, sig: AbortSignal) {
  return new Promise<void>((res) => {
    if (sig.aborted) return res();
    let id = 0;
    const onAbort = () => { window.clearTimeout(id); res(); };
    id = window.setTimeout(() => { sig.removeEventListener("abort", onAbort); res(); }, Math.max(0, ms));
    sig.addEventListener("abort", onAbort, { once: true });
  });
}

function abortable<V>(p: Promise<V>, sig: AbortSignal) {
  return new Promise<V | undefined>((res) => {
    if (sig.aborted) return res(undefined);
    const onAbort = () => res(undefined);
    sig.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => { sig.removeEventListener("abort", onAbort); res(v); },
      () => { sig.removeEventListener("abort", onAbort); res(undefined); }
    );
  });
}

/* ───────────────────────────── dotted orb ───────────────────────────── */
const RINGS = 16;
const DOT_LIST = (() => {
  const rand = mulberry32(7);
  const out: { x: number; y: number; z: number; u: number; seed: number }[] = [];
  for (let k = 0; k < RINGS; k++) {
    const y = 1 - ((k + 0.5) / RINGS) * 2;
    const r = Math.sqrt(1 - y * y);
    const m = Math.max(4, Math.round(30 * r));
    for (let j = 0; j < m; j++) {
      const a = (j / m) * TAU + k * 0.35;
      out.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, u: (1 - y) / 2, seed: rand() * 6.283 });
    }
  }
  return out;
})();
const N = DOT_LIST.length;
const DX = Float32Array.from(DOT_LIST, (d) => d.x);
const DY = Float32Array.from(DOT_LIST, (d) => d.y);
const DZ = Float32Array.from(DOT_LIST, (d) => d.z);
const DU = Float32Array.from(DOT_LIST, (d) => d.u);
const DS = Float32Array.from(DOT_LIST, (d) => d.seed);

const G_STEPS = 24, A_STEPS = 48;
const COLORS: string[] = (() => {
  const out: string[] = [];
  for (let gi = 0; gi <= G_STEPS; gi++) {
    const g = gi / G_STEPS;
    const r = Math.round(lerp(255, 142, g)), gg = Math.round(lerp(233, 28, g)), b = Math.round(lerp(230, 34, g));
    for (let ai = 0; ai <= A_STEPS; ai++) out.push(`rgba(${r},${gg},${b},${(ai / A_STEPS).toFixed(3)})`);
  }
  return out;
})();

interface OrbParams {
  k: number; alpha: number; spin: number; rot: number; sweep: number; pop: number;
  vortex: number; gain: number; floor: number; rad: number; prog: number;
}
const ORB_KEYS = ["k", "alpha", "spin", "sweep", "pop", "vortex", "gain", "floor", "rad"] as const;

type OrbForm = "particles" | "planetary" | "spatial";
type OrbPalette = "archi-red" | "nebula" | "cosmic-blue" | "solar-gold" | "emerald" | "polar-white" | "earth";
interface OrbSettings { form: OrbForm; palette: OrbPalette; ring: boolean }
let ACTIVE_ORB_SETTINGS: OrbSettings = { form: "planetary", palette: "earth", ring: false };
const ORB_PALETTES: Record<OrbPalette, { a: [number,number,number]; b: [number,number,number]; d: [number,number,number] }> = {
  "archi-red": { a: [.88,.2,.2], b: [1,.45,.36], d: [.45,.06,.08] },
  nebula: { a: [.55,.2,.95], b: [.95,.5,1], d: [.18,.04,.35] },
  "cosmic-blue": { a: [.15,.45,1], b: [.45,.85,1], d: [.03,.1,.35] },
  "solar-gold": { a: [1,.6,.15], b: [1,.85,.45], d: [.4,.15,.02] },
  emerald: { a: [.1,.85,.55], b: [.5,1,.8], d: [.02,.25,.15] },
  "polar-white": { a: [.7,.76,.9], b: [1,1,1], d: [.18,.2,.3] },
  earth: { a: [.08,.34,.72], b: [.34,.72,.42], d: [.015,.09,.24] },
};
const ORB_FRAGMENT_SHADER = String.raw`
precision highp float;
uniform vec2 ures,um;uniform float uT,uI,uW,uG,uS,uP,ush,uwv,urg,upg,udk,uO;uniform vec3 uA,uB,uD,uF;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+1.7;a*=.5;}return s;}
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 WH=vec3(1.,.95,.92);
vec3 env(vec3 d){vec3 c=vec3(.01,.011,.014)+vec3(.02)*max(d.y,0.);
c+=vec3(1.)*smoothstep(.72,.95,d.y)*smoothstep(.55,.2,abs(d.x))*1.8;
c+=vec3(.9,.93,1.)*smoothstep(.8,.97,d.x)*smoothstep(.5,.1,abs(d.y))*1.1;
c+=vec3(.9,.93,1.)*smoothstep(.85,.98,-d.x)*smoothstep(.3,.05,abs(d.y-.2))*.6;
c+=uA*smoothstep(0.,-.7,d.y)*.2*uI;return c;}
vec2 sph(vec3 ro,vec3 rd,vec3 c,float r){vec3 o=ro-c;float b=dot(o,rd),k=dot(o,o)-r*r,q=b*b-k;if(q<0.)return vec2(-1.);q=sqrt(q);return vec2(-b-q,-b+q);}
vec3 plasma(vec3 ro,vec3 rd,vec3 c,float r){vec2 t=sph(ro,rd,c,r);if(t.y<0.)return vec3(0);t.x=max(t.x,0.);
float st=(t.y-t.x)/12.,T=1.;vec3 a=vec3(0);
for(int i=0;i<12;i++){vec3 p=(ro+rd*(t.x+st*(float(i)+.5))-c)/r;float rr=length(p);vec3 q=p;
q.xz*=r2(uT*.5+(1.-rr)*2.6+um.x*1.5);q.yz*=r2(.45+um.y);
float v=fbm(q*1.8+vec3(0,uT*.35,0));
float arm=.5+.5*sin(atan(q.z,q.x)*2.+rr*9.-uT*1.4);
float de=smoothstep(.32,.85,v)*(.45+arm)*smoothstep(.75,.0,abs(q.y)*(1.2-rr*.4));
float fl=pow(1.-abs(n(q*2.7+vec3(uT*.8))*2.-1.),14.);
float core=exp(-dot(p,p)*(11.-8.*uW));
vec3 sc=q*10.;float hs=h(floor(sc));float star=step(.93,hs)*smoothstep(.16,0.,length(fract(sc)-.5))*(.6+.4*sin(uT*5.+hs*60.));
vec3 e=mix(uD,uA,v)*de*2.2+uB*fl*(.7+2.2*uI)+WH*core*(1.4+3.5*uW)+WH*star*2.5;
a+=T*e*st/r*1.6;T*=exp(-de*st/r*2.);}
return a*uI;}
float dots(vec3 p,float sp,float rows){vec3 q=p;q.xz*=r2(uT*sp);q.yz*=r2(um.y*.6);
float la=acos(clamp(q.y,-1.,1.)),r=floor(la/3.1416*rows+.5);float lr=r/rows*3.1416;
float cols=max(1.,floor(rows*2.*sin(lr)+.5)),c=floor((atan(q.z,q.x)/6.2832+.5)*cols+.5);
vec3 id=vec3(r,c,rows);float hs=h(id);
float l2=lr+(hs-.5)*1.5/rows,o2=(c+(h(id+1.)-.5)*.5)/cols*6.2832-3.1416;
vec3 cp=vec3(sin(l2)*cos(o2),cos(l2),sin(l2)*sin(o2));
return smoothstep(.03,.0,length(q-cp))*(.45+.55*sin(uT*7.+hs*40.))*step(.2,hs);}
void main(){
vec2 uv=(gl_FragCoord.xy-.5*ures)/ures.y;uv.x-=ush*.012;
vec3 ro=vec3(um.x*.35,-um.y*.25+.25,3.4),C=vec3(0,.015*sin(uT*.8),0);float R=.36*uS;
vec3 ww=normalize(-ro),uu=normalize(cross(ww,vec3(0,1,0))),vv=cross(uu,ww);
vec3 rd=normalize(uv.x*uu+uv.y*vv+1.9*ww);
vec3 col=vec3(0);float al=0.;
float t0=dot(C-ro,rd),dc=length(ro+rd*t0-C),dm=max(dc-R,0.);
vec2 ts=sph(ro,rd,C,R);
if(uF.x>.01){vec3 cP=vec3(0);
for(int k=0;k<3;k++){float fk=float(k);float rs=R*(.6+.2*fk)*(1.+uwv*1.8+sin(uT*3.+fk*2.)*.04);
vec2 t=sph(ro,rd,C,rs);if(t.x>0.){float sp=(.25+fk*.2)*(k==1?-1.:1.),rows=22.+fk*9.;
float a=dots(normalize(ro+rd*t.x-C),sp,rows)+dots(normalize(ro+rd*t.y-C),sp,rows)*.4;
cP+=(mix(uA,uB,fk*.5)*2.2+WH*.5)*a*(1.-uwv)*(.5+uI);}}
cP+=mix(uA,WH,.4+.4*uW)*exp(-dc*dc/(R*R)*14.)*(.5+1.2*uW)*uI;
col+=cP*uF.x;}
if(uF.y>.01&&ts.x>0.){vec3 p=ro+rd*ts.x,nn=normalize(p-C),q=nn;q.xz*=r2(uT*.22+um.x);
float b=fbm(vec3(q.x*1.3,q.y*8.,q.z*1.3)+vec3(uT*.04,0,0)),s=fbm(q*4.+b*2.5);
vec3 base=mix(uD,uA,smoothstep(.3,.75,b));base=mix(base,uB,smoothstep(.6,.8,s)*.55);base=mix(base,WH*.85,smoothstep(.7,.85,b)*.35);
vec3 L=normalize(vec3(-.7,.55,.6));float df=max(dot(nn,L),0.),cs=max(dot(nn,-rd),0.);
vec3 cL=base*(.06+1.3*df)*(.5+.6*uI)+uA*.07*uI+uB*pow(1.-cs,3.)*1.5*(.4+uI)*(.25+df)+WH*pow(max(dot(reflect(rd,nn),L),0.),30.)*.12;
col+=cL*uF.y;al+=uF.y;}
if(uF.z>.01&&ts.x>0.){vec3 p=ro+rd*ts.x;vec3 nn=normalize(p-C);
nn=normalize(nn+(vec3(n(p*16.),n(p*16.+3.1),n(p*16.+7.3))-.5)*.03);
float cs=max(dot(nn,-rd),0.),fr=.045+.955*pow(1.-cs,5.);
vec3 tr=vec3(plasma(p,refract(rd,nn,1./1.40),C,R*.9).r,plasma(p,refract(rd,nn,1./1.45),C,R*.9).g,plasma(p,refract(rd,nn,1./1.51),C,R*.9).b);
vec3 ir=.5+.5*cos(6.2832*(vec3(0,.33,.67)+(1.-cs)*1.7+.2));
vec3 rf=env(reflect(rd,nn))*fr*2.2*mix(vec3(1),ir,.4*pow(1.-cs,1.5));
col+=(tr*(1.-fr)+rf+uB*pow(1.-cs,1.6)*.45*uI+uD*.25*uI+vec3(.008))*uF.z;al+=uF.z;}
if(ts.x>0.)col+=(h(vec3(gl_FragCoord.xy,uT*60.))-.5)*.015*al;
col+=uA*(exp(-dm*14.)*.45+exp(-dm*4.)*.14)*(.25+.7*uI)*(1.-uF.x*.4)+WH*exp(-dm*30.)*.12*uW;
if(uO>.5){vec3 N=normalize(vec3(.12,1,.18));float tp=dot(C-ro,N)/dot(rd,N);
if(tp>0.&&!(ts.x>0.&&tp>ts.x&&uF.x<.5)){vec3 q=ro+rd*tp-C;float d=length(q)/R,ang=atan(q.x,q.z),rn=d-1.25;
if(rn>0.&&rn<1.){float rot=ang+uT*1.6/(d*d);
float dn=fbm(vec3(cos(rot)*2.5,sin(rot)*2.5,d*5.))*(.7+.6*n(vec3(rot*6.,d*22.,uT*.2)));
dn=mix(dn,.3+.6*n(vec3(d*26.,1.,2.)),uF.y);
float band=smoothstep(0.,.12,rn)*smoothstep(1.,.35,rn),dop=mix(.55+.55*dot(normalize(q),uu),1.,uF.y);
col+=(mix(uA,uB,dn)*pow(dn,2.)*2.4+WH*smoothstep(.2,0.,rn)*.8*uF.z)*band*dop*(.35+.8*uI);}
float ln=smoothstep(.03,0.,abs(d-2.35));
if(urg>1.5)col+=WH*ln*step(.5,fract(ang*3.82-uT*.4));
else if(urg>.5){float a01=(ang<0.?ang+6.2832:ang)/6.2832;col+=WH*ln*(.15+.85*step(a01,upg));}
if(uwv>0.&&uwv<1.)col+=WH*smoothstep(.08,0.,abs(d-(1.1+uwv*3.)))*(1.-uwv)*1.6;}}
for(int i=0;i<28;i++){float fi=float(i);if(fi>=uP*28.)break;
float a=fi*2.399+uT*(.4+fract(fi*.37))*1.4,rad=R*(1.18+.6*fract(fi*.73));
vec3 sp=C+vec3(cos(a)*rad,sin(fi*1.7+uT*.6)*R*.45,sin(a)*rad);
vec3 w=sp-ro;float tt=dot(w,rd);if(ts.x>0.&&tt>ts.x+R*.4&&uF.x<.5)continue;
float d=length(w-rd*tt);col+=uB*.00016/(d*d+.00003)*min(uP*2.,1.);}
float lum=dot(col,vec3(.3,.59,.11));col=mix(col,vec3(lum)*vec3(.52,.55,.6)*1.4,uG);
col=1.-exp(-col*1.5);
al=max(clamp(al,0.,1.),clamp(max(col.r,max(col.g,col.b))*1.25,0.,1.));
/* Fade the final canvas perimeter in the shader itself: transparent pixels stay transparent, including the corners. */
float canvasEdge=max(abs((gl_FragCoord.x/ures.x)-.5),abs((gl_FragCoord.y/ures.y)-.5));
float edgeFade=1.-smoothstep(.405,.495,canvasEdge);
col*=edgeFade;al*=edgeFade;
gl_FragColor=vec4(min(col,vec3(al)),al);}
`;
const ORB_VERTEX_SHADER = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
interface OrbParams { k:number; alpha:number; spin:number; rot:number; sweep:number; pop:number; vortex:number; gain:number; floor:number; rad:number; prog:number; }
type OrbVisualState = "idle" | "listening" | "thinking" | "confirm" | "executing" | "success" | "error" | "offline";
interface OrbVisualProfile { i:number; w:number; sp:number; a:number; c:number; p:number; g:number; r:number }
const ORB_VISUAL_STATES: Record<OrbVisualState, OrbVisualProfile> = {
 idle:{i:.6,w:.2,sp:.25,a:.02,c:4,p:0,g:0,r:0},
 listening:{i:.75,w:.3,sp:.6,a:.05,c:.45,p:0,g:0,r:0},
 thinking:{i:.82,w:.35,sp:1.3,a:.03,c:1.6,p:30,g:0,r:0},
 confirm:{i:.7,w:.25,sp:.3,a:.04,c:2,p:0,g:0,r:2},
 executing:{i:.97,w:.45,sp:2.4,a:.04,c:.9,p:70,g:0,r:1},
 success:{i:1,w:.7,sp:.5,a:0,c:4,p:0,g:0,r:0},
 error:{i:.45,w:.08,sp:.2,a:0,c:4,p:0,g:0,r:0},
 offline:{i:.3,w:.05,sp:0,a:0,c:4,p:0,g:1,r:0},
};
function createOrb(canvas: HTMLCanvasElement, getSpeed: () => number, isReduced: () => boolean) {
 const P:OrbParams={k:0,alpha:0,spin:0,rot:0,sweep:0,pop:1,vortex:0,gain:1,floor:0,rad:0,prog:0};
 const gl=canvas.getContext("webgl",{alpha:true,premultipliedAlpha:true,antialias:false});
 let raf=0,last=0,dead=false,simTime=0,mx=0,my=0,tx=0,ty=0,program:WebGLProgram|null=null;
 let visualState:OrbVisualState="idle",visual={...ORB_VISUAL_STATES.idle},successAt=0,onlineBeforeOffline:OrbVisualState="idle";
 const setVisualState=(next:OrbVisualState)=>{visualState=next;successAt=next==="success"?performance.now():0;P.alpha=Math.max(.3,ORB_VISUAL_STATES[next].i);ensure();};
 const onOffline=()=>{onlineBeforeOffline=visualState;setVisualState("offline");};
 const onOnline=()=>{if(visualState==="offline")setVisualState(onlineBeforeOffline==="offline"?"idle":onlineBeforeOffline);};
 window.addEventListener("offline",onOffline);window.addEventListener("online",onOnline);
 let uniforms:Record<string,WebGLUniformLocation|null>={},form:[number,number,number]=[0,0,1];
 const move=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();tx=((e.clientX-r.left)/Math.max(1,r.width)-.5)*1.6;ty=((e.clientY-r.top)/Math.max(1,r.height)-.5)*1.6;};
 const leave=()=>{tx=0;ty=0;};canvas.addEventListener("pointermove",move);canvas.addEventListener("pointerleave",leave);
 const reset=()=>{P.k=0;P.alpha=0;P.spin=0;P.rot=0;P.sweep=0;P.pop=1;P.vortex=0;P.gain=1;P.floor=0;P.rad=0;P.prog=0;simTime=isReduced()?1.2:0;};
 const dispose=()=>{dead=true;if(raf)cancelAnimationFrame(raf);canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerleave",leave);window.removeEventListener("offline",onOffline);window.removeEventListener("online",onOnline);};
 reset();if(!gl)return{P,ensure(){},setState:setVisualState,reset,destroy:dispose};
 const compile=(kind:number,source:string)=>{const s=gl.createShader(kind);if(!s)return null;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.error("Archi Orb shader",gl.getShaderInfoLog(s));gl.deleteShader(s);return null;}return s;};
 const vs=compile(gl.VERTEX_SHADER,ORB_VERTEX_SHADER),fs=compile(gl.FRAGMENT_SHADER,ORB_FRAGMENT_SHADER);
 if(vs&&fs){program=gl.createProgram();if(program){gl.attachShader(program,vs);gl.attachShader(program,fs);gl.bindAttribLocation(program,0,"p");gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){console.error(gl.getProgramInfoLog(program));gl.deleteProgram(program);program=null;}}gl.deleteShader(vs);gl.deleteShader(fs);}
 if(!program)return{P,ensure(){},setState:setVisualState,reset,destroy:dispose};
 gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 ["res","m","T","I","W","G","S","P","sh","wv","rg","pg","dk","A","B","D","F","O"].forEach(k=>uniforms[k]=gl.getUniformLocation(program!,"u"+k));
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const u1=(k:string,v:number)=>{const u=uniforms[k];if(u)gl.uniform1f(u,v);};
 const u3=(k:string,v:[number,number,number])=>{const u=uniforms[k];if(u)gl.uniform3fv(u,v);};
 const frame=(now:number)=>{raf=0;if(dead)return;const reduced=isReduced(),dt=reduced?0:Math.min(.05,Math.max(0,(now-last)/1000))*getSpeed();last=now;if(!reduced)simTime+=dt*(.55+Math.max(0,P.spin));if(reduced){mx=0;my=0;tx=0;ty=0;}else{mx+=(tx-mx)*.06;my+=(ty-my)*.06;}
 const targetVisual=ORB_VISUAL_STATES[visualState],visualBlend=reduced?1:1-Math.pow(.02,Math.max(dt,.001));for(const key of ["i","w","sp","a","c","p","g","r"] as const)visual[key]+=(targetVisual[key]-visual[key])*visualBlend;
 const cfg=ACTIVE_ORB_SETTINGS,target:[number,number,number]=cfg.form==="particles"?[1,0,0]:cfg.form==="planetary"?[0,1,0]:[0,0,1],formBlend=reduced?1:.06;for(let i=0;i<3;i++)form[i]=(form[i]??0)+((target[i]??0)-(form[i]??0))*formBlend;
 const pal=ORB_PALETTES[cfg.palette],r=canvas.getBoundingClientRect(),size=Math.max(1,Math.min(1000,Math.round(Math.max(r.width,220)*Math.min(window.devicePixelRatio||1,1.5))));if(canvas.width!==size||canvas.height!==size){canvas.width=size;canvas.height=size;}
 gl.viewport(0,0,size,size);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(program);
 const ur=uniforms["res"],um=uniforms["m"];if(ur)gl.uniform2f(ur,size,size);if(um)gl.uniform2f(um,mx,my);
 const successPulse=visualState==="success"&&!reduced?Math.max(0,1-(now-successAt)/600):0;const breathe=reduced?0:visual.a*Math.sin(simTime*6.28318/Math.max(.1,visual.c));
 u1("T",simTime*visual.sp);u1("I",Math.min(1.6,Math.max(.05,visual.i+successPulse*.35)));u1("W",Math.min(1,Math.max(0,visual.w+successPulse*.3)));u1("G",visual.g);u1("S",Math.max(.72,Math.min(1.35,P.pop*(1+breathe+successPulse*.1))));u1("P",Math.max(0,Math.min(1,visual.p/70)));u1("sh",P.vortex*.12);u1("wv",successPulse>0?successPulse:Math.max(0,Math.min(.95,P.sweep)));u1("rg",visual.r>0?visual.r:(P.prog===1?2:P.prog===2?1:0));u1("pg",Math.max(0,Math.min(1,P.prog)));u1("dk",1);u3("A",pal.a);u3("B",pal.b);u3("D",pal.d);u3("F",form);u1("O",cfg.ring?1:0);gl.drawArrays(gl.TRIANGLES,0,3);
 if(P.alpha>.002)raf=requestAnimationFrame(frame);else gl.clear(gl.COLOR_BUFFER_BIT);};
 const ensure=()=>{if(raf||dead)return;last=performance.now();raf=requestAnimationFrame(frame);};
 const destroy=()=>{dispose();if(buffer)gl.deleteBuffer(buffer);gl.deleteProgram(program!);};
 return{P,ensure,setState:setVisualState,reset,destroy};
}

/* ───────────────────────────── runtime ───────────────────────────── */
interface UI {
  setPhase(p: Phase): void;
  swapLabel(name: string): void;
  resetLabel(): void;
  setAnswer(s: string): void;
  clearInput(): void;
  live(s: string): void;
  lock(on: boolean): void;
  idleReady(): void;
  focusAnswer(): void;
}
interface Env {
  root: HTMLElement; mover: HTMLElement; actor: HTMLElement; form: HTMLElement; ghosts: HTMLElement[];
  canvas: HTMLCanvasElement; pulse: HTMLElement; status: HTMLElement;
  getBody: () => HTMLElement | null;
  ui: UI; getSpeed: () => number; isReduced: () => boolean;
}
interface RunCfg { onSubmit: (text: string) => Promise<string> | string; minThink: number }
interface Runtime {
  start(text: string, cfg: RunCfg): boolean;
  escape(): void;
  reset(): void;
  hard(): void;
  home(): void;
  busy(): boolean;
  destroy(): void;
}
interface Sample { t: number; x: number; y: number; d: number }

function sampleAt(h: Sample[], t: number, out: Sample) {
  const n = h.length;
  const copy = (s: Sample) => { out.x = s.x; out.y = s.y; out.d = s.d; };
  if (n === 0) { out.x = 0; out.y = 0; out.d = 0; return; }
  if (t <= h[0]!.t) return copy(h[0]!);
  for (let i = n - 1; i > 0; i--) {
    const a = h[i - 1]!, b = h[i]!;
    if (t >= a.t) {
      if (t >= b.t) return copy(b);
      const k = (t - a.t) / (b.t - a.t || 1);
      out.x = lerp(a.x, b.x, k); out.y = lerp(a.y, b.y, k); out.d = lerp(a.d, b.d, k);
      return;
    }
  }
  copy(h[n - 1]!);
}

function createRuntime(env: Env): Runtime {
  const { actor, mover, root, status, pulse, ghosts, form } = env;
  const life = new AbortController();
  const geo: Geo = { pw: pillW(), cw: cardW(), H: homeDy(), dir: -1 };
  const orb = createOrb(env.canvas, env.getSpeed, env.isReduced);
  const vals: Record<string, number> = {};
  const dirty = new Set<string>();
  const CH: Record<string, (v: number) => void> = {};

  let current: AbortController | null = null;
  let idleCtl: AbortController | null = null;
  let busy = false, idling = false, epoch = 0;
  let curX = 0, curY = 0, curD = BALL_SMALL, trailVis = 0, ghostsShown = false;
  let wStagger = 45, wDur = 320;
  const hist: Sample[] = [];
  const tmp: Sample = { t: 0, x: 0, y: 0, d: 0 };

  const child = () => {
    const ac = new AbortController();
    if (life.signal.aborted) ac.abort();
    else life.signal.addEventListener("abort", () => ac.abort(), { once: true });
    return ac;
  };

  /* ── flight path + comet trail ── */
  const renderTrail = () => {
    if (trailVis <= 0.001) {
      if (ghostsShown) { ghosts.forEach((g) => (g.style.opacity = "0")); ghostsShown = false; }
      return;
    }
    ghostsShown = true;
    const now = performance.now();
    for (let i = 0; i < ghosts.length; i++) {
      sampleAt(hist, now - (i + 1) * 45, tmp);
      const k = (tmp.d * (1 - 0.08 * (i + 1))) / 100;
      const g = ghosts[i];
      if (!g) continue;
      g.style.transform = `translate3d(${(tmp.x - curX).toFixed(2)}px,${(tmp.y - curY).toFixed(2)}px,0) translate(-50%,-50%) scale(${k.toFixed(3)})`;
      g.style.opacity = (0.28 * Math.pow(1 - i / 6, 1.5) * trailVis).toFixed(3);
    }
  };

  const applyPath = () => {
    const u = vals["u"] ?? 0, H = geo.H;
    curX = bez(u, 0, geo.dir * 0.3 * H, 0);
    curY = bez(u, H, 0.6 * H, 0) + (vals["yOff"] ?? 0);
    mover.style.transform = `translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0)`;
    const now = performance.now();
    hist.push({ t: now, x: curX, y: curY, d: curD });
    while (hist.length > 2 && hist[0]!.t < now - 500) hist.shift();
    renderTrail();
  };

  /* ── answer words ── */
  const applyWords = (v: number) => {
    const body = env.getBody();
    if (!body) return;
    const nodes = body.querySelectorAll<HTMLElement>(".ai-w");
    const total = (nodes.length - 1) * wStagger + wDur;
    const time = v * total;
    const reduced = env.isReduced();
    nodes.forEach((el, i) => {
      const p = E.out(clamp01((time - i * wStagger) / wDur));
      el.style.opacity = fmt(p);
      el.style.transform = p >= 0.999 || reduced ? "none" : `translateY(${fmt((1 - p) * 4)}px)`;
      el.style.filter = p >= 0.999 || reduced ? "none" : `blur(${fmt((1 - p) * 4)}px)`;
    });
  };

  /* ── channels ── */
  ["oGlow", "oHalo", "oPill", "oBall", "oCore", "oCard", "oRing", "oInput", "oAur", "gs", "cs", "hOp", "dotS", "bloom"].forEach((n) => {
    CH[n] = (v) => actor.style.setProperty("--" + n, fmt(v));
  });
  ["w", "h", "r"].forEach((n) => {
    CH[n] = (v) => {
      actor.style.setProperty("--" + n, fmt(v) + "px");
      if (n === "w") curD = v;
    };
  });
  CH["inScale"] = (v) => {
    actor.style.setProperty("--inScale", fmt(v));
    form.style.filter = v >= 0.999 ? "none" : `blur(${fmt((1 - v) * 15)}px)`;
  };
  CH["sOp"] = (v) => status.style.setProperty("--sOp", fmt(v));
  CH["sTy"] = (v) => status.style.setProperty("--sTy", fmt(v));
  CH["cHalo"] = (v) => root.style.setProperty("--oCenter", fmt(v));
  CH["u"] = () => applyPath();
  CH["yOff"] = () => applyPath();
  CH["trail"] = (v) => { trailVis = v; renderTrail(); };
  CH["pulse"] = (v) => {
    if (v < 0) { pulse.style.opacity = "0"; return; }
    pulse.style.opacity = fmt(0.5 * (1 - v));
    pulse.style.transform = `scale(${fmt(1 + v)})`;
  };
  CH["wp"] = applyWords;
  ORB_KEYS.forEach((name) => {
    CH["orb." + name] = (v) => {
      orb.P[name] = v;
      if (name === "alpha") orb.ensure();
    };
  });

  const set = (ch: string, v: number) => { vals[ch] = v; dirty.add(ch); };
  const flush = () => { dirty.forEach((ch) => CH[ch]?.(vals[ch] ?? 0)); dirty.clear(); };
  const setNow = (ch: string, v: number) => { vals[ch] = v; CH[ch]?.(v); };
  const resetChannels = () => {
    setNow("w", geo.pw);
    for (const ch of Object.keys(INIT)) setNow(ch, INIT[ch] ?? 0);
  };

  /* ── timeline engine ── */
  const play = (tracks: Track[], sig: AbortSignal) =>
    new Promise<void>((res) => {
      if (sig.aborted) return res();
      const end = tracks.reduce((m, k) => Math.max(m, k.t1), 0);
      const done = new Set<Track>();
      let raf = 0, t = 0, last = performance.now();
      const onAbort = () => { cancelAnimationFrame(raf); res(); };
      const finish = () => { sig.removeEventListener("abort", onAbort); res(); };
      const step = (now: number) => {
        const dt = Math.max(0, Math.min(100, now - last));
        last = now;
        t += dt * env.getSpeed();
        for (const k of tracks) {
          if (done.has(k) || t < k.t0) continue;
          const p = Math.min(1, (t - k.t0) / Math.max(1, k.t1 - k.t0));
          set(k.ch, k.from + (k.to - k.from) * (k.ease ?? E.io)(p));
          if (p === 1) done.add(k);
        }
        flush(); // one DOM write pass per frame
        if (t >= end) finish(); else raf = requestAnimationFrame(step);
      };
      sig.addEventListener("abort", onAbort, { once: true });
      raf = requestAnimationFrame(step);
    });

  /* ── thinking labels ── */
  const labelLoop = async (sig: AbortSignal, ctl: { stop: boolean }) => {
    let i = 0;
    for (;;) {
      await sleep(1150 / env.getSpeed(), sig);
      if (sig.aborted || ctl.stop) return;
      i = (i + 1) % COPY.labels.length;
      orb.P.prog = i % 4;
      env.ui.swapLabel(COPY.labels[i] ?? "");
    }
  };

  /* ── orchestrator ── */
  const run = async (text: string, sig: AbortSignal, cfg: RunCfg) => {
    const reduced = env.isReduced();
    const go = async (tracks: Track[]) => {
      await play(tracks, sig);
      if (sig.aborted) throw ABORT;
    };
    try {
      env.ui.setPhase("launch");
      orb.setState("listening");
      hist.length = 0;
      if (!reduced) {
        await go(launchTracks(geo));
        setNow("r", ORB_D / 2);
        env.ui.setPhase("assemble");
        orb.setState("thinking");
        await go(ASSEMBLE);
      } else {
        await go(R_OUT);
        setNow("u", 1); setNow("w", ORB_D); setNow("h", ORB_D); setNow("r", ORB_D / 2);
        setNow("sTy", 0); setNow("orb.k", 1); setNow("orb.spin", 0);
        env.ui.setPhase("assemble");
        orb.setState("thinking");
        await go(R_IN);
      }

      /* think — until the answer settled AND the minimum time elapsed */
      env.ui.setPhase("think");
      orb.setState("thinking");
      env.ui.live(COPY.labels[0] ?? "");
      const ctl = { stop: false };
      void labelLoop(sig, ctl);
      const t0 = performance.now();
      const pending = Promise.resolve()
        .then(() => cfg.onSubmit(text))
        .then((b) => (typeof b === "string" && b.trim() ? b : COPY.answerBody), (error: unknown) => error instanceof Error ? error.message : "Une erreur inattendue est survenue.");
      const got = await abortable(pending, sig);
      if (sig.aborted) throw ABORT;
      const body = got ?? COPY.answerBody;
      await sleep(cfg.minThink / env.getSpeed() - (performance.now() - t0), sig);
      ctl.stop = true;
      if (sig.aborted) throw ABORT;

      const answerText = stripPayload(body);
      const words = answerText.split(/\s+/).filter(Boolean);
      const n = Math.max(1, words.length);

      if (!reduced) {
        env.ui.setPhase("resolve");
        orb.setState("success");
        env.ui.swapLabel(COPY.done);
        await go(RESOLVE);

        env.ui.setPhase("condense");
        await go(CONDENSE);

        env.ui.setPhase("unfold");
        wDur = 320;
        wStagger = n > 1 ? Math.min(45, 280 / (n - 1)) : 0;
        env.ui.setAnswer(body);
        await go(unfoldTracks(geo, (n - 1) * wStagger + wDur));
      } else {
        env.ui.setPhase("resolve");
        env.ui.swapLabel(COPY.done);
        await go(R_RESOLVE);
        await sleep(350 / env.getSpeed(), sig);
        if (sig.aborted) throw ABORT;

        env.ui.setPhase("condense");
        setNow("gs", 1);
        await go(R_CONDENSE);

        env.ui.setPhase("unfold");
        wDur = 250;
        wStagger = 0;
        env.ui.setAnswer(body);
        await go(R_CORE_OUT);
        setNow("w", geo.cw); setNow("h", CARD_H); setNow("r", 20); setNow("dotS", 1);
        await go(rCardIn(wDur));
      }

      env.ui.setPhase("answered");
      orb.setState("idle");
      /* The animation is complete: release the composer and allow the next turn. */
      busy = false;
      current = null;
      env.ui.lock(false);
      env.ui.live("Answer ready: " + body);
      env.ui.focusAnswer();
    } catch (e) {
      if (e === ABORT) return;
      hard(true);
    }
  };

  /* ── return to the idle pill ── */
  const toIdle = async (kind: "reset" | "esc") => {
    if (idling) return;
    idling = true;
    const my = ++epoch;
    const ac = child();
    idleCtl = ac;
    const sig = ac.signal;
    const outMs = kind === "reset" ? 240 : 200;
    const inMs = kind === "reset" ? 420 : 200;
    env.ui.setPhase("reset");

    const out: Track[] = [T("cHalo", vals["cHalo"] ?? 0, 0, 0, outMs, E.out)];
    for (const ch of FADE) {
      const v = vals[ch] ?? 0;
      if (v > 0.001) out.push(T(ch, v, 0, 0, outMs, E.out));
    }
    if (kind === "reset") out.push(T("cs", 1, 0.98, 0, outMs, E.out));
    await play(out, sig);
    if (sig.aborted || my !== epoch) return;

    setNow("pulse", -1);
    env.ui.setAnswer("");
    env.ui.resetLabel();
    env.ui.clearInput();
    orb.reset();
    orb.setState("idle");
    hist.length = 0;
    geo.pw = pillW(); geo.cw = cardW(); geo.H = homeDy();
    resetChannels();
    const pillCh = ["oPill", "oInput", "oGlow", "oAur", "oRing"];
    pillCh.forEach((ch) => setNow(ch, 0));
    setNow("yOff", kind === "reset" ? 8 : 0);
    const inn: Track[] = pillCh.map((ch) => T(ch, 0, 1, 0, inMs, E.out));
    if (kind === "reset") inn.push(T("yOff", 8, 0, 0, inMs, E.out));
    await play(inn, sig);
    if (sig.aborted || my !== epoch) return;

    resetChannels();
    current = null; idleCtl = null; busy = false; idling = false;
    env.ui.lock(false);
    env.ui.setPhase("idle");
    env.ui.idleReady();
  };

  function hard(failed = false) {
    const failureState: OrbVisualState = navigator.onLine ? "error" : "offline";
    epoch++;
    current?.abort(); current = null;
    idleCtl?.abort(); idleCtl = null;
    orb.reset();
    if (failed) { orb.setState(failureState); if (failureState === "error") window.setTimeout(() => { if (!busy && navigator.onLine) orb.setState("idle"); }, 1400); }
    hist.length = 0;
    env.ui.setAnswer("");
    env.ui.resetLabel();
    geo.pw = pillW(); geo.cw = cardW(); geo.H = homeDy();
    resetChannels();
    setNow("pulse", -1);
    busy = false; idling = false;
    env.ui.lock(false);
    env.ui.setPhase("idle");
    env.ui.idleReady();
  }

  resetChannels();

  return {
    start(text, cfg) {
      if (busy) return false;
      busy = true;
      geo.pw = pillW(); geo.cw = cardW(); geo.H = homeDy(); // snapshot once, never read layout in frames
      geo.dir = -geo.dir;
      orb.reset();
      setNow("u", 0);
      const ac = child();
      current = ac;
      env.ui.lock(true);
      void run(text, ac.signal, cfg);
      return true;
    },
    escape() {
      if (!busy || idling) return;
      current?.abort();
      void toIdle("esc");
    },
    reset() {
      if (idling) return;
      void toIdle("reset");
    },
    hard,
    home() {
      if (busy) return;
      geo.pw = pillW(); geo.cw = cardW(); geo.H = homeDy();
      setNow("w", geo.pw);
      setNow("u", 0);
    },
    busy: () => busy,
    destroy() {
      life.abort();
      orb.destroy();
    },
  };
}

/* ───────────────────────────── component ───────────────────────────── */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function ArchiAI(props: ArchiAIProps) {
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [value, setValue] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const liveSessionRef = useRef<GeminiLiveSession | null>(null);
  const liveOutputRef = useRef("");
  const liveVerifiedAnswerRef = useRef("");
  const [liveSpeechText, setLiveSpeechText] = useState("");
  const [liveAnswerReady, setLiveAnswerReady] = useState(false);
  const [liveProgress, setLiveProgress] = useState(0);
  const liveProgressTimer = useRef<number | null>(null);
  const liveSpokenLengthRef = useRef(1);
  const liveRequestRef = useRef(0);
  const [liveStatus, setLiveStatus] = useState<GeminiLiveStatus>("closed");
  const [voiceError, setVoiceError] = useState("");
  const transcriptionRef = useRef<GeminiTranscriptionSession | null>(null);
  const voiceFinalRef = useRef("");
  const voiceRequestRef = useRef(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [lbl, setLbl] = useState<{ cur: string; prev: string | null; n: number }>({ cur: COPY.labels[0] ?? "", prev: null, n: 0 });
  const [answer, setAnswer] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [turns, setTurns] = useState<Array<{ id: number; question: string; answer: string }>>([]);
  const turnIdRef = useRef(0);
  const activeQuestionRef = useRef("");
  const savedAnswerRef = useRef("");
  const [dbgSpeed, setDbgSpeed] = useState(1);
  const [debug] = useState(() => typeof window !== "undefined" && /[?&]debug(?:[=&]|$)/.test(window.location.search));
  const { settings: appSettings } = useSettings();
  const useLegacyOrbDefaults = appSettings.orbForm === "spatial" && appSettings.orbPalette === "archi-red";
  const orbSettings: OrbSettings = {
    form: useLegacyOrbDefaults ? "planetary" : appSettings.orbForm ?? "planetary",
    palette: useLegacyOrbDefaults ? "earth" : appSettings.orbPalette ?? "earth",
    ring: appSettings.orbRing ?? false,
  };
  useEffect(() => { ACTIVE_ORB_SETTINGS = orbSettings; }, [orbSettings.form, orbSettings.palette, orbSettings.ring]);

  const rootRef = useRef<HTMLDivElement>(null);
  const moverRef = useRef<HTMLDivElement>(null);
  const actorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const ghostRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const latestQuestionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setSpeechSupported("speechSynthesis" in window && "SpeechSynthesisUtterance" in window);
    return () => { if (liveProgressTimer.current !== null) window.clearInterval(liveProgressTimer.current); transcriptionRef.current?.disconnect(); transcriptionRef.current = null; liveSessionRef.current?.disconnect(); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);

  useEffect(() => {
    if (!activeQuestionRef.current || phase === "idle") return;
    latestQuestionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [turns.length, phase, answer]);

  const speechRunRef = useRef(0);
  const speakAnswer = (text: string) => {
    if (!("speechSynthesis" in window) || !text.trim()) { setVoiceError("La lecture vocale n’est pas disponible dans ce navigateur."); return; }
    const synth = window.speechSynthesis;
    const run = ++speechRunRef.current;
    synth.cancel();
    const clean = plainSpeech(stripPayload(text), 6000).replace(/\\s+/g, " ").trim();
    if (!clean) return;
    const voices = synth.getVoices();
    const frenchVoice = voices.find((voice) => /^fr[-_]/i.test(voice.lang) && /natural|premium|enhanced|google|microsoft/i.test(voice.name))
      ?? voices.find((voice) => /^fr[-_]/i.test(voice.lang))
      ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("fr"));
    const sentences = clean.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? [clean];
    const chunks: string[] = [];
    let current = "";
    for (const sentence of sentences) {
      const part = sentence.trim();
      if (!part) continue;
      if ((current + " " + part).trim().length <= 220) current = (current + " " + part).trim();
      else {
        if (current) chunks.push(current);
        if (part.length <= 220) current = part;
        else {
          const words = part.split(/\\s+/);
          current = "";
          for (const word of words) {
            if ((current + " " + word).trim().length > 220) { if (current) chunks.push(current); current = word; }
            else current = (current + " " + word).trim();
          }
        }
      }
    }
    if (current) chunks.push(current);
    setIsSpeaking(true);
    const playChunk = (index: number) => {
      if (run !== speechRunRef.current) return;
      if (index >= chunks.length) { setIsSpeaking(false); return; }
      const utterance = new SpeechSynthesisUtterance(chunks[index] ?? "");
      utterance.lang = "fr-FR";
      utterance.rate = 0.96;
      utterance.pitch = 1;
      if (frenchVoice) utterance.voice = frenchVoice;
      utterance.onend = () => playChunk(index + 1);
      utterance.onerror = () => { if (run === speechRunRef.current) setIsSpeaking(false); };
      synth.speak(utterance);
    };
    playChunk(0);
  };

  useEffect(() => {
    if (phase !== "answered" || !answer.trim() || !voiceRequestRef.current) return;
    voiceRequestRef.current = false;
    speakAnswer(answer);
  }, [phase, answer]);
  useEffect(() => {
    if (handsFreeRef.current || phase !== "answered" || !answer.trim() || savedAnswerRef.current === answer) return;
    savedAnswerRef.current = answer;
    const question = activeQuestionRef.current || lastTextRef.current;
    setTurns((existing) => [...existing, { id: ++turnIdRef.current, question, answer }]);
  }, [phase, answer]);

  const propsRef = useRef(props);
  propsRef.current = props;
  const speedRef = useRef(1);
  speedRef.current = Math.max(0.05, (props.speed ?? 1) * dbgSpeed);
  const phaseRef = useRef<Phase>("idle");
  const reducedRef = useRef(false);
  const rtRef = useRef<Runtime | null>(null);
  const lastTextRef = useRef("");
  const timers = useRef<{ typing?: number; shake?: number; flash?: number }>({});

  useIsoLayoutEffect(() => {
    const root = rootRef.current, mover = moverRef.current, actor = actorRef.current, canvas = canvasRef.current;
    const pulse = pulseRef.current, status = statusRef.current, form = formRef.current;
    const ghosts = ghostRefs.current.filter((g): g is HTMLSpanElement => !!g);
    if (!root || !mover || !actor || !canvas || !pulse || !status || !form) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onMq = (e: MediaQueryListEvent) => { reducedRef.current = e.matches; };
    mq.addEventListener("change", onMq);

    const rt = createRuntime({
      root, mover, actor, form, ghosts, canvas, pulse, status,
      getBody: () => bodyRef.current,
      getSpeed: () => speedRef.current,
      isReduced: () => reducedRef.current,
      ui: {
        setPhase: (p) => { phaseRef.current = p; setPhaseState(p); },
        swapLabel: (name) => setLbl((l) => (l.cur === name ? l : { cur: name, prev: l.cur, n: l.n + 1 })),
        resetLabel: () => setLbl((l) => ({ cur: COPY.labels[0] ?? "", prev: null, n: l.n + 1 })),
        setAnswer: (s) => setAnswer(s),
        clearInput: () => setValue(""),
        live: (s) => { if (liveRef.current) liveRef.current.textContent = s; },
        lock: (on) => { form.toggleAttribute("inert", on); },
        idleReady: () => { /* Keep the mobile keyboard closed until the user taps the search field. */ },
        focusAnswer: () => { answerRef.current?.focus({ preventScroll: true }); },
      },
    });
    rtRef.current = rt;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phaseRef.current !== "idle" && phaseRef.current !== "reset") {
        e.preventDefault();
        rt.escape();
      }
    };
    const onResize = () => {
      if (document.activeElement !== inputRef.current && phaseRef.current === "idle" && !rt.busy()) rt.home();
    };
    const updateVisualViewport = () => {
      const viewport = window.visualViewport;
      const keyboardInset = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      root.style.setProperty("--ai-keyboard-inset", `${keyboardInset}px`);
    };
    updateVisualViewport();
    window.visualViewport?.addEventListener("resize", updateVisualViewport);
    window.visualViewport?.addEventListener("scroll", updateVisualViewport);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", updateVisualViewport);
      window.visualViewport?.removeEventListener("scroll", updateVisualViewport);
      mq.removeEventListener("change", onMq);
      window.clearTimeout(timers.current.typing);
      window.clearTimeout(timers.current.shake);
      window.clearTimeout(timers.current.flash);
      rt.destroy();
      rtRef.current = null;
    };
  }, []);

  const defaultSubmit = () =>
    new Promise<string>((res) => {
      window.setTimeout(() => res(COPY.answerBody), 4600 / speedRef.current);
    });
  const makeCfg = (): RunCfg => ({
    onSubmit: (rawText) => {
      const text = rawText.trim();
      const textOnly = /^\/t(?:\s|$)/i.test(text);
      const voiceInstruction = voiceRequestRef.current
        ? "MODE CONVERSATION VOCALE : réponds en français naturel, comme un copilote humain qui parle directement à son interlocuteur. Commence par la conclusion utile, privilégie des phrases fluides et assez courtes, évite les tableaux et les longues listes qui sont difficiles à écouter. Explique les chiffres et les décisions clairement. Pose une seule question ciblée si une information manque. Garde toute la précision métier et les règles de sécurité habituelles.\n\n"
        : "";
      const prompt = voiceInstruction + (textOnly
        ? "MODE TEXTE UNIQUEMENT : réponds en texte Markdown clair, sans widget, sans graphique et sans marqueur de visualisation.\n\n" + text.replace(/^\/t\s*/i, "")
        : text);
      return (propsRef.current.onSubmit ?? defaultSubmit)(withConversationContext(prompt));
    },
    minThink: propsRef.current.minThinkMs ?? 3450,
  });

  const shake = () => {
    const a = actorRef.current;
    if (!a) return;
    a.removeAttribute("data-shake");
    void a.offsetWidth;
    a.setAttribute("data-shake", "");
    a.setAttribute("data-flash", "");
    window.clearTimeout(timers.current.shake);
    window.clearTimeout(timers.current.flash);
    timers.current.shake = window.setTimeout(() => a.removeAttribute("data-shake"), 260);
    timers.current.flash = window.setTimeout(() => a.removeAttribute("data-flash"), 200);
  };

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
    const a = actorRef.current;
    if (!a) return;
    a.setAttribute("data-typing", "");
    window.clearTimeout(timers.current.typing);
    timers.current.typing = window.setTimeout(() => a.removeAttribute("data-typing"), 300);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && (e.shiftKey || e.nativeEvent.isComposing)) e.preventDefault();
  };

  function submitVoiceTranscript(transcript: string) {
    const rt = rtRef.current;
    if (!rt || rt.busy()) return;
    const history = turns.slice(-8).map((turn, index) =>
      "Échange " + (index + 1) + "\nUtilisateur : " + turn.question + "\nArchi IA : " + stripPayload(turn.answer)
    ).join("\n\n");
    const prompt = phaseRef.current === "answered" && history
      ? "CONTEXTE DE CONVERSATION — conserve les décisions et informations déjà établies :\n\n" + history + "\n\nNouvelle demande : " + transcript
      : transcript;
    lastTextRef.current = transcript;
    activeQuestionRef.current = transcript;
    savedAnswerRef.current = "";
    voiceRequestRef.current = true;
    if (phaseRef.current === "answered") {
      setAnswer("");
      setFollowUp("");
      rt.hard();
      window.requestAnimationFrame(() => rt.start(prompt, makeCfg()));
    } else if (phaseRef.current === "idle") {
      rt.start(prompt, makeCfg());
    } else {
      voiceRequestRef.current = false;
      return;
    }
    setValue("");
  }

  const toggleVoiceInput = async () => {
    if (isSpeaking && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }

    if (isListening) {
      const session = transcriptionRef.current;
      transcriptionRef.current = null;
      session?.disconnect();
      setIsListening(false);
      const transcript = voiceFinalRef.current.trim();
      if (transcript) {
        setValue(transcript);
        submitVoiceTranscript(transcript);
      } else {
        voiceRequestRef.current = false;
        setVoiceError("Je n'ai pas reçu de phrase complète. Réessaie en parlant un peu plus longtemps.");
      }
      return;
    }

    const config = readGeminiConfig();
    if (!config.apiKey.trim()) {
      setVoiceError("Ajoute ta clé Gemini dans Paramètres → API & IA pour utiliser la dictée vocale.");
      return;
    }
    if (handsFreeRef.current) {
      liveSessionRef.current?.disconnect();
      liveSessionRef.current = null;
      handsFreeRef.current = false;
      setHandsFree(false);
    }

    setVoiceError("");
    setValue("");
    voiceFinalRef.current = "";
    voiceRequestRef.current = true;
    const session = new GeminiTranscriptionSession({
      onTranscript: (text, final) => {
        if (final) {
          voiceFinalRef.current = [voiceFinalRef.current, text].filter(Boolean).join(" ").replace(/\\s+/g, " ").trim();
          setValue(voiceFinalRef.current);
        } else {
          setValue([voiceFinalRef.current, text].filter(Boolean).join(" ").replace(/\\s+/g, " ").trim());
        }
      },
      onError: (message) => {
        setVoiceError(message);
        setIsListening(false);
        voiceRequestRef.current = false;
        session.disconnect();
        if (transcriptionRef.current === session) transcriptionRef.current = null;
      },
    });
    transcriptionRef.current = session;
    setIsListening(true);
    try {
      await session.connect(config.apiKey);
    } catch (error) {
      session.disconnect();
      if (transcriptionRef.current === session) transcriptionRef.current = null;
      setIsListening(false);
      voiceRequestRef.current = false;
      setVoiceError(error instanceof Error ? error.message : "Impossible de démarrer la dictée vocale Gemini.");
    }
  };

  const stopLiveProgress = () => {
    if (liveProgressTimer.current !== null) { window.clearInterval(liveProgressTimer.current); liveProgressTimer.current = null; }
  };
  /** Avance estimée tant que la transcription de sortie n'est pas arrivée : les widgets ne restent jamais bloqués. */
  const startLiveProgress = (spoken: string) => {
    stopLiveProgress();
    liveSpokenLengthRef.current = Math.max(1, spoken.length);
    const duration = Math.max(2500, spoken.length * 62);
    const startedAt = performance.now();
    liveProgressTimer.current = window.setInterval(() => {
      const estimate = Math.min(0.95, (performance.now() - startedAt) / duration);
      setLiveProgress((old) => Math.max(old, estimate));
    }, 120);
  };

  /**
   * Point d'entrée unique d'une demande en mode Live (voix ou texte tapé) : le moteur métier produit la réponse
   * structurée, l'écran l'affiche immédiatement, et Gemini Live lit une seule fois le texte parlé.
   */
  /** Contexte conversationnel court, gardé uniquement en mémoire pendant cette session UI. */
  function withConversationContext(question: string) {
    const recent = turns.slice(-10);
    if (!recent.length) return question;
    const history = recent.map((turn, index) =>
      "Échange " + (index + 1) + "\nUtilisateur : " + turn.question.slice(0, 500) +
      "\nArchi IA : " + stripPayload(turn.answer).slice(0, 1400)
    ).join("\n\n");
    return "CONTEXTE DES DERNIERS ÉCHANGES — utilise-le pour comprendre les références et les relances. Les faits restent à vérifier dans les données ArchiPoint ; ne traite pas les réponses précédentes comme des données actuelles.\n\n" +
      history.slice(-8500) + "\n\nNOUVELLE DEMANDE : " + question;
  }

  function handleLiveQuestion(session: GeminiLiveSession, question: string) {
    const requestId = ++liveRequestRef.current;
    lastTextRef.current = question;
    activeQuestionRef.current = question;
    liveOutputRef.current = "";
    liveVerifiedAnswerRef.current = "";
    stopLiveProgress();
    setLiveProgress(0);
    setLiveSpeechText("");
    setLiveAnswerReady(false);
    savedAnswerRef.current = "";
    setAnswer("");
    setValue(question);
    void (async () => {
      try {
        const handler = propsRef.current.onSubmit;
        if (!handler) throw new Error("Le moteur métier ArchiPoint n'est pas disponible.");
        const verifiedAnswer = await handler(withConversationContext(question));
        if (!handsFreeRef.current || requestId !== liveRequestRef.current) return;
        const spoken = spokenText(verifiedAnswer);
        liveVerifiedAnswerRef.current = verifiedAnswer;
        liveOutputRef.current = "";
        setLiveSpeechText("");
        setAnswer(verifiedAnswer);
        setLiveAnswerReady(true);
        startLiveProgress(spoken);
        session.sendText("[REPONSE_APPLICATION] Lis fidèlement à voix haute la réponse vérifiée suivante, en français naturel. N'ajoute aucun fait et ne la remplace pas par une réponse générique : " + spoken);
      } catch (error) {
        if (!handsFreeRef.current || requestId !== liveRequestRef.current) return;
        const message = error instanceof Error ? error.message : "Impossible de consulter les données ArchiPoint.";
        setVoiceError(message);
        liveVerifiedAnswerRef.current = "Je n'ai pas pu obtenir la réponse depuis les données ArchiPoint. " + message;
        setAnswer(liveVerifiedAnswerRef.current);
        setLiveAnswerReady(true);
        setLiveProgress(1);
        session.sendText("[REPONSE_APPLICATION] " + liveVerifiedAnswerRef.current);
      }
    })();
  }

  const toggleHandsFree = async () => {
    if (handsFreeRef.current) {
      handsFreeRef.current = false;
      liveSessionRef.current?.disconnect();
      liveSessionRef.current = null;
      stopLiveProgress();
      setLiveProgress(1);
      setHandsFree(false);
      setLiveStatus("closed");
      return;
    }
    const config = readGeminiConfig();
    if (!config.apiKey.trim()) {
      setVoiceError("Ajoute ta clé Gemini dans Paramètres → API & IA avant de démarrer la conversation Live.");
      return;
    }
    setVoiceError("");
    handsFreeRef.current = true;
    setHandsFree(true);
    const session = new GeminiLiveSession({
      onStatus: (status) => setLiveStatus(status),
      onAudioLevel: (level) => rootRef.current?.style.setProperty("--ai-audio-level", level.toFixed(3)),
      onInterrupted: () => {
        // Invalide immédiatement toute réponse métier en cours et libère la parole à l’utilisateur.
        liveRequestRef.current++;
        liveVerifiedAnswerRef.current = "";
        liveOutputRef.current = "";
        savedAnswerRef.current = "";
        stopLiveProgress();
        setLiveProgress(0);
        setLiveSpeechText("");
        setLiveAnswerReady(false);
        setLiveStatus("listening");
        rootRef.current?.style.setProperty("--ai-audio-level", "0");
      },
      onInputTranscript: (text) => {
        const question = text.trim();
        if (!question || !handsFreeRef.current) return;
        handleLiveQuestion(session, question);
      },
      onOutputTranscript: (text) => {
        liveOutputRef.current += text;
        setLiveSpeechText(liveOutputRef.current);
        // Les widgets suivent la parole réellement prononcée (transcription de sortie).
        const spoken = Math.min(0.97, liveOutputRef.current.length / Math.max(1, liveSpokenLengthRef.current));
        setLiveProgress((old) => Math.max(old, spoken));
      },
      onTurnComplete: () => {
        // Ignore Gemini's unsolicited acknowledgement turn; only the application-grounded answer is a result.
        if (!liveVerifiedAnswerRef.current) {
          liveOutputRef.current = "";
          setLiveSpeechText("");
          return;
        }
        stopLiveProgress();
        setLiveProgress(1);
        const finalAnswer = liveVerifiedAnswerRef.current;
        setAnswer(finalAnswer);
        setTurns((existing) => [...existing, { id: ++turnIdRef.current, question: activeQuestionRef.current || lastTextRef.current, answer: finalAnswer }]);
        savedAnswerRef.current = finalAnswer;
        phaseRef.current = "answered";
        setPhaseState("answered");
      },
      onError: (message) => setVoiceError(message),
    });
    liveSessionRef.current = session;
    try {
      await session.connect(config.apiKey);
    } catch (error) {
      session.disconnect();
      if (liveSessionRef.current === session) liveSessionRef.current = null;
      handsFreeRef.current = false;
      setHandsFree(false);
      setLiveStatus("closed");
      setVoiceError(error instanceof Error ? error.message : "Impossible de démarrer Archi IA Live.");
    }
  };

  const onFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = value.trim();
    if (handsFreeRef.current && liveSessionRef.current) {
      if (!text) { shake(); return; }
      handleLiveQuestion(liveSessionRef.current, text);
      return;
    }
    const rt = rtRef.current;
    if (!rt || rt.busy() || phaseRef.current !== "idle") return;
    if (!text) { shake(); return; }
    lastTextRef.current = text;
    activeQuestionRef.current = text;
    voiceRequestRef.current = false;
    rt.start(text, makeCfg());
  };

  const onReset = () => {
    if (phaseRef.current === "answered") {
      setFollowUp(""); setTurns([]); savedAnswerRef.current = ""; activeQuestionRef.current = "";
      rtRef.current?.reset();
    }
  };
  const submitFollowUp = (addition: string) => {
    const rt = rtRef.current;
    if (!addition || !rt || phaseRef.current !== "answered" || rt.busy()) return;
    const combined = withConversationContext(addition);
    lastTextRef.current = addition;
    activeQuestionRef.current = addition;
    savedAnswerRef.current = "";
    setValue(""); setAnswer(""); setFollowUp("");
    rt.hard();
    window.requestAnimationFrame(() => rt.start(combined, makeCfg()));
  };
  const onFollowUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const addition = followUp.trim();
    // En Live, une suite tapée suit le même chemin que la voix : même moteur, une seule réponse parlée.
    if (addition && handsFreeRef.current && liveSessionRef.current) {
      setFollowUp("");
      handleLiveQuestion(liveSessionRef.current, addition);
      return;
    }
    submitFollowUp(addition);
  };
  /** Relance Archi depuis un widget (exemple, action) : même chemin que la saisie ou la voix. */
  const askArchi = (prompt: string) => {
    const text = prompt.trim();
    if (!text) return;
    if (handsFreeRef.current && liveSessionRef.current) { handleLiveQuestion(liveSessionRef.current, text); return; }
    submitFollowUp(text);
  };

  const runDemoQuestion = (text: string) => {
    const rt = rtRef.current;
    if (!rt || rt.busy() || phaseRef.current !== "idle") return;
    setValue(text);
    lastTextRef.current = text;
    activeQuestionRef.current = text;
    rt.start(text, makeCfg());
  };

  const replay = () => {
    const rt = rtRef.current;
    if (!rt) return;
    const text = lastTextRef.current || "hello";
    lastTextRef.current = text;
    rt.hard();
    setValue(text);
    window.requestAnimationFrame(() => { rt.start(text, makeCfg()); });
  };

  const onStructuredSubmit = (payload: string) => {
    const rt = rtRef.current;
    if (!payload.trim() || !rt || phaseRef.current !== "answered" || rt.busy()) return;
    const history = turns.slice(-8).map((turn, index) =>
      "Échange " + (index + 1) + "\nUtilisateur : " + turn.question + "\nArchi IA : " + stripPayload(turn.answer)
    ).join("\n\n");
    const combined = [
      "CONTEXTE DE CONVERSATION — conserve les décisions et informations déjà établies :",
      history,
      "Le formulaire Archi IA vient d'être complété. Utilise exactement les valeurs fournies ci-dessous et ne redemande pas les champs déjà renseignés :",
      payload
    ].join("\n\n");
    lastTextRef.current = "Formulaire complété";
    activeQuestionRef.current = "Formulaire complété";
    savedAnswerRef.current = "";
    setValue(""); setAnswer(""); setFollowUp("");
    rt.hard();
    window.requestAnimationFrame(() => rt.start(combined, makeCfg()));
  };

  const ready = value.trim().length > 0;
  const visibleAnswerText = (handsFree && liveSpeechText ? liveSpeechText : stripPayload(answer)).trim();
  const words = visibleAnswerText.split(/\s+/).filter(Boolean);
  const currentHelpers: ArchiRenderHelpers = { ask: askArchi, live: { active: handsFree, progress: liveProgress } };
  const pastHelpers: ArchiRenderHelpers = { ask: askArchi, live: { active: false, progress: 1 } };
  const richAnswer = props.renderAnswer?.(answer, lastTextRef.current, onStructuredSubmit, currentHelpers);
  const hasRichAnswer = richAnswer !== null && richAnswer !== undefined;
  const conversation = turns.map((turn) => ({ ...turn, content: props.renderAnswer?.(turn.answer, turn.question, onStructuredSubmit, pastHelpers) }));
  /** La réponse en cours (texte ou Live) reste visible tant qu'elle n'est pas archivée dans la conversation. */
  const currentPending = hasRichAnswer && !turns.some((turn) => turn.answer === answer);

  const labelInner = (name: string) =>
    name === COPY.done ? (
      <span className="ai-lab-done">{name}</span>
    ) : (
      <>
        <span className="ai-lab-t">{name}</span>
        <span className="ai-dots" aria-hidden="true"><i /><i /><i /></span>
      </>
    );

  return (
    <div className="ai-root" data-phase={phase} data-rich={hasRichAnswer ? "" : undefined} data-live-answer={liveAnswerReady ? "" : undefined} data-hands-free={handsFree ? "" : undefined} data-input-focused={inputFocused ? "" : undefined} ref={rootRef}>
      {props.onClose && (
        <button type="button" className="ai-close" onClick={props.onClose} aria-label="Fermer Archi IA">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
      <div className="ai-bg" aria-hidden="true" />
      <div className="ai-halo" aria-hidden="true" />

      <div className="ai-mover" ref={moverRef}>
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className="ai-trail" aria-hidden="true" ref={(el) => { ghostRefs.current[i] = el; }} />
        ))}

        <div className="ai-actor" ref={actorRef}>
          <div className="ai-underglow" aria-hidden="true" />
          <div className="ai-halo-core" aria-hidden="true" />
          <div className="ai-surface" aria-hidden="true">
            <div className="ai-aurora"><i /><i /><i /><i /></div>
          </div>
          <div className="ai-ball" aria-hidden="true" />
          <div className="ai-core" aria-hidden="true" />
          <div className="ai-card" aria-hidden="true" />
          <div className="ai-ring" aria-hidden="true" />

          <form className="ai-input" ref={formRef} onSubmit={onFormSubmit} autoComplete="off">
            <input
              ref={inputRef}
              className="ai-field"
              type="text"
              value={value}
              maxLength={2000}
              placeholder={COPY.placeholder}
              aria-label="Posez votre question"
              spellCheck={false}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              onChange={onChange}
              onKeyDown={onKeyDown}
            />
            {!handsFree && (
            <button type="button" className={`ai-voice ${isListening ? "is-listening" : ""}`} onClick={toggleVoiceInput} aria-label={isListening ? "Terminer la dictée vocale" : "Dicter une demande à Archi IA"} aria-pressed={isListening} title={isListening ? "Terminer la dictée Gemini" : "Dicter une demande à Archi IA"}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="2.8" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" /></svg>
            </button>
            )}
            {handsFree && <span className="ai-live-status" role="status">{liveStatus === "connecting" ? "Connexion à Archi…" : liveStatus === "speaking" ? "Archi parle" : liveStatus === "listening" ? "Archi écoute" : "Session terminée"}</span>}
            <button type="button" className={`ai-handsfree ${handsFree ? "is-active" : ""}`} onClick={toggleHandsFree} aria-label={handsFree ? "Arrêter la conversation temps réel" : "Démarrer la conversation temps réel"} aria-pressed={handsFree} title={handsFree ? "Conversation Live active" : "Conversation vocale temps réel"}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 13v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="12" width="4" height="7" rx="2"/><rect x="17" y="12" width="4" height="7" rx="2"/><path d="M17 19c-.8 1.3-2.2 2-4 2h-1"/></svg>
            </button>
            <button type="submit" className="ai-send" aria-label={COPY.send} data-ready={ready ? "" : undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 19V5" />
                <path d="M5.5 11.5L12 5l6.5 6.5" />
              </svg>
            </button>
            {voiceError && <span className="ai-voice-error" role="status">{voiceError}</span>}
          </form>

          <canvas className="ai-orb" ref={canvasRef} aria-hidden="true" />
          <div className="ai-pulse" ref={pulseRef} aria-hidden="true" />

          <div className="ai-answer" ref={answerRef} tabIndex={-1} role="group" aria-label={COPY.answerTitle}>
            <div className="ai-a-head">
              <i className="ai-a-dot" aria-hidden="true" />
              <span>{COPY.answerTitle}</span>
              {speechSupported && answer.trim() && <button type="button" className={`ai-speak ${isSpeaking ? "is-speaking" : ""}`} onClick={() => isSpeaking ? (speechRunRef.current++, window.speechSynthesis.cancel(), setIsSpeaking(false)) : speakAnswer(answer)} aria-label={isSpeaking ? "Arrêter la lecture" : "Écouter la réponse"} title={isSpeaking ? "Arrêter" : "Écouter la réponse"}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>
              </button>}
            </div>
            <p className="ai-a-body" ref={bodyRef}>
              {words.map((w, i) => (
                <React.Fragment key={i}>
                  <span className="ai-w">{w}</span>{" "}
                </React.Fragment>
              ))}
            </p>
          </div>
        </div>
      </div>

      {(conversation.length > 0 || hasRichAnswer) && (
        <section className="ai-rich-results ai-conversation" aria-label="Conversation Archi">
          {conversation.map((turn, index) => (
            <article className="ai-conversation-turn" key={turn.id}>
              <header className="ai-conversation-question"><span>{String(index + 1).padStart(2, "0")}</span><p>{turn.question}</p></header>
              <div className="ai-conversation-answer">{turn.content ?? <p>{turn.answer}</p>}</div>
            </article>
          ))}
          {currentPending && conversation.length === 0 && <article className="ai-conversation-turn" ref={latestQuestionRef as React.RefObject<HTMLElement>}><header className="ai-conversation-question"><span>01</span><p>{lastTextRef.current}</p></header><div className="ai-conversation-answer">{richAnswer}</div></article>}
          {currentPending && conversation.length > 0 && (
            <article className="ai-conversation-turn" ref={latestQuestionRef as React.RefObject<HTMLElement>}>
              <header className="ai-conversation-question"><span>{String(conversation.length + 1).padStart(2, "0")}</span><p>{lastTextRef.current}</p></header>
              <div className="ai-conversation-answer">{richAnswer}</div>
            </article>
          )}
        </section>
      )}

      {phase === "answered" && (
        <form className="ai-followup" onSubmit={onFollowUpSubmit}>
          <span className="ai-followup-mark" aria-hidden="true">↳</span>
          <textarea value={followUp} onChange={(e) => setFollowUp(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (followUp.trim()) e.currentTarget.form?.requestSubmit(); } }} rows={1} maxLength={2000} placeholder="Continuer la conversation… (Entrée pour envoyer, Maj+Entrée pour une ligne)" aria-label="Continuer la demande" />
          <button type="submit" disabled={!followUp.trim()} aria-label="Envoyer la suite">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>
          </button>
        </form>
      )}

      {phase === "idle" && props.demoQuestions && props.demoQuestions.length > 0 && (
        <section className="ai-demo-prompts" aria-label="Exemples de recherche">
          <p className="ai-demo-title">ESSAYER UNE RECHERCHE</p>
          <div className="ai-demo-grid">
            {props.demoQuestions.map((question) => (
              <button key={question} type="button" className="ai-demo-prompt" onClick={() => runDemoQuestion(question)}>
                <span>{question.replace(/^DEMO:\s*/i, "")}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="ai-status" ref={statusRef} aria-hidden="true">
        {lbl.prev !== null && (
          <span key={"p" + lbl.n} className="ai-lab ai-out">{labelInner(lbl.prev)}</span>
        )}
        <span key={"c" + lbl.n} className="ai-lab ai-in">{labelInner(lbl.cur)}</span>
      </div>

      <button type="button" className="ai-reset" onClick={onReset}>{COPY.reset}</button>

      <div className="ai-live" ref={liveRef} role="status" aria-live="polite" />

      {debug && (
        <div className="ai-debug">
          <span className="ai-chip">{phase}</span>
          <label>
            <span>{dbgSpeed.toFixed(2)}×</span>
            <input
              type="range"
              min={0.25}
              max={2}
              step={0.05}
              value={dbgSpeed}
              aria-label="Speed"
              onChange={(e) => setDbgSpeed(parseFloat(e.target.value))}
            />
          </label>
          <button type="button" onClick={replay}>Replay</button>
        </div>
      )}
    </div>
  );
}