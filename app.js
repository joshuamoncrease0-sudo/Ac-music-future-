"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const mf=m=>440*Math.pow(2,(m-69)/12);
const NAMES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const nname=m=>NAMES[m%12]+(Math.floor(m/12)-1);

/* ---------- Genres ---------- */
const GENRES={
 "Midwest Emo":{bpm:132,prog:["Em","C","G","D"],tone:"twinkle",bg:"#160b1e",acc:"#f472b6",acc2:"#22d3ee",scale:[64,66,67,69,71,72,74]},
 "Soul/R&B · Steve Lacy":{bpm:84,prog:["Am7","Dm7","G7","Cmaj7"],tone:"warm",bg:"#1a0f14",acc:"#fb923c",acc2:"#facc15",scale:[69,72,74,76,79,81]},
 "Rap / Trap":{bpm:72,prog:["Am","Am","F","E"],tone:"dark",bg:"#070712",acc:"#a78bfa",acc2:"#34d399",scale:[69,72,76,77,79]},
 "Pop":{bpm:112,prog:["C","G","Am","F"],tone:"bright",bg:"#0d1226",acc:"#38bdf8",acc2:"#f472b6",scale:[60,62,64,67,69,72]},
 "Shoegaze":{bpm:96,prog:["Em","G","D","A"],tone:"wash",bg:"#101018",acc:"#c4b5fd",acc2:"#f9a8d4",scale:[64,67,71,74,76]},
 "Skater Pop-Punk":{bpm:168,prog:["G","D","Em","C"],tone:"crunch",bg:"#0a1408",acc:"#a3e635",acc2:"#facc15",scale:[67,69,71,74,76,79]}
};
let genreName="Midwest Emo", G=GENRES[genreName];

/* ---------- Audio core ---------- */
let AC=null,master,verb,verbGain,delaySend,ampIn,ampOn=true;
function audio(){
 if(AC){if(AC.state==="suspended")AC.resume();return AC;}
 AC=new (window.AudioContext||window.webkitAudioContext)();
 master=AC.createGain();master.gain.value=.9;
 const comp=AC.createDynamicsCompressor();
 master.connect(comp);comp.connect(AC.destination);
 // generated impulse reverb
 verb=AC.createConvolver();
 const len=AC.sampleRate*2.2,buf=AC.createBuffer(2,len,AC.sampleRate);
 for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
 verb.buffer=buf;verbGain=AC.createGain();verbGain.gain.value=.35;
 verb.connect(verbGain);verbGain.connect(master);
 delaySend=AC.createDelay(1);delaySend.delayTime.value=.28;
 const fb=AC.createGain();fb.gain.value=.32;const dw=AC.createGain();dw.gain.value=.18;
 delaySend.connect(fb);fb.connect(delaySend);delaySend.connect(dw);dw.connect(master);
 /* Amp sim: preamp drive -> tone stack -> cabinet IR convolution (generated) */
 ampIn=AC.createGain();ampIn.gain.value=1.4;
 const drive=AC.createWaveShaper();const dc=new Float32Array(512);
 for(let i=0;i<512;i++){const x=i/256-1;dc[i]=Math.tanh(2.2*x)+0.15*Math.tanh(6*x);}
 drive.curve=dc;drive.oversample="4x";
 const bassF=AC.createBiquadFilter();bassF.type="lowshelf";bassF.frequency.value=180;bassF.gain.value=3;
 const midF=AC.createBiquadFilter();midF.type="peaking";midF.frequency.value=800;midF.Q.value=.8;midF.gain.value=-2;
 const trebF=AC.createBiquadFilter();trebF.type="highshelf";trebF.frequency.value=3200;trebF.gain.value=4;
 const cab=AC.createConvolver();const clen=Math.floor(AC.sampleRate*.09);
 const cbuf=AC.createBuffer(1,clen,AC.sampleRate),cd=cbuf.getChannelData(0);
 let lp=0;for(let i=0;i<clen;i++){const w=(Math.random()*2-1)*Math.pow(1-i/clen,1.8);lp+=.28*(w-lp);cd[i]=lp*2.4;}
 cab.buffer=cbuf;
 const cabGain=AC.createGain();cabGain.gain.value=.9;
 ampIn.connect(drive);drive.connect(bassF);bassF.connect(midF);midF.connect(trebF);trebF.connect(cab);cab.connect(cabGain);cabGain.connect(master);
 return AC;
}
function out(node,wet){node.connect(master);if(wet>0){const g=AC.createGain();g.gain.value=wet;node.connect(g);g.connect(verb);}}

/* Karplus-Strong plucked string */
function pluck(midi,vel=0.8,opts={}){
 audio();const t=AC.currentTime,f=mf(midi);
 const dur=opts.palm?0.35:2.4, sr=AC.sampleRate, N=Math.round(sr/f);
 const buf=AC.createBuffer(1,sr*dur,sr), d=buf.getChannelData(0);
 const ring=new Float32Array(N);
 for(let i=0;i<N;i++)ring[i]=Math.random()*2-1;
 const damp=opts.palm?0.90:(G.tone==="wash"?0.998:0.996);
 let idx=0;
 for(let i=0;i<d.length;i++){
   const cur=ring[idx], nxt=ring[(idx+1)%N];
   const v=damp*0.5*(cur+nxt); ring[idx]=v; d[i]=cur; idx=(idx+1)%N;
 }
 const src=AC.createBufferSource();src.buffer=buf;
 const g=AC.createGain();g.gain.value=vel*(opts.bass?0.95:0.6);
 const flt=AC.createBiquadFilter();flt.type="lowpass";
 flt.frequency.value=opts.bass?900:(G.tone==="warm"?2600:G.tone==="dark"?1800:3400+3200*vel);
 src.connect(flt);flt.connect(g);
 if(G.tone==="crunch"||opts.slap){
   const ws=AC.createWaveShaper();const curve=new Float32Array(256);
   for(let i=0;i<256;i++){const x=i/128-1;curve[i]=Math.tanh(3*x);}
   ws.curve=curve;g.disconnect();flt.connect(ws);ws.connect(g);
 }
 if(ampOn&&!opts.bass){g.connect(ampIn);const wg=AC.createGain();wg.gain.value=.22;g.connect(wg);wg.connect(verb);}
 else out(g,opts.bass?0.08:0.3);
 if(G.tone==="twinkle"||G.tone==="wash"){const s=AC.createGain();s.gain.value=.25;g.connect(s);s.connect(delaySend);}
 src.start(t);
 recordNote({type:opts.bass?"bass":"guitar",midi,vel});
 ghostReact(midi);
}
function pianoNote(midi,vel=0.8){
 audio();const t=AC.currentTime,f=mf(midi);
 const g=AC.createGain();g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(vel*.5,t+.008);
 g.gain.exponentialRampToValueAtTime(.0001,t+2.6);
 const flt=AC.createBiquadFilter();flt.type="lowpass";flt.frequency.value=G.tone==="warm"?2200:4200;
 [1,2,3,4].forEach((h,i)=>{
   const o=AC.createOscillator();o.type=i?"sine":"triangle";o.frequency.value=f*h;
   const og=AC.createGain();og.gain.value=[1,.45,.18,.07][i];
   o.connect(og);og.connect(flt);o.start(t);o.stop(t+2.7);
 });
 flt.connect(g);
 [730,1090,2440].forEach((ff,i)=>{const bp=AC.createBiquadFilter();
   bp.type="bandpass";bp.frequency.value=ff*(vStyle==="Choir"?.9:1);bp.Q.value=6;
   const bg=AC.createGain();bg.gain.value=[.5,.32,.16][i];
   flt.connect(bp);bp.connect(bg);bg.connect(g);});out(g,.35);
 recordNote({type:"piano",midi,vel});ghostReact(midi);
}
function drum(kind,vel=.9){
 audio();const t=AC.currentTime;
 if(kind==="kick"||kind==="808"){
   const o=AC.createOscillator(),g=AC.createGain();
   o.frequency.setValueAtTime(kind==="808"?90:150,t);
   o.frequency.exponentialRampToValueAtTime(kind==="808"?38:45,t+(kind==="808"?.7:.18));
   g.gain.setValueAtTime(vel,t);g.gain.exponentialRampToValueAtTime(.001,t+(kind==="808"?.8:.25));
   o.connect(g);out(g,0);o.start(t);o.stop(t+.85);
 }else{
   const len=AC.sampleRate*(kind==="hat"?.05:.18),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
   for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
   const s=AC.createBufferSource();s.buffer=buf;
   const f=AC.createBiquadFilter();f.type=kind==="hat"?"highpass":"bandpass";f.frequency.value=kind==="hat"?8000:1900;
   const g=AC.createGain();g.gain.value=vel*(kind==="hat"?.35:.7);
   s.connect(f);f.connect(g);out(g,kind==="snare"?.25:0);s.start(t);
 }
}

/* ---------- Chords ---------- */
// string order low->high E A D G B e ; -1 = muted
const CHORDS={
 "Em":{f:[0,2,2,0,0,0],root:40},"E":{f:[0,2,2,1,0,0],root:40},
 "G":{f:[3,2,0,0,0,3],root:43},"Am":{f:[-1,0,2,2,1,0],root:45},
 "C":{f:[-1,3,2,0,1,0],root:48},"D":{f:[-1,-1,0,2,3,2],root:50},
 "A":{f:[-1,0,2,2,2,0],root:45},"F":{f:[1,3,3,2,1,1],root:41},
 "Am7":{f:[-1,0,2,0,1,0],root:45},"Dm7":{f:[-1,-1,0,2,1,1],root:50},
 "G7":{f:[3,2,0,0,0,1],root:43},"Cmaj7":{f:[-1,3,2,0,0,0],root:48}
};
const OPEN=[40,45,50,55,59,64], SNAMES=["E","A","D","G","B","e"];
let fingers={}; // stringIdx -> fret
let palmMute=false, slap=false;

function currentFrets(){
 const arr=[0,0,0,0,0,0];
 for(const s in fingers)arr[s]=fingers[s];
 return arr;
}
function detectChord(){
 const arr=currentFrets();
 for(const name in CHORDS){
   const f=CHORDS[name].f;let ok=true;
   for(let s=0;s<6;s++){const want=f[s]<0?0:f[s];if(arr[s]!==want){ok=false;break;}}
   if(ok)return name;
 }
 const held=Object.keys(fingers).length;
 return held?held+" finger"+(held>1?"s":"")+" — strum it":"Open strings";
}
function renderFretboard(el,strings,frets,onTap,heldMap){
 el.innerHTML="";
 // display high string on top like looking down at guitar
 for(let si=strings.length-1;si>=0;si--){
   const row=document.createElement("div");row.className="string";
   row.innerHTML=`<span class="sname">${SNAMES[si]||""}</span>`;
   for(let fr=0;fr<=frets;fr++){
     const cell=document.createElement("div");
     cell.className="fret"+(fr===0?" open":"");
     cell.dataset.string=si;cell.dataset.fret=fr;
     if(heldMap&&heldMap[si]===fr&&fr>0)cell.innerHTML=`<span class="dot">${Object.keys(heldMap).indexOf(String(si))+1}</span>`;
     cell.addEventListener("pointerdown",e=>{e.preventDefault();onTap(si,fr,cell);});
     row.appendChild(cell);
   }
   el.appendChild(row);
 }
}
function drawGuitar(){
 renderFretboard($("#fretboard"),OPEN,5,(si,fr)=>{
   audio();
   if(fr===0){delete fingers[si];}
   else if(fingers[si]===fr){delete fingers[si];}
   else fingers[si]=fr;
   $("#chordName").textContent=detectChord();
   drawGuitar();
 },fingers);
}
function strum(dir=1,vel=.85){
 audio();const arr=currentFrets();
 const order=dir>0?[0,1,2,3,4,5]:[5,4,3,2,1,0];
 order.forEach((si,i)=>{
   setTimeout(()=>pluck(OPEN[si]+arr[si],vel*(0.85+Math.random()*.3),{palm:palmMute}),i*26);
 });
 ghostSay(pick(["okayyy that strum had FEELINGS","pretty. do it again but meaner","see? your hands already know"]));
}
/* strum zone: swipe crosses strings */
(function(){
 const z=$("#strumZone");let lastY=null,lastT=0,crossed=new Set();
 z.addEventListener("pointerdown",e=>{audio();z.setPointerCapture(e.pointerId);lastY=e.clientY;lastT=performance.now();crossed.clear();});
 z.addEventListener("pointermove",e=>{
   if(lastY===null)return;
   const rect=z.getBoundingClientRect();
   const frac=(e.clientY-rect.top)/rect.height; // 0 top .. 1 bottom
   const si=Math.max(0,Math.min(5,Math.floor(frac*6))); // top=low E? swipe down = downstrum low->high
   const now=performance.now(),speed=Math.abs(e.clientY-lastY)/Math.max(1,now-lastT);
   if(!crossed.has(si)){
     crossed.add(si);
     const arr=currentFrets();
     pluck(OPEN[si]+arr[si],Math.min(1,.45+speed*.9),{palm:palmMute});
   }
   lastY=e.clientY;lastT=now;
 });
 const end=()=>{lastY=null;};
 z.addEventListener("pointerup",end);z.addEventListener("pointercancel",end);
})();

/* ---------- Piano ---------- */
(function(){
 const p=$("#piano");const start=48,end=72; // C3..C5 two octaves
 const whites=[];for(let m=start;m<=end;m++)if(![1,3,6,8,10].includes(m%12))whites.push(m);
 whites.forEach(m=>{
   const k=document.createElement("div");k.className="wkey";k.dataset.midi=m;p.appendChild(k);
 });
 let wi=0;
 for(let m=start;m<=end;m++){
   if([1,3,6,8,10].includes(m%12)){
     const k=document.createElement("div");k.className="bkey";k.dataset.midi=m;
     k.style.left=(wi/whites.length*100)+"%";p.appendChild(k);
   }else wi++;
 }
 p.addEventListener("pointerdown",e=>{
   const k=e.target.closest("[data-midi]");if(!k)return;
   e.preventDefault();pianoNote(+k.dataset.midi,.9);
   k.classList.add("on");setTimeout(()=>k.classList.remove("on"),220);
 });
})();
function pianoChord(name){
 const c=CHORDS[name];if(!c)return;
 const root=c.root+12;const minor=/m(?!aj)/.test(name);
 const notes=[root,root+(minor?3:4),root+7,root+12];
 notes.forEach((m,i)=>setTimeout(()=>pianoNote(m,.75),i*90));
 setTimeout(()=>notes.slice().reverse().forEach((m,i)=>setTimeout(()=>pianoNote(m,.55),i*110)),520);
 ghostSay("that progression though?? instant song.");
}

/* ---------- Bass ---------- */
const BOPEN=[28,33,38,43];
function drawBass(){
 const el=$("#bassboard");el.innerHTML="";
 for(let si=3;si>=0;si--){
   const row=document.createElement("div");row.className="string";
   row.innerHTML=`<span class="sname">${["E","A","D","G"][si]}</span>`;
   for(let fr=0;fr<=7;fr++){
     const cell=document.createElement("div");cell.className="fret"+(fr===0?" open":"");
     cell.addEventListener("pointerdown",e=>{e.preventDefault();pluck(BOPEN[si]+fr,.95,{bass:true,slap});});
     row.appendChild(cell);
   }
   el.appendChild(row);
 }
}

/* ---------- Visual singing anatomy (learning) ----------
   Stylized teaching diagram, not a medical model: mouth shape,
   vocal-cord vibration, breath/airflow, and a pitch line.
   Driven by voice pads, live mic, and Ghost's harmony. */
const ANAT_TIPS={
 Pop:"Bright + forward: smile shape, lips spread, sound in the mask of the face.",
 Rock:"Open throat, jaw dropped, grit comes from breath pressure — not squeezing.",
 Scream:"WIDEST mouth, low jaw, huge airflow. Real screaming = trained technique, stop if it hurts.",
 Rap:"Rhythmic pulses: short breath bursts, mouth percussive, pitch stays in a pocket.",
 Choir:"Soft round 'oo/oh', tall space inside, gentle breath, cords barely touch.",
 Soul:"Relaxed jaw, warm open vowel, let the note glide and bloom with vibrato.",
 Mic:"That's YOU: watch your mouth shape + breath. Steady breath = steady pitch line."};
const ANAT_VOWEL={Pop:"ee → eh",Rock:"ah",Scream:"AHHH",Rap:"uh · uh · uh",Choir:"oo / oh",Soul:"oh → ah",Mic:"your vowel"};
let anat={open:0,target:0,wide:.5,cord:0,breath:0,style:"Soul",midi:69,history:[],raf:null,until:0};
function anatomySVG(){return `
<div style="display:flex;justify-content:space-between;align-items:baseline">
 <span class="anatTitle">👄 See the sound</span><span class="anatNote">—</span></div>
<svg viewBox="0 0 340 190" role="img" aria-label="Singing anatomy diagram">
 <defs><linearGradient id="skinG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe4e6"/><stop offset="1" stop-color="#fda4af"/></linearGradient>
 <linearGradient id="throatG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f1d1d"/><stop offset="1" stop-color="#450a0a"/></linearGradient></defs>
 <!-- head profile -->
 <path d="M78 12 Q132 12 138 62 L146 92 Q147 100 138 101 L132 102 Q138 112 130 118 Q136 132 122 140 Q96 156 74 142 Q52 128 54 84 Q55 30 78 12Z" fill="url(#skinG)" opacity=".95"/>
 <circle cx="112" cy="58" r="4" fill="#1f2937"/>
 <path d="M58 30 Q54 90 66 128" stroke="#a855f7" stroke-width="13" fill="none" stroke-linecap="round" opacity=".85"/>
 <!-- mouth cavity + tongue + lips -->
 <ellipse class="mouthHole" cx="126" cy="108" rx="7" ry="2" fill="#881337"/>
 <path class="tongue" d="M104 122 Q118 114 130 120 Q118 128 104 122Z" fill="#f472b6"/>
 <path class="lipTop" d="M116 102 Q128 98 140 103" stroke="#be185d" stroke-width="4" fill="none" stroke-linecap="round"/>
 <path class="jaw" d="M96 140 Q118 150 132 132" stroke="#e11d48" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>
 <!-- airway: mouth -> throat -> lungs -->
 <path d="M112 116 Q104 140 106 158" stroke="#22d3ee" stroke-width="7" fill="none" opacity=".35" stroke-linecap="round"/>
 <circle class="airDot" cx="128" cy="108" r="3" fill="#22d3ee" opacity="0"/>
 <circle class="airDot" cx="142" cy="104" r="2.4" fill="#22d3ee" opacity="0"/>
 <circle class="airDot" cx="156" cy="100" r="1.8" fill="#22d3ee" opacity="0"/>
 <!-- throat / larynx cross-section -->
 <g transform="translate(196,18)">
  <text x="42" y="0" text-anchor="middle" fill="#f7f2ff" font-size="11" font-weight="800" letter-spacing="2">THROAT</text>
  <path d="M18 8 L66 8 L58 74 L58 128 L26 128 L26 74Z" fill="url(#throatG)" opacity=".92"/>
  <path d="M26 74 Q42 62 58 74" stroke="#fda4af" stroke-width="3" fill="none" opacity=".6"/>
  <path class="cordL" d="M26 82 L42 88 L26 96Z" fill="#fbcfe8"/>
  <path class="cordR" d="M58 82 L42 88 L58 96Z" fill="#f9a8d4"/>
  <circle class="cordGlow" cx="42" cy="88" r="7" fill="#22d3ee" opacity="0"/>
  <path d="M34 128 L34 146 M50 128 L50 146" stroke="#22d3ee" stroke-width="5" opacity=".4" stroke-linecap="round"/>
  <text x="42" y="162" text-anchor="middle" fill="rgba(247,242,255,.65)" font-size="10">vocal cords vibrate</text>
 </g>
 <!-- lungs / breath -->
 <g transform="translate(282,58)">
  <path class="lungL" d="M0 0 Q-22 8 -20 44 Q-18 72 2 70 Q10 40 6 6Z" fill="#38bdf8" opacity=".55"/>
  <path class="lungR" d="M16 0 Q38 8 36 44 Q34 72 14 70 Q6 40 10 6Z" fill="#38bdf8" opacity=".55"/>
  <text x="8" y="92" text-anchor="middle" fill="rgba(247,242,255,.65)" font-size="10">breath</text>
 </g>
</svg>
<svg viewBox="0 0 340 74" role="img" aria-label="Pitch line">
 <line x1="8" y1="14" x2="332" y2="14" stroke="rgba(255,255,255,.14)"/><line x1="8" y1="37" x2="332" y2="37" stroke="rgba(255,255,255,.14)"/><line x1="8" y1="60" x2="332" y2="60" stroke="rgba(255,255,255,.14)"/>
 <text x="8" y="11" fill="rgba(247,242,255,.55)" font-size="9">high</text><text x="8" y="72" fill="rgba(247,242,255,.55)" font-size="9">low · pitch line your voice travels</text>
 <polyline class="pitchPath" fill="none" stroke="#f472b6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points=""/>
 <circle class="pitchDot" r="5" fill="#22d3ee" opacity="0"/>
</svg>
<div class="breathLabel">BREATH / AIRFLOW · <span class="vowelLabel">—</span></div>
<div class="breathTrack"><div class="breathFill"></div></div>
<div class="anatTip">Tap a voice note or sing into Live mic — mouth, cords, breath and pitch line move with the sound.</div>`;}
function buildAnatomy(){["#anatomyVoice","#anatomyLive"].forEach(s=>{const el=$(s);if(el)el.innerHTML=anatomySVG();});}
function anatFrame(){
 const now=performance.now();
 anat.open+=(anat.target-anat.open)*.22;
 if(now>anat.until)anat.target*=.86;
 anat.breath=anat.open;
 const t=now/1000, vib=Math.sin(t*(18+anat.midi*.55))*anat.open; // faster wobble = higher pitch
 $$(".anatomy").forEach(root=>{
  const q=s=>root.querySelector(s);if(!q(".mouthHole"))return;
  const ry=1.5+anat.open*15, rx=(5+anat.wide*8)*(1-anat.open*.18);
  const hole=q(".mouthHole");hole.setAttribute("ry",ry.toFixed(1));hole.setAttribute("rx",rx.toFixed(1));
  hole.setAttribute("cy",(108+anat.open*5).toFixed(1));
  q(".jaw").setAttribute("transform",`translate(0 ${(anat.open*11).toFixed(1)})`);
  q(".tongue").setAttribute("transform",`translate(0 ${(anat.open*6).toFixed(1)}) scale(1 ${(1-anat.open*.25).toFixed(2)})`);
  q(".cordL").setAttribute("transform",`translate(${(vib*2.6).toFixed(1)} 0)`);
  q(".cordR").setAttribute("transform",`translate(${(-vib*2.6).toFixed(1)} 0)`);
  q(".cordGlow").setAttribute("opacity",(anat.open*.75).toFixed(2));
  q(".cordGlow").setAttribute("r",(5+anat.open*9).toFixed(1));
  const ls=1+anat.breath*.13;
  q(".lungL").setAttribute("transform",`scale(${ls.toFixed(3)} 1)`);
  q(".lungR").setAttribute("transform",`translate(${(-(ls-1)*16).toFixed(1)} 0) scale(${ls.toFixed(3)} 1)`);
  root.querySelectorAll(".airDot").forEach((d,i)=>{
    d.setAttribute("opacity",(anat.open*(.95-i*.28)).toFixed(2));
    d.setAttribute("cx",(128+i*15+Math.sin(t*9-i)*3*anat.open).toFixed(1));});
  q(".breathFill").style.width=Math.round(anat.breath*100)+"%";
 });
 if(anat.open>.012||anat.target>.012)anat.raf=requestAnimationFrame(anatFrame);
 else{anat.open=0;anat.raf=null;}
}
function singVisual(midiFloat,style="Soul",volume=.8,durMs=850){
 anat.style=style;anat.midi=midiFloat;
 const pitchT=Math.max(0,Math.min(1,(midiFloat-52)/30)); // higher note = more open
 const styleOpen={Scream:1,Rock:.85,Soul:.68,Pop:.58,Choir:.5,Rap:.55,Mic:.65}[style]??.65;
 anat.wide={Scream:.95,Rock:.8,Pop:.95,Choir:.25,Soul:.55,Rap:.7,Mic:.6}[style]??.6;
 anat.target=Math.min(1,(.35+pitchT*.55)*styleOpen*(.55+volume*.65));
 anat.until=performance.now()+durMs;
 // pitch line history
 anat.history.push(midiFloat);if(anat.history.length>42)anat.history.shift();
 const pts=anat.history.map((m,i)=>{
   const x=10+i*(320/Math.max(1,41)), y=64-Math.max(0,Math.min(1,(m-48)/36))*52;
   return x.toFixed(0)+","+y.toFixed(0);}).join(" ");
 $$(".anatomy").forEach(root=>{
  const q=s=>root.querySelector(s);if(!q(".pitchPath"))return;
  q(".pitchPath").setAttribute("points",pts);
  const last=pts.split(" ").pop().split(",");
  const dot=q(".pitchDot");dot.setAttribute("cx",last[0]);dot.setAttribute("cy",last[1]);dot.setAttribute("opacity","1");
  q(".anatNote").textContent=nname(Math.round(midiFloat))+" · "+style;
  q(".vowelLabel").textContent="vowel: "+(ANAT_VOWEL[style]||"ah");
  q(".anatTip").textContent=ANAT_TIPS[style]||ANAT_TIPS.Soul;
 });
 if(style==="Rap"){ // rhythmic mouth pulses
   [0,1,2].forEach(i=>setTimeout(()=>{anat.target=.85;anat.until=performance.now()+130;
     if(!anat.raf)anat.raf=requestAnimationFrame(anatFrame);},i*180));
 }
 if(!anat.raf)anat.raf=requestAnimationFrame(anatFrame);
}
let ghostMouthTimer=null;
function ghostSing(midi){
 const openEl=$("#ghostMouthOpen"),mouth=$("#ghostMouth");if(!openEl)return;
 const ry=2+Math.max(0,Math.min(1,(midi-60)/24))*5;
 let n=0;clearInterval(ghostMouthTimer);
 ghostMouthTimer=setInterval(()=>{
   n++;const o=n%2?ry:ry*.35;
   openEl.setAttribute("ry",o.toFixed(1));openEl.setAttribute("opacity",n>7?"0":".95");
   if(mouth)mouth.setAttribute("opacity",n>7?"1":".25");
   if(n>7)clearInterval(ghostMouthTimer);
 },130);
}

/* ---------- Voices ---------- */
const VSTYLES=["Pop","Rock","Scream","Rap","Choir","Soul"];
let vStyle="Soul";
function voiceNote(midi){
 audio();const t=AC.currentTime;
 const semis=+$("#vPitch").value+12*(+$("#vOct").value);
 const f=mf(midi+semis), wet=+$("#vVerb").value/100;
 const g=AC.createGain();g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(.5,t+.05);
 g.gain.setValueAtTime(.5,t+.45);g.gain.exponentialRampToValueAtTime(.0001,t+.9);
 const flt=AC.createBiquadFilter();flt.type="bandpass";flt.Q.value=1.1;
 let dest=g;
 if(vStyle==="Scream"||vStyle==="Rock"){
   const ws=AC.createWaveShaper();const c=new Float32Array(256);
   for(let i=0;i<256;i++){const x=i/128-1;c[i]=Math.tanh((vStyle==="Scream"?6:3)*x);}
   ws.curve=c;g.connect(ws);dest=ws;
   if(vStyle==="Scream"){ // noise breath
     const len=AC.sampleRate*.5,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
     for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
     const s=AC.createBufferSource();s.buffer=buf;const ng=AC.createGain();ng.gain.value=.22;
     s.connect(ng);ng.connect(dest);s.start(t);
   }
 }
 if(vStyle==="Rap"){const sub=AC.createOscillator();sub.type="sine";sub.frequency.value=f/2;
   const sg=AC.createGain();sg.gain.value=.6;sub.connect(sg);sg.connect(g);sub.start(t);sub.stop(t+.6);}
 const mk=(freq,type,amp,glide)=>{
   const o=AC.createOscillator();o.type=type;
   if(glide){o.frequency.setValueAtTime(freq*.94,t);o.frequency.exponentialRampToValueAtTime(freq,t+.16);}
   else o.frequency.value=freq;
   const og=AC.createGain();og.gain.value=amp;o.connect(og);og.connect(flt);
   o.start(t);o.stop(t+1);
 };
 flt.frequency.value=vStyle==="Choir"?900:vStyle==="Rap"?700:1200;
 flt.connect(g);
 if(vStyle==="Choir"){mk(f,"sine",.8);mk(f*Math.pow(2,4/12),"sine",.55);mk(f*Math.pow(2,7/12),"sine",.55);mk(f*2,"sine",.3);}
 else if(vStyle==="Soul"){mk(f,"sine",.9,true);mk(f*2,"sine",.25,true);}
 else if(vStyle==="Pop"){mk(f,"triangle",.9);mk(f*2,"sine",.4);}
 else mk(f,"sawtooth",.7);
 out(dest,wet);
 singVisual(midi+semis,vStyle,.85,900);
 recordNote({type:"voice",midi,vel:.8});
 ghostHarmonize(midi);
}

/* ---------- Ghost companion ---------- */
let ghostMuted=false,lastGhost=0,noteCount=0;
const pick=a=>a[Math.floor(Math.random()*a.length)];
function ghostSay(txt){
 if(ghostMuted)return;
 $("#ghostBubble").textContent=txt;
}
function ghostReact(midi){
 noteCount++;
 if(ghostMuted)return;
 // taps in occasionally with a harmony, never mirrors
 if(noteCount%7===0)ghostHarmonize(midi);
 else if(noteCount%11===0)ghostSay(pick([
   "that note? chef's kiss, no notes. well. one note.",
   "you're not practicing, you're becoming dangerous",
   "okay main character energy",
   "if you mess up just call it jazz. works every time",
   "pretty!! now do it like you meant it"]));
}
function ghostHarmonize(midi){
 if(ghostMuted)return;
 const now=Date.now();if(now-lastGhost<900)return;lastGhost=now;
 const harm=midi+pick([4,7,9,12]);
 setTimeout(()=>{ // soft sine harmony, clearly her voice
   audio();const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();
   o.type="sine";o.frequency.value=mf(harm);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16,t+.06);
   g.gain.exponentialRampToValueAtTime(.0001,t+1.1);
   o.connect(g);out(g,.6);o.start(t);o.stop(t+1.2);ghostSing(harm);
 },180);
 if(Math.random()<.35)ghostSay(pick(["harmonizing, not copying. there's a difference 😌","tapped in. you're welcome","ghost note activated 👻"]));
}
$("#ghostMute").onclick=e=>{ghostMuted=!ghostMuted;e.target.textContent=ghostMuted?"Unmute her":"Mute her";
 $("#ghostBubble").textContent=ghostMuted?"fine. silent era.":"SHE'S BACK.";};
$("#ghostHide").onclick=()=>{$("#ghost").classList.add("hidden");$("#ghostShow").classList.remove("hidden");};
$("#ghostShow").onclick=()=>{$("#ghost").classList.remove("hidden");$("#ghostShow").classList.add("hidden");};

/* ---------- Jam mode ---------- */
let jamOn=false,jamTimer=null,jamBar=0;
function jamStep(){
 const beat=60/G.bpm, bar=beat*4;
 const chordName=G.prog[jamBar%G.prog.length];
 const next=G.prog[(jamBar+1)%G.prog.length];
 $("#jamChord").textContent=chordName;
 $("#jamNext").textContent="ghost next → "+next;
 $$("#jamBars span").forEach((s,i)=>s.classList.toggle("on",i===jamBar%4));
 const c=CHORDS[chordName];
 if(c){ // backing: root bass + soft chord strum
   pluck(c.root-12,.8,{bass:true});
   c.f.forEach((fr,si)=>{if(fr>=0)setTimeout(()=>pluck(OPEN[si]+fr,.32,{palm:false}),beat*1000);});
 }
 // drums per genre feel
 const trap=genreName.includes("Rap"), punk=genreName.includes("Punk");
 for(let b=0;b<4;b++){
   setTimeout(()=>drum(trap&&b===0?"808":"kick",.8),b*beat*1000);
   if(b===1||b===3)setTimeout(()=>drum("snare",.7),b*beat*1000);
   for(let h=0;h<(punk?2:2);h++)setTimeout(()=>drum("hat",.5),(b+h*.5)*beat*1000);
   if(trap)setTimeout(()=>drum("hat",.4),(b+.75)*beat*1000);
 }
 jamBar++;
 jamTimer=setTimeout(jamStep,bar*1000);
}
$("#jamToggle").onclick=e=>{
 audio();jamOn=!jamOn;
 e.target.textContent=jamOn?"⏸ Stop Jam":"▶ Start Jam";
 if(jamOn){jamBar=0;jamStep();ghostSay("groove locked. play over it, I'll guide the chords.");}
 else{clearTimeout(jamTimer);$("#jamChord").textContent="—";}
};
$("#jamBars").innerHTML="<span></span><span></span><span></span><span></span>";

/* ---------- Demo recorder ---------- */
let recording=false,recStart=0,recNotes=[];
function recordNote(n){
 if(!recording)return;
 recNotes.push({...n,t:performance.now()-recStart});
 $("#demoInfo").textContent=recNotes.length+" notes recorded…";
}
$("#recBtn").onclick=e=>{
 audio();recording=!recording;
 e.target.textContent=recording?"⏹ Stop":"● Record";
 if(recording){recNotes=[];recStart=performance.now();$("#demoInfo").textContent="Recording — go play something.";}
 else $("#demoInfo").textContent=recNotes.length+" notes. Play it back or save it.";
};
function playNotes(notes){
 audio();
 notes.forEach(n=>setTimeout(()=>{
   if(n.type==="piano")pianoNote(n.midi,n.vel);
   else if(n.type==="voice")voiceNote(n.midi);
   else pluck(n.midi,n.vel,{bass:n.type==="bass"});
 },n.t));
}
$("#playBtn").onclick=()=>{if(recNotes.length)playNotes(recNotes);else $("#demoInfo").textContent="Record something first.";};
function loadDemos(){
 const list=JSON.parse(localStorage.getItem("mfv-demos")||"[]");
 $("#demoList").innerHTML=list.map((d,i)=>`<li>${d.name} (${d.notes.length} notes, ${d.genre}) <button data-demo="${i}">▶</button></li>`).join("")||"<li>No saved demos yet.</li>";
 $$("#demoList button").forEach(b=>b.onclick=()=>playNotes(list[+b.dataset.demo].notes));
}
$("#saveBtn").onclick=()=>{
 if(!recNotes.length){$("#demoInfo").textContent="Nothing to save yet.";return;}
 const list=JSON.parse(localStorage.getItem("mfv-demos")||"[]");
 list.push({name:"Demo "+(list.length+1),genre:genreName,notes:recNotes,at:Date.now()});
 localStorage.setItem("mfv-demos",JSON.stringify(list));
 $("#demoInfo").textContent="Saved on this phone ✓";loadDemos();
 ghostSay("a demo!! future you is gonna love this");
};

/* ---------- UI wiring ---------- */
function applyGenre(name){
 genreName=name;G=GENRES[name];
 document.documentElement.style.setProperty("--bg",G.bg);
 document.documentElement.style.setProperty("--acc",G.acc);
 document.documentElement.style.setProperty("--acc2",G.acc2);
 $("#chordLocks").innerHTML=G.prog.concat(["Em","G","Am","C"]).filter((v,i,a)=>a.indexOf(v)===i)
   .map(c=>`<button class="chip" data-chord="${c}">${c}</button>`).join("");
 $$("#chordLocks button").forEach(b=>b.onclick=()=>{
   audio();fingers={};
   CHORDS[b.dataset.chord].f.forEach((fr,si)=>{if(fr>0)fingers[si]=fr;});
   $("#chordName").textContent=b.dataset.chord+" — now strum ↓";
   drawGuitar();strum(1,.7);
 });
 $("#pianoChords").innerHTML=G.prog.map(c=>`<button class="chip" data-pc="${c}">${c}</button>`).join("");
 $$("#pianoChords button").forEach(b=>b.onclick=()=>pianoChord(b.dataset.pc));
 if(jamOn){/* next bar picks up new genre */}
 ghostSay(pick([name+" era. I dressed for this.",name+"?? taste.","new genre, new personality. mine too."]));
}
$("#genre").innerHTML=Object.keys(GENRES).map(g=>`<option>${g}</option>`).join("");
$("#genre").onchange=e=>{audio();applyGenre(e.target.value);};
$$("#instRow button").forEach(b=>b.onclick=()=>{
 $$("#instRow button").forEach(x=>x.classList.toggle("sel",x===b));
 ["guitar","piano","bass","voice"].forEach(i=>$("#view-"+i).classList.toggle("hidden",i!==b.dataset.inst));
});
$$("nav button").forEach(b=>b.onclick=()=>{
 $$("nav button").forEach(x=>x.classList.toggle("sel",x===b));
 $$(".tab").forEach(t=>t.classList.toggle("active",t.id==="tab-"+b.dataset.tab));
 window.scrollTo(0,0);
});
$("#palm").onclick=e=>{palmMute=!palmMute;e.target.textContent="Palm mute: "+(palmMute?"on":"off");e.target.classList.toggle("sel",palmMute);};
$("#slap").onclick=e=>{slap=!slap;e.target.textContent="Slap: "+(slap?"on":"off");e.target.classList.toggle("sel",slap);};
$("#clearFingers").onclick=()=>{fingers={};$("#chordName").textContent="Open strings";drawGuitar();};
$("#arp").onclick=()=>{audio();const arr=currentFrets();
 [0,1,2,3,4,5,4,3].forEach((si,i)=>setTimeout(()=>pluck(OPEN[si]+arr[si],.75,{palm:palmMute}),i*170));};
$("#voiceStyles").innerHTML=VSTYLES.map(s=>`<button class="chip${s===vStyle?" sel":""}" data-vs="${s}">${s}</button>`).join("");
$$("#voiceStyles button").forEach(b=>b.onclick=()=>{
 vStyle=b.dataset.vs;
 $$("#voiceStyles button").forEach(x=>x.classList.toggle("sel",x===b));
 voiceNote(69);
});
$("#voicePads").innerHTML=[60,62,64,67,69,72,74,76].map(m=>`<button class="pad" data-vm="${m}">${nname(m)}</button>`).join("");
$$("#voicePads button").forEach(b=>b.addEventListener("pointerdown",e=>{e.preventDefault();voiceNote(+b.dataset.vm);}));
$("#unlock").onclick=()=>{
 audio();AC.resume();initTone();
 $("#status").textContent="Audio ON ✓ guitar → piano → drums → voice";
 strum(1,.8);
 setTimeout(()=>pianoNote(64,.9),650);
 setTimeout(()=>{drum("kick");drum("hat");},1200);
 setTimeout(()=>drum("snare"),1450);
 setTimeout(()=>voiceNote(69),1750);
 ghostSay("HEAR THAT? we're so back.");
};

/* ---------- Tone.js enhancement layer (CDN, native fallback) ---------- */
let toneReady=false,tonePiano=null,toneKick=null,toneHat=null,toneSnare=null,toneChorus=null;
async function initTone(){
 if(toneReady||typeof Tone==="undefined")return;
 try{
  await Tone.start();
  const verbT=new Tone.Reverb({decay:2.8,wet:.28}).toDestination();
  toneChorus=new Tone.Chorus(1.8,3.5,.35).start();
  tonePiano=new Tone.PolySynth(Tone.Synth,{oscillator:{type:"triangle8"},
    envelope:{attack:.005,decay:.4,sustain:.25,release:2.2}});
  tonePiano.connect(toneChorus);toneChorus.connect(verbT);
  toneKick=new Tone.MembraneSynth({pitchDecay:.04,octaves:7}).toDestination();
  toneSnare=new Tone.NoiseSynth({noise:{type:"pink"},envelope:{decay:.16}}).connect(verbT);
  toneHat=new Tone.MetalSynth({envelope:{attack:.001,decay:.06,release:.03},harmonicity:5.1}).toDestination();
  toneReady=true;
  $("#status").textContent="Audio ON ✓ Tone.js engine + amp sim + theory brain loaded";
 }catch(e){/* native engine still works */}
}
const _pianoNative=pianoNote;
pianoNote=function(midi,vel=.8){
 if(toneReady&&tonePiano){
   try{tonePiano.triggerAttackRelease(Tone.Frequency(midi,"midi").toNote(),"2n",undefined,vel);
   recordNote({type:"piano",midi,vel});ghostReact(midi);return;}catch(e){}
 }
 _pianoNative(midi,vel);
};
const _drumNative=drum;
drum=function(kind,vel=.9){
 if(toneReady){
   try{
     if(kind==="kick"){toneKick.triggerAttackRelease("C1","8n",undefined,vel);return;}
     if(kind==="808"){toneKick.triggerAttackRelease("A0","2n",undefined,vel);return;}
     if(kind==="snare"){toneSnare.triggerAttackRelease("16n",undefined,vel*.8);return;}
     if(kind==="hat"){toneHat.triggerAttackRelease("G6","32n",undefined,vel*.5);return;}
   }catch(e){}
 }
 _drumNative(kind,vel);
};

/* ---------- Tonal.js theory brain: ghost prediction + in-key harmony ---------- */
function genreScaleMidis(){
 if(typeof Tonal!=="undefined"){
   try{
     const root=CHORDS[G.prog[0]]?NAMES[CHORDS[G.prog[0]].root%12]:"E";
     const minor=/m(?!aj)/.test(G.prog[0]);
     const sc=Tonal.Scale.get(root+" "+(minor?"minor pentatonic":"major pentatonic"));
     if(sc&&sc.notes&&sc.notes.length)
       return sc.notes.map(n=>Tonal.Note.midi(n+"4")).filter(Boolean);
   }catch(e){}
 }
 return G.scale;
}
function ghostNextNotes(fromMidi){
 const scale=genreScaleMidis();
 const near=scale.map(m=>m+12*Math.round((fromMidi-m)/12));
 return near.filter(m=>m>fromMidi&&m<=fromMidi+12).slice(0,3);
}
const _ghostHarmNative=ghostHarmonize;
ghostHarmonize=function(midi){
 if(ghostMuted)return;
 const now=Date.now();if(now-lastGhost<900)return;lastGhost=now;
 const scale=genreScaleMidis();
 const cands=[];
 scale.forEach(m=>{for(let o=-1;o<=1;o++){const c=m+12*o+12;
   if(c>midi+2&&c<=midi+14)cands.push(c);}});
 const harm=cands.length?pick(cands):midi+7;
 setTimeout(()=>{
   audio();const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();
   o.type="sine";o.frequency.value=mf(harm);
   const vib=AC.createOscillator(),vg=AC.createGain();
   vib.frequency.value=5.4;vg.gain.value=mf(harm)*.006;vib.connect(vg);vg.connect(o.frequency);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16,t+.06);
   g.gain.exponentialRampToValueAtTime(.0001,t+1.2);
   o.connect(g);out(g,.6);o.start(t);vib.start(t);o.stop(t+1.3);vib.stop(t+1.3);
 },180);
 if(Math.random()<.35)ghostSay(pick(["in-key harmony. theory brain engaged 🧠","tapped in, on scale, obviously","ghost note → "+nname(harm)+" 👻"]));
};

/* ---------- Live instrument mic: Pitchy (McLeod) + autocorrelation fallback ---------- */
let micOn=false,micStream=null,micRAF=null,pitchDetector=null,lastLiveNote=-1,lastLiveAt=0;
function autocorrPitch(buf,sr){
 let rms=0;for(let i=0;i<buf.length;i++)rms+=buf[i]*buf[i];
 rms=Math.sqrt(rms/buf.length);if(rms<.012)return[-1,0];
 let best=-1,bestCorr=0;
 for(let lag=Math.floor(sr/800);lag<Math.floor(sr/60);lag++){
   let c=0;for(let i=0;i<buf.length-lag;i+=2)c+=buf[i]*buf[i+lag];
   if(c>bestCorr){bestCorr=c;best=lag;}
 }
 return best>0?[sr/best,Math.min(1,bestCorr/(rms*rms*buf.length/2))]:[-1,0];
}
async function toggleMic(){
 const btn=$("#micToggle");
 if(micOn){micOn=false;cancelAnimationFrame(micRAF);
   if(micStream)micStream.getTracks().forEach(t=>t.stop());
   btn.textContent="🎤 Start Listening";$("#tunerNote").textContent="—";
   $("#tunerCents").textContent="mic off";return;}
 audio();
 try{
   micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
 }catch(e){
   $("#tunerCents").textContent="Mic blocked — allow microphone in browser settings, use headphones.";
   ghostSay("mic said no. check permissions, I believe in you");return;
 }
 const src=AC.createMediaStreamSource(micStream);
 const analyser=AC.createAnalyser();analyser.fftSize=4096;src.connect(analyser);
 const buf=new Float32Array(analyser.fftSize);
 if(!pitchDetector){
   try{const mod=await import("https://esm.sh/pitchy@4");
     pitchDetector=mod.PitchDetector.forFloat32Array(analyser.fftSize);
   }catch(e){pitchDetector=null;}
 }
 micOn=true;btn.textContent="⏹ Stop Listening";
 ghostSay("I'M LISTENING. play your real guitar. no pressure 😌");
 const loop=()=>{
   if(!micOn)return;
   analyser.getFloatTimeDomainData(buf);
   let freq=-1,clarity=0;
   if(pitchDetector){[freq,clarity]=pitchDetector.findPitch(buf,AC.sampleRate);}
   else{[freq,clarity]=autocorrPitch(buf,AC.sampleRate);}
   if(freq>55&&freq<1200&&clarity>.82){
     const midiFloat=69+12*Math.log2(freq/440);
     const midi=Math.round(midiFloat),cents=Math.round((midiFloat-midi)*100);
     $("#tunerNote").textContent=nname(midi);
     $("#tunerCents").textContent=(cents>0?"+":"")+cents+" cents "+(Math.abs(cents)<8?"✓ in tune":cents>0?"(sharp)":"(flat)");
     $("#tunerNeedle").style.left=(50+Math.max(-50,Math.min(50,cents)))+"%";
     let rms=0;for(let i=0;i<buf.length;i+=4)rms+=buf[i]*buf[i];
     rms=Math.sqrt(rms/(buf.length/4));
     singVisual(midiFloat,"Mic",Math.min(1,rms*7),260);
     const now=Date.now();
     if(midi!==lastLiveNote&&now-lastLiveAt>350){
       lastLiveNote=midi;lastLiveAt=now;
       recordNote({type:"guitar",midi,vel:.8});
       ghostHarmonize(midi);
       const nx=ghostNextNotes(midi);
       $("#liveGhost").textContent="ghost future → "+nx.map(nname).join(" · ");
     }
   }
   micRAF=requestAnimationFrame(loop);
 };
 loop();
}
$("#micToggle").onclick=toggleMic;
$("#ampToggle").onclick=e=>{ampOn=!ampOn;
 e.target.textContent="Amp sim: "+(ampOn?"on":"off");e.target.classList.toggle("sel",ampOn);};

buildAnatomy();drawGuitar();drawBass();applyGenre(genreName);loadDemos();
