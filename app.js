"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const mf=m=>440*Math.pow(2,(m-69)/12);
const NAMES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const nname=m=>NAMES[m%12]+(Math.floor(m/12)-1);
var mutedStrings=new Set(),latchedChord=null; /* early: guitar init runs before late guitar section */

/* ---------- Genres ---------- */
const GENRES={
 "Midwest Emo":{bpm:132,prog:["Em","C","G","D"],tone:"twinkle",bg:"#101012",acc:"#c8a24a",acc2:"#a8893c",scale:[64,66,67,69,71,72,74]},
 "Soul/R&B · Steve Lacy":{bpm:84,prog:["Am7","Dm7","G7","Cmaj7"],tone:"warm",bg:"#111010",acc:"#c08a4a",acc2:"#bfa05a",scale:[69,72,74,76,79,81]},
 "Rap / Trap":{bpm:72,prog:["Am","Am","F","E"],tone:"dark",bg:"#0e0e11",acc:"#9a8fb0",acc2:"#8fae7e",scale:[69,72,76,77,79]},
 "Pop":{bpm:112,prog:["C","G","Am","F"],tone:"bright",bg:"#0f1013",acc:"#8fa3b0",acc2:"#c8a24a",scale:[60,62,64,67,69,72]},
 "Shoegaze":{bpm:96,prog:["Em","G","D","A"],tone:"wash",bg:"#101012",acc:"#a79db5",acc2:"#b08a94",scale:[64,67,71,74,76]},
 "Skater Pop-Punk":{bpm:168,prog:["G","D","Em","C"],tone:"crunch",bg:"#0f110e",acc:"#9aa86a",acc2:"#bfa05a",scale:[67,69,71,74,76,79]},
 "Math Rock":{bpm:142,prog:["Em7","Cmaj7","G","D"],tone:"twinkle",bg:"#0f1110",acc:"#b7a86a",acc2:"#8fae7e",scale:[64,66,67,69,71,72,74]},
 "Jazz / Neo-Soul":{bpm:76,prog:["Dm7","G7","Cmaj7","Am7"],tone:"warm",bg:"#11100e",acc:"#c8a24a",acc2:"#a8893c",scale:[62,65,67,69,72,74]},
 "Funk":{bpm:104,prog:["Em7","Em7","A7","B7"],tone:"bright",bg:"#100f0e",acc:"#c08a4a",acc2:"#bfa05a",scale:[64,67,69,70,71,74]},
 "Blues":{bpm:88,prog:["E7","A7","E7","B7"],tone:"warm",bg:"#0f0f12",acc:"#9a8fb0",acc2:"#c8a24a",scale:[64,67,69,70,71,74]},
 "Lo-Fi":{bpm:72,prog:["Fmaj7","Em7","Dm7","Cmaj7"],tone:"wash",bg:"#101010",acc:"#b08a94",acc2:"#c8a24a",scale:[65,69,72,74,76]},
 "Gospel":{bpm:92,prog:["C","F","Am","G"],tone:"warm",bg:"#11100d",acc:"#d8b45e",acc2:"#bfa05a",scale:[60,62,64,67,69,72]},
 "Country / Americana":{bpm:116,prog:["G","C","D","Em"],tone:"bright",bg:"#100f0d",acc:"#bfa05a",acc2:"#9aa86a",scale:[67,69,71,74,76]},
 "Metal":{bpm:150,prog:["Em","Em","C","D"],tone:"crunch",bg:"#0d0d0f",acc:"#a8a49c",acc2:"#c0453e",scale:[64,66,67,69,71,72]},
 "EDM / House":{bpm:124,prog:["Am","F","C","G"],tone:"bright",bg:"#0e0f12",acc:"#8fa3b0",acc2:"#c8a24a",scale:[69,72,74,76,79]},
 "Reggae / Dub":{bpm:70,prog:["Am","G","F","E"],tone:"wash",bg:"#0f110e",acc:"#8fae7e",acc2:"#c8a24a",scale:[69,72,74,76,79]}
};
let genreName="Midwest Emo", G=GENRES[genreName];

/* ---------- Audio core ---------- */
let AC=null,master,verb,verbGain,delaySend,delayWet,ampIn,ampOn=true,analyser,widthGain,driveGain,fxIn,fxOut,brightFilter;
const MIX={master:.85,verb:.30,delay:.18,drive:.35,width:.32}; /* calmer defaults: less wash, less harsh drive */
function audio(){
 if(AC){if(AC.state==="suspended")AC.resume();return AC;}
 AC=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
 /* Pro master chain: bus -> glue saturation -> stereo width -> glue comp -> limiter-ish comp -> analyser -> out */
 master=AC.createGain();master.gain.value=MIX.master;
 const glue=AC.createWaveShaper();const gc=new Float32Array(1024);
 for(let i=0;i<1024;i++){const x=i/512-1;gc[i]=Math.tanh(1.35*x)/Math.tanh(1.35)*.94+.06*x*x*x;}
 glue.curve=gc;glue.oversample="4x";
 const comp=AC.createDynamicsCompressor();
 comp.threshold.value=-20;comp.knee.value=24;comp.ratio.value=2.1;comp.attack.value=.012;comp.release.value=.24; /* gentle glue, keep punch */
 const limiter=AC.createDynamicsCompressor();
 limiter.threshold.value=-1.4;limiter.knee.value=0;limiter.ratio.value=16;limiter.attack.value=.001;limiter.release.value=.09;
 analyser=AC.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.72;
 /* stereo width: Haas side delay blended under the dry bus, fader-controlled */
 const widthDelay=AC.createDelay(.05);widthDelay.delayTime.value=.011;
 const widthFilter=AC.createBiquadFilter();widthFilter.type="highpass";widthFilter.frequency.value=320;
 widthGain=AC.createGain();widthGain.gain.value=MIX.width*.5;
 const merge=AC.createGain();
 const tiltLo=AC.createBiquadFilter();tiltLo.type="lowshelf";tiltLo.frequency.value=140;tiltLo.gain.value=.6;
 const tiltHi=AC.createBiquadFilter();brightFilter=tiltHi;tiltHi.type="highshelf";tiltHi.frequency.value=7200;tiltHi.gain.value=.8; /* less brittle top */
 master.connect(tiltLo);tiltLo.connect(tiltHi);
 fxIn=AC.createGain();fxOut=AC.createGain();
 tiltHi.connect(fxIn);fxIn.connect(fxOut);fxOut.connect(glue);glue.connect(merge);
 buildFx();
 glue.connect(widthDelay);widthDelay.connect(widthFilter);widthFilter.connect(widthGain);widthGain.connect(merge);
 const dcBlock=AC.createBiquadFilter();dcBlock.type='highpass';dcBlock.frequency.value=26;merge.connect(dcBlock);dcBlock.connect(comp);comp.connect(limiter);limiter.connect(analyser);analyser.connect(AC.destination);
 /* Richer stereo reverb: decorrelated L/R impulses, early-reflection taps, HF damping in the tail */
 verb=AC.createConvolver();
 const len=Math.floor(AC.sampleRate*3.1),buf=AC.createBuffer(2,len,AC.sampleRate);
 for(let c=0;c<2;c++){const d=buf.getChannelData(c);let lp=0;
   const taps=c?[.013,.027,.041,.067]:[.011,.023,.037,.059];
   for(let i=0;i<len;i++){const t=i/AC.sampleRate;
     const decay=Math.exp(-t*2.6)*(1-Math.exp(-t*90));
     const w=(Math.random()*2-1);lp+=.16*(w-lp); /* damped tail */
     let v=(w*.35+lp*1.15)*decay;
     for(const tap of taps){const ti=Math.floor(tap*AC.sampleRate);if(i===ti)v+=(c?-.5:.55)*(1-tap*6);}
     d[i]=v*.62;}}
 verb.buffer=buf;verbGain=AC.createGain();verbGain.gain.value=MIX.verb;
 const verbTone=AC.createBiquadFilter();verbTone.type="lowpass";verbTone.frequency.value=5200;
 verb.connect(verbTone);verbTone.connect(verbGain);verbGain.connect(master);
 /* tempo-feel delay: filtered feedback so repeats darken like tape */
 delaySend=AC.createDelay(1.2);delaySend.delayTime.value=.34;
 const fbFilter=AC.createBiquadFilter();fbFilter.type="lowpass";fbFilter.frequency.value=2600;
 const fb=AC.createGain();fb.gain.value=.28;delayWet=AC.createGain();delayWet.gain.value=MIX.delay*.6;
 delaySend.connect(fbFilter);fbFilter.connect(fb);fb.connect(delaySend);
 delaySend.connect(delayWet);delayWet.connect(master);
 startScope();preloadSamples();
 /* Amp sim: preamp drive -> tone stack -> cabinet IR convolution (generated) */
 ampIn=AC.createGain();ampIn.gain.value=.7+MIX.drive*1.6;driveGain=ampIn;
 const drive=AC.createWaveShaper();const dc=new Float32Array(512);
 for(let i=0;i<512;i++){const x=i/256-1;dc[i]=Math.tanh(1.7*x)+0.08*Math.tanh(5*x);}
 drive.curve=dc;drive.oversample="4x";
 const bassF=AC.createBiquadFilter();bassF.type="lowshelf";bassF.frequency.value=180;bassF.gain.value=3;
 const midF=AC.createBiquadFilter();midF.type="peaking";midF.frequency.value=800;midF.Q.value=.8;midF.gain.value=-2;
 const trebF=AC.createBiquadFilter();trebF.type="highshelf";trebF.frequency.value=3200;trebF.gain.value=2;
 const cab=AC.createConvolver();const clen=Math.floor(AC.sampleRate*.09);
 const cbuf=AC.createBuffer(1,clen,AC.sampleRate),cd=cbuf.getChannelData(0);
 let lp=0;for(let i=0;i<clen;i++){const w=(Math.random()*2-1)*Math.pow(1-i/clen,1.8);lp+=.28*(w-lp);cd[i]=lp*2.4;}
 cab.buffer=cbuf;
 const cabGain=AC.createGain();cabGain.gain.value=.9;
 ampIn.connect(drive);drive.connect(bassF);bassF.connect(midF);midF.connect(trebF);trebF.connect(cab);cab.connect(cabGain);cabGain.connect(typeof channelIn==="function"?channelIn("guitar"):master);
 return AC;
}
function out(node,wet,channel){
 const dest=(channel&&typeof channelIn==="function")?channelIn(channel):master;
 node.connect(dest);
 if(wet>0){const g=AC.createGain();g.gain.value=wet;node.connect(g);g.connect(verb);}
}

/* Karplus-Strong plucked string */
let palmPressure=.55;
function pluck(midi,vel=0.8,opts={}){
 audio();
 if(!opts.harmonic&&!opts.slap&&typeof playSampled==="function"){
   const set=opts.bass?"bass":(G.tone==="warm"?"guitarNylon":(G.tone==="twinkle"||G.tone==="bright"||G.tone==="wash"?"guitarSteel":"guitarClean"));
   const v=playSampled(set,midi,humVel(vel,.07),{amp:!opts.bass,channel:opts.bass?"bass":"guitar",gain:opts.bass?.95:.8,
     wet:opts.bass?.1:(opts.palm?.04:.26),release:opts.palm?(.14+.35*(1-(opts.palmAmt??palmPressure))):(opts.bass?2.2:3.0),delay:opts.delay||0,dark:opts.palm?(opts.palmAmt??palmPressure):0});
   if(v){if(!opts.noRecord)recordNote({type:opts.bass?"bass":"guitar",midi,vel});
     if(!opts.noGhost)ghostReact(midi);return v;}
 }
 const t=AC.currentTime+(opts.delay||0),f=mf(midi);
 const palmAmt=opts.palm?(opts.palmAmt??palmPressure):0;
 const dur=opts.palm?0.16+0.5*(1-palmAmt):(opts.harmonic?2.8:2.4), sr=AC.sampleRate, N=Math.round(sr/f);
 const buf=AC.createBuffer(1,sr*dur,sr), d=buf.getChannelData(0);
 const ring=new Float32Array(N);
 const pickAt=Math.max(2,Math.floor(N*.16));let lpN=0;
 for(let i=0;i<N;i++){const tri=i<pickAt?i/pickAt:1-(i-pickAt)/Math.max(1,N-pickAt);
   const w=Math.random()*2-1;lpN+=(.25+.65*vel)*(w-lpN);
   ring[i]=(tri-.5)*1.1*(.55+.45*vel)+lpN*.38*vel;}
 const damp=opts.palm?0.86+0.10*(1-palmAmt):(opts.harmonic?0.9985:(G.tone==="wash"?0.998:0.996));
 let idx=0;
 for(let i=0;i<d.length;i++){
   const cur=ring[idx], nxt=ring[(idx+1)%N];
   const v=damp*0.5*(cur+nxt); ring[idx]=v; d[i]=cur; idx=(idx+1)%N;
 }
 const src=AC.createBufferSource();src.buffer=buf;
 const g=AC.createGain();g.gain.value=vel*(opts.bass?0.95:0.6);
 const flt=AC.createBiquadFilter();flt.type="lowpass";
 flt.frequency.value=opts.harmonic?5200:(opts.bass?900:(G.tone==="warm"?2600:G.tone==="dark"?1800:3400+3200*vel))*(opts.palm?1-.55*palmAmt:1);
 src.connect(flt);
 /* acoustic body resonance + air, scaled down for bass */
 const body1=AC.createBiquadFilter();body1.type="peaking";body1.frequency.value=opts.bass?90:105;body1.Q.value=1.4;body1.gain.value=opts.bass?2:3.2;
 const body2=AC.createBiquadFilter();body2.type="peaking";body2.frequency.value=opts.bass?220:420;body2.Q.value=1.1;body2.gain.value=1.6;
 flt.connect(body1);body1.connect(body2);body2.connect(g);
 if(G.tone==="crunch"||opts.slap){
   const ws=AC.createWaveShaper();const curve=new Float32Array(256);
   for(let i=0;i<256;i++){const x=i/128-1;curve[i]=Math.tanh(3*x);}
   ws.curve=curve;g.disconnect();flt.connect(ws);ws.connect(g);
 }
 if(ampOn&&!opts.bass){g.connect(ampIn);const wg=AC.createGain();wg.gain.value=.22;g.connect(wg);wg.connect(verb);}
 else out(g,opts.bass?0.08:0.3,opts.bass?"bass":"guitar");
 if(G.tone==="twinkle"||G.tone==="wash"){const s=AC.createGain();s.gain.value=.25;g.connect(s);s.connect(delaySend);}
 /* velocity layer: pick/finger transient + body thump scale with how hard you hit */
 if(vel>.25&&!opts.harmonic){const pk=AC.createBufferSource();pk.buffer=noiseBuf(.03);
   const pf=AC.createBiquadFilter();pf.type="bandpass";pf.frequency.value=opts.bass?900:2400+2600*vel;pf.Q.value=1.1;
   const pg=AC.createGain();pg.gain.setValueAtTime(vel*(opts.bass?.30:.16),t);
   pg.gain.exponentialRampToValueAtTime(.0001,t+.035);
   pk.connect(pf);pf.connect(pg);pg.connect(g);pk.start(t);}
 src.start(t);
 if(opts.harmonic){ // bell-like octave partial over the string
   const o=AC.createOscillator(),og=AC.createGain();o.type="sine";o.frequency.value=f*2;
   og.gain.setValueAtTime(vel*.22,t);og.gain.exponentialRampToValueAtTime(.0001,t+2.2);
   o.connect(og);out(og,.45,"guitar");o.start(t);o.stop(t+2.3);
 }
 if(!opts.noRecord)recordNote({type:opts.bass?"bass":"guitar",midi,vel});
 if(!opts.noGhost)ghostReact(midi);
 // expressive voice handle: bend / vibrato / slide via playbackRate
 const voice={src,gain:g,baseMidi:midi,bend:0,vibDepth:0,vibPhase:0,stopped:false,
   setSemis(semi,glide=.03){this.bend=semi;
     src.playbackRate.setTargetAtTime(Math.pow(2,semi/12),AC.currentTime,glide);},
   slideTo(newMidi){this.setSemis(newMidi-this.baseMidi,.055);},
   stop(fade=.12){if(this.stopped)return;this.stopped=true;
     try{g.gain.setTargetAtTime(.0001,AC.currentTime,fade/3);src.stop(AC.currentTime+fade+.05);}catch(e){}}};
 voice._vibTimer=setInterval(()=>{
   if(voice.stopped||voice.vibDepth<.01)return;
   voice.vibPhase+=.55;
   const semi=voice.bend+Math.sin(voice.vibPhase)*voice.vibDepth;
   src.playbackRate.setTargetAtTime(Math.pow(2,semi/12),AC.currentTime,.018);
 },30);
 setTimeout(()=>clearInterval(voice._vibTimer),(dur+1)*1000);
 return voice;
}
let sustainOn=false;
function pianoNote(midi,vel=0.8,opts={}){
 audio();const t=AC.currentTime,f=mf(midi);
 const g=AC.createGain();g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(vel*.5,t+.008);
 g.gain.exponentialRampToValueAtTime(.0001,t+(opts.sustain||sustainOn?5.2:2.6));
 const flt=AC.createBiquadFilter();flt.type="lowpass";flt.frequency.value=G.tone==="warm"?2200:4200;
 [1,2,3,4].forEach((h,i)=>{
   const o=AC.createOscillator();o.type=i?"sine":"triangle";o.frequency.value=f*h*(1+(i?0:(Math.random()-.5)*.0006));
   const og=AC.createGain();og.gain.value=[1,.45,.18,.07][i];
   o.connect(og);og.connect(flt);o.start(t);o.stop(t+(opts.sustain||sustainOn?5.4:2.7));
 });
 flt.connect(g);
 /* hammer/felt transient, velocity-layered */
 const hm=AC.createBufferSource();hm.buffer=noiseBuf(.04);
 const hf=AC.createBiquadFilter();hf.type="bandpass";hf.frequency.value=1400+1800*vel;hf.Q.value=.9;
 const hg=AC.createGain();hg.gain.setValueAtTime(vel*.12,t);hg.gain.exponentialRampToValueAtTime(.0001,t+.05);
 hm.connect(hf);hf.connect(hg);hg.connect(g);hm.start(t);
 [730,1090,2440].forEach((ff,i)=>{const bp=AC.createBiquadFilter();
   bp.type="bandpass";bp.frequency.value=ff*(vStyle==="Choir"?.9:1);bp.Q.value=6;
   const bg=AC.createGain();bg.gain.value=[.5,.32,.16][i];
   flt.connect(bp);bp.connect(bg);bg.connect(g);});out(g,.35,"keys");
 recordNote({type:"piano",midi,vel});ghostReact(midi);
}
/* ---------- Realistic layered drum kit ----------
   Every drum = transient click + body resonance + noise shell.
   Genre kits reshape tuning, decay, brightness, room. */
let kitName="emo", hatOpen=false;
const KITS={
 emo:{kick:[132,44,.30],snare:[196,.20,1900],tom:[150,118,92],room:.30,bright:1,hatDecay:.055,label:"Emo"},
 rock:{kick:[148,46,.34],snare:[205,.24,2100],tom:[165,128,98],room:.38,bright:1.08,hatDecay:.07,label:"Rock"},
 soul:{kick:[118,42,.38],snare:[178,.17,1650],tom:[138,108,84],room:.24,bright:.86,hatDecay:.045,label:"Soul"},
 trap:{kick:[96,36,.85],snare:[220,.13,2400],tom:[120,94,72],room:.14,bright:1.18,hatDecay:.035,label:"Trap"}
};
const activeCymbals=new Set();
function noiseBuf(dur){
 const len=Math.max(1,Math.floor(AC.sampleRate*dur)),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
 let last=0;
 for(let i=0;i<len;i++){const w=Math.random()*2-1;last=.72*last+.28*w;d[i]=(w*.65+last*.7)*(1-i/len*.25);}
 return buf;
}
function drumLayer({type="sine",f0,f1,dur,vel,filterType,filterFreq,q=0.8,wet=0,when=0,curve=3}){
 const t=AC.currentTime+when;
 const g=AC.createGain();
 g.gain.setValueAtTime(Math.max(.0001,vel),t);
 g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 let src;
 if(type==="noise"){
   src=AC.createBufferSource();src.buffer=noiseBuf(dur+.05);
 }else{
   src=AC.createOscillator();src.type=type;
   src.frequency.setValueAtTime(f0,t);
   if(f1)src.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+Math.min(dur,.22));
 }
 let node=src;
 if(filterType){
   const f=AC.createBiquadFilter();f.type=filterType;f.frequency.value=filterFreq;f.Q.value=q;
   src.connect(f);node=f;
 }
 node.connect(g);out(g,wet,"drums");
 src.start(t);src.stop(t+dur+.08);
 return g;
}
function chokeCymbals(){
 activeCymbals.forEach(g=>{try{g.gain.cancelScheduledValues(AC.currentTime);
   g.gain.setTargetAtTime(.0001,AC.currentTime,.018);}catch(e){}});
 activeCymbals.clear();
 ghostSay("choked. dramatic. I respect it.");
}
function drum(kind,vel=.9,opts={}){
 audio();const K=KITS[kitName]||KITS.emo,when=opts.delay||0;
 if(kitName!=="trap"&&DRUM_SAMPLES[kind]&&typeof playDrumSample==="function"
    &&playDrumSample(kind,humVel(vel,.08),when)){
   /* quiet synth layer underneath for body/room */
   if(kind==="kick"||kind==="snare")drumLayer({f0:kind==="kick"?120:190,f1:kind==="kick"?44:140,
     dur:kind==="kick"?.28:.16,vel:vel*.28,when,wet:K.room*.6});
   if(!opts.noRecord)recordNote({type:"drum",kind,midi:36,vel});
   if(!opts.noGhost)ghostReact(48,"drum");
   return;
 }
 vel=Math.max(.03,Math.min(1.15,vel));
 const room=K.room,br=K.bright;
 if(kind==="choke"){chokeCymbals();return;}
 if(kind==="kick"||kind==="808"){
   const trap808=kind==="808"||kitName==="trap";
   drumLayer({f0:trap808?96:K.kick[0],f1:trap808?34:K.kick[1],dur:trap808?.9:K.kick[2],vel:vel*1.05,when});
   drumLayer({type:"noise",dur:.025,vel:vel*.5,filterType:"highpass",filterFreq:1800*br,when}); // beater click
   drumLayer({f0:420,f1:180,dur:.05,vel:vel*.22,when}); // shell knock
 }else if(kind==="snare"||kind==="rim"){
   const rim=kind==="rim";
   drumLayer({f0:rim?520:K.snare[0],f1:rim?340:K.snare[0]*.72,dur:rim?.07:K.snare[1],vel:vel*.75,when,wet:room*.5});
   drumLayer({type:"noise",dur:rim?.05:.19,vel:vel*.85,filterType:"bandpass",filterFreq:(rim?3200:K.snare[2])*br,q:.7,when,wet:room});
   drumLayer({type:"noise",dur:.035,vel:vel*.55,filterType:"highpass",filterFreq:5200*br,when}); // stick attack
   drumLayer({type:"noise",dur:.28,vel:vel*.16,filterType:"bandpass",filterFreq:3400*br,q:2.2,when:when+.012,wet:room}); // wires buzz
 }else if(kind.startsWith("tom")){
   const idx=kind==="tomHi"?0:kind==="tomMid"?1:2,f=K.tom[idx];
   drumLayer({f0:f*1.25,f1:f*.82,dur:.42-idx*.04,vel:vel*.95,when,wet:room*.7});
   drumLayer({f0:f*2.7,f1:f*1.8,dur:.12,vel:vel*.28,when});
   drumLayer({type:"noise",dur:.03,vel:vel*.35,filterType:"bandpass",filterFreq:2400*br,when});
 }else if(kind==="hat"||kind==="openHat"){
   const open=kind==="openHat"||hatOpen,dur=open?.42:K.hatDecay;
   [6120,8450,10800,13900].forEach((f,i)=>
     drumLayer({type:"square",f0:f*br,dur:dur*(1-i*.13),vel:vel*(.16-i*.025),filterType:"highpass",filterFreq:6800*br,when}));
   drumLayer({type:"noise",dur,vel:vel*.30,filterType:"highpass",filterFreq:7800*br,when});
 }else if(kind==="crash"||kind==="ride"){
   const ride=kind==="ride",dur=ride?1.5:2.1;
   const gains=[];
   [4210,5630,7310,9640,12400,15800].forEach((f,i)=>{
     gains.push(drumLayer({type:"square",f0:f*br*(ride?.92:1),dur:dur*(1-i*.09),
       vel:vel*(ride?.10:.15)*(1-i*.1),filterType:"highpass",filterFreq:4600*br,when,wet:room*.8}));
   });
   gains.push(drumLayer({type:"noise",dur,vel:vel*(ride?.20:.42),filterType:"highpass",filterFreq:5200*br,when,wet:room}));
   if(ride)drumLayer({f0:612,f1:588,dur:.16,vel:vel*.20,filterType:"bandpass",filterFreq:620,q:8,when}); // bell ping
   else drumLayer({type:"noise",dur:.05,vel:vel*.5,filterType:"highpass",filterFreq:3000*br,when}); // stick crash attack
   gains.forEach(g=>activeCymbals.add(g));
   setTimeout(()=>gains.forEach(g=>activeCymbals.delete(g)),dur*1000+200);
 }
 if(!opts.noRecord)recordNote({type:"drum",kind,midi:36,vel});
 if(!opts.noGhost)ghostReact(48,"drum");
}
function drumTechnique(kind,vel,tech){
 audio();
 if(tech==="ghost")drum(kind,vel*.28);
 else if(tech==="flam"){drum(kind,vel*.38,{delay:0});drum(kind,vel,{delay:.038});}
 else if(tech==="drag"){drum(kind,vel*.35);drum(kind,vel*.45,{delay:.055});drum(kind,vel,{delay:.12});}
 else if(tech==="choke"&&(kind==="crash"||kind==="ride"||kind==="openHat")){drum(kind,vel);setTimeout(chokeCymbals,180);}
 else drum(kind,vel);
}

/* ---------- Chords ---------- */
// string order low->high E A D G B e ; -1 = muted
const CHORDS={
 "Em":{f:[0,2,2,0,0,0],root:40},"E":{f:[0,2,2,1,0,0],root:40},
 "G":{f:[3,2,0,0,0,3],root:43},"Am":{f:[-1,0,2,2,1,0],root:45},
 "C":{f:[-1,3,2,0,1,0],root:48},"D":{f:[-1,-1,0,2,3,2],root:50},
 "A":{f:[-1,0,2,2,2,0],root:45},"F":{f:[1,3,3,2,1,1],root:41},
 "Am7":{f:[-1,0,2,0,1,0],root:45},"Dm7":{f:[-1,-1,0,2,1,1],root:50},
 "Em7":{f:[0,2,0,0,0,0],root:40},"Fmaj7":{f:[-1,-1,3,2,1,0],root:41},
 "E7":{f:[0,2,0,1,0,0],root:40},"A7":{f:[-1,0,2,0,2,0],root:45},
 "B7":{f:[-1,2,1,2,0,2],root:47},"Bm":{f:[-1,2,4,4,3,2],root:47},
 "F#m":{f:[2,4,4,2,2,2],root:42},
 "G7":{f:[3,2,0,0,0,1],root:43},"Cmaj7":{f:[-1,3,2,0,0,0],root:48}
};
const OPEN=[40,45,50,55,59,64], SNAMES=["E","A","D","G","B","e"];
let fingers={}; // stringIdx -> fret
let palmMute=false, slap=false, guitarMode="chord";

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
function techSay(txt){const el=$("#techReadout");if(el)el.textContent="Technique: "+txt;}
const activeVoices=new Map();
function expressiveBoard(el,openArr,isBass){
 el.querySelectorAll(".fret").forEach(cell=>{
  cell.addEventListener("pointerdown",e=>{
   if(!isBass&&guitarMode!=="lead")return;
   e.preventDefault();audio();
   try{cell.setPointerCapture(e.pointerId);}catch(err){}
   const si=+cell.dataset.string,fr=+cell.dataset.fret;
   const rect=cell.getBoundingClientRect();
   const relY=(e.clientY-rect.top)/rect.height;
   const harmonic=!isBass&&fr>0&&relY<.24;
   // hammer-on / pull-off: another finger already holding this string
   let technique=harmonic?"harmonic ✨ light touch, bell tone":(isBass?"bass note":"lead note");
   for(const [pid,v] of activeVoices){
     if(v.string===si&&v.isBass===isBass&&pid!==e.pointerId){
       technique=fr>v.fret?"hammer-on  no pick, finger slams the note":
                 fr<v.fret?"pull-off ↩ finger flicks off to the lower note":technique;
       v.voice.stop(.05);activeVoices.delete(pid);
     }
   }
   const vel=harmonic?.65:(technique.includes("hammer")||technique.includes("pull")?.62:.88);
   const voice=pluck(openArr[si]+fr+(harmonic?12:0),vel,
     {bass:isBass,slap:isBass&&slap,harmonic,palm:!isBass&&palmMute});
   activeVoices.set(e.pointerId,{voice,string:si,fret:fr,isBass,cell,
     startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastDir:0,osc:0,downAt:performance.now(),harmonic});
   cell.classList.add("techOn");techSay(technique+" · "+nname(openArr[si]+fr));
  });
  cell.addEventListener("pointermove",e=>{
   const v=activeVoices.get(e.pointerId);if(!v)return;
   const dx=e.clientX-v.lastX;v.lastX=e.clientX;
   // shake = vibrato: direction reversals build wobble depth
   const dir=Math.sign(dx);
   if(dir&&v.lastDir&&dir!==v.lastDir)v.osc=Math.min(1,v.osc+.34);
   if(dir)v.lastDir=dir;
   v.osc*=.94;
   v.voice.vibDepth=v.osc*.42;
   if(v.osc>.45)techSay("vibrato〰 shake that string, wobbly + alive");
   // slide: finger crosses into another fret on same string
   const under=document.elementFromPoint(e.clientX,e.clientY);
   const target=under&&under.closest?under.closest(".fret"):null;
   if(target&&el.contains(target)&&+target.dataset.string===v.string&&+target.dataset.fret!==v.fret
      &&Math.abs(e.clientX-v.startX)>Math.abs(e.clientY-v.startY)){
     v.fret=+target.dataset.fret;
     v.voice.slideTo(openArr[v.string]+v.fret+(v.harmonic?12:0));
     v.cell.classList.remove("techOn");v.cell=target;target.classList.add("techOn");
     v.startX=e.clientX;v.startY=e.clientY;
     techSay("slide → "+nname(openArr[v.string]+v.fret)+" keep pressure, glide don't lift");
     return;
   }
   // bend: drag up = pitch climbs, drag down = release
   const bend=Math.max(-1,Math.min(2.5,(v.startY-e.clientY)/42));
   if(Math.abs(bend)>.12){
     v.voice.setSemis(bend,.025);
     techSay("bend "+(bend>0?"+"+bend.toFixed(1):bend.toFixed(1))+" semitones — push the string, hear it cry");
   }
  });
  const release=e=>{
   const v=activeVoices.get(e.pointerId);if(!v)return;
   activeVoices.delete(e.pointerId);
   v.cell.classList.remove("techOn");
   const held=performance.now()-v.downAt;
   if(held>260)v.voice.stop(.28); // held note ends on lift; quick tap rings out
   v.voice.vibDepth=0;
  };
  cell.addEventListener("pointerup",release);
  cell.addEventListener("pointercancel",release);
 });
}
function drawGuitar(){
 renderFretboard($("#fretboard"),OPEN,5,(si,fr)=>{
   if(guitarMode==="lead")return;
   audio();
   if(fr===0){delete fingers[si];}
   else if(fingers[si]===fr){delete fingers[si];}
   else fingers[si]=fr;
   $("#chordName").textContent=detectChord();
   drawGuitar();
 },fingers);
 expressiveBoard($("#fretboard"),OPEN,false);
}
function strum(dir=1,vel=.85){
 audio();const arr=currentFrets();
 const order=dir>0?[0,1,2,3,4,5]:[5,4,3,2,1,0];
 order.forEach((si,i)=>{
   setTimeout(()=>pluck(OPEN[si]+arr[si],humVel(vel,.16),{palm:palmMute}),i*(24+Math.random()*9)+Math.max(0,humMs(5)));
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
 const pianoPointers=new Map();
 const hitKey=(e,glide)=>{
   const under=document.elementFromPoint(e.clientX,e.clientY);
   const k=under&&under.closest?under.closest("[data-midi]"):null;
   if(!k||!p.contains(k))return;
   if(pianoPointers.get(e.pointerId)===k.dataset.midi)return;
   pianoPointers.set(e.pointerId,k.dataset.midi);
   const rect=p.getBoundingClientRect();
   const relY=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));
   const vel=.35+relY*.65; // low on key = loud, high = soft
   pianoNote(+k.dataset.midi,vel,{sustain:sustainOn});
   k.classList.add("on");setTimeout(()=>k.classList.remove("on"),sustainOn?650:240);
   if(glide)techSay("piano glide  drag across keys, let it pour");
 };
 p.addEventListener("pointerdown",e=>{e.preventDefault();audio();
   try{p.setPointerCapture(e.pointerId);}catch(err){}hitKey(e,false);});
 p.addEventListener("pointermove",e=>{if(pianoPointers.has(e.pointerId))hitKey(e,true);});
 const pEnd=e=>pianoPointers.delete(e.pointerId);
 p.addEventListener("pointerup",pEnd);p.addEventListener("pointercancel",pEnd);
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
     cell.dataset.string=si;cell.dataset.fret=fr;
     row.appendChild(cell);
   }
   el.appendChild(row);
 }
 expressiveBoard(el,BOPEN,true);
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
 <span class="anatTitle"> See the sound</span><span class="anatNote">—</span></div>
<svg viewBox="0 0 340 190" role="img" aria-label="Singing anatomy diagram">
 <defs><linearGradient id="skinG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8ddd6"/><stop offset="1" stop-color="#b08a86"/></linearGradient>
 <linearGradient id="throatG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c2e2a"/><stop offset="1" stop-color="#450a0a"/></linearGradient></defs>
 <!-- head profile -->
 <path d="M78 12 Q132 12 138 62 L146 92 Q147 100 138 101 L132 102 Q138 112 130 118 Q136 132 122 140 Q96 156 74 142 Q52 128 54 84 Q55 30 78 12Z" fill="url(#skinG)" opacity=".95"/>
 <circle cx="112" cy="58" r="4" fill="#1f2937"/>
 <path d="M58 30 Q54 90 66 128" stroke="#6b5f7a" stroke-width="13" fill="none" stroke-linecap="round" opacity=".85"/>
 <!-- mouth cavity + tongue + lips -->
 <ellipse class="mouthHole" cx="126" cy="108" rx="7" ry="2" fill="#5c2e2a"/>
 <path class="tongue" d="M104 122 Q118 114 130 120 Q118 128 104 122Z" fill="#c8a24a"/>
 <path class="lipTop" d="M116 102 Q128 98 140 103" stroke="#8a5a52" stroke-width="4" fill="none" stroke-linecap="round"/>
 <path class="jaw" d="M96 140 Q118 150 132 132" stroke="#9a4a44" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>
 <!-- airway: mouth -> throat -> lungs -->
 <path d="M112 116 Q104 140 106 158" stroke="#a8893c" stroke-width="7" fill="none" opacity=".35" stroke-linecap="round"/>
 <circle class="airDot" cx="128" cy="108" r="3" fill="#a8893c" opacity="0"/>
 <circle class="airDot" cx="142" cy="104" r="2.4" fill="#a8893c" opacity="0"/>
 <circle class="airDot" cx="156" cy="100" r="1.8" fill="#a8893c" opacity="0"/>
 <!-- throat / larynx cross-section -->
 <g transform="translate(196,18)">
  <text x="42" y="0" text-anchor="middle" fill="#e8e4dc" font-size="11" font-weight="800" letter-spacing="2">THROAT</text>
  <path d="M18 8 L66 8 L58 74 L58 128 L26 128 L26 74Z" fill="url(#throatG)" opacity=".92"/>
  <path d="M26 74 Q42 62 58 74" stroke="#b08a86" stroke-width="3" fill="none" opacity=".6"/>
  <path class="cordL" d="M26 82 L42 88 L26 96Z" fill="#d8c9a8"/>
  <path class="cordR" d="M58 82 L42 88 L58 96Z" fill="#b08a94"/>
  <circle class="cordGlow" cx="42" cy="88" r="7" fill="#a8893c" opacity="0"/>
  <path d="M34 128 L34 146 M50 128 L50 146" stroke="#a8893c" stroke-width="5" opacity=".4" stroke-linecap="round"/>
  <text x="42" y="162" text-anchor="middle" fill="rgba(232,228,220,.65)" font-size="10">vocal cords vibrate</text>
 </g>
 <!-- lungs / breath -->
 <g transform="translate(282,58)">
  <path class="lungL" d="M0 0 Q-22 8 -20 44 Q-18 72 2 70 Q10 40 6 6Z" fill="#8fa3b0" opacity=".55"/>
  <path class="lungR" d="M16 0 Q38 8 36 44 Q34 72 14 70 Q6 40 10 6Z" fill="#8fa3b0" opacity=".55"/>
  <text x="8" y="92" text-anchor="middle" fill="rgba(232,228,220,.65)" font-size="10">breath</text>
 </g>
</svg>
<svg viewBox="0 0 340 74" role="img" aria-label="Pitch line">
 <line x1="8" y1="14" x2="332" y2="14" stroke="rgba(255,255,255,.14)"/><line x1="8" y1="37" x2="332" y2="37" stroke="rgba(255,255,255,.14)"/><line x1="8" y1="60" x2="332" y2="60" stroke="rgba(255,255,255,.14)"/>
 <text x="8" y="11" fill="rgba(232,228,220,.55)" font-size="9">high</text><text x="8" y="72" fill="rgba(232,228,220,.55)" font-size="9">low · pitch line your voice travels</text>
 <polyline class="pitchPath" fill="none" stroke="#c8a24a" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points=""/>
 <circle class="pitchDot" r="5" fill="#a8893c" opacity="0"/>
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
function ghostSing(midi){/* orb module replaces this */}

/* ---------- Voices ---------- */
const VSTYLES=["Pop","Rock","Scream","Rap","Choir","Soul"];
let vStyle="Soul";
function voiceNote(midi){
 audio();const t=AC.currentTime;
 if(typeof atSnapMidi==="function")midi=atSnapMidi(midi);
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
 out(dest,wet,"voice");
 /* sampled oohs layer under Soul/Choir — real voices under the synth */
 if((vStyle==="Soul"||vStyle==="Choir")&&typeof playSampled==="function")
   playSampled("oohs",midi+semis,.5,{channel:"voice",gain:.5,wet:.5,release:2.2});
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
   o.connect(g);out(g,.6,"voice");o.start(t);o.stop(t+1.2);ghostSing(harm);
 },180);
 if(Math.random()<.35)ghostSay(pick(["harmonizing, not copying. there's a difference ","tapped in. you're welcome","ghost note activated "]));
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
   pluck(c.root-12,.8,{bass:true,noGhost:true});
   c.f.forEach((fr,si)=>{if(fr>=0)setTimeout(()=>pluck(OPEN[si]+fr,.32,{palm:false,noGhost:true}),beat*1000);});
 }
 if(jamBar%4===0)drum("crash",.55,{noRecord:true,noGhost:true});
 if(jamBar%4===3){["tomHi","tomMid","tomLo"].forEach((t,i)=>
   setTimeout(()=>drum(t,.75,{noRecord:true,noGhost:true}),bar*1000*.72+i*110));}
 // drums per genre feel
 const trap=genreName.includes("Rap"), punk=genreName.includes("Punk");
 for(let b=0;b<4;b++){
   setTimeout(()=>drum(trap&&b===0?"808":"kick",.8,{noRecord:true,noGhost:true}),b*beat*1000);
   if(b===1||b===3)setTimeout(()=>drum("snare",.7,{noRecord:true,noGhost:true}),b*beat*1000);
   for(let h=0;h<2;h++)setTimeout(()=>drum("hat",humVel(h?.34:.55,.14),{noRecord:true,noGhost:true}),(b+h*.5)*beat*1000+(h?beat*90:0)+Math.max(0,humMs(6)));
   if(trap)setTimeout(()=>drum("hat",.4,{noRecord:true,noGhost:true}),(b+.75)*beat*1000);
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
   if(n.type==="drum")drum(n.kind||"kick",n.vel,{noRecord:true,noGhost:true});
   else if(n.type==="piano")pianoNote(n.midi,n.vel);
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
 kitName=(name.includes("Rap")||name.includes("EDM"))?"trap":(name.includes("Soul")||name.includes("Jazz")||name.includes("Funk")||name.includes("Lo-Fi")||name.includes("Gospel")||name.includes("Reggae"))?"soul":
   (name.includes("Punk")||name.includes("Pop")||name.includes("Metal")||name.includes("Country"))?"rock":"emo";
 const ks=$("#kitSelect");if(ks)ks.value=kitName;
 const st=$("#seqTempo");if(st){st.value=G.bpm;$("#seqTempoLabel").textContent=G.bpm+" BPM";}
 if(typeof AT!=="undefined"){AT.target=null;if(typeof atSyncUI==="function")atSyncUI();}
 if(jamOn){/* next bar picks up new genre */}
 ghostSay(pick([name+" era. I dressed for this.",name+"?? taste.","new genre, new personality. mine too."]));
}
$("#genre").innerHTML=Object.keys(GENRES).map(g=>`<option>${g}</option>`).join("");
$("#genre").onchange=e=>{audio();applyGenre(e.target.value);};
$$("#instRow button").forEach(b=>b.onclick=()=>{
 $$("#instRow button").forEach(x=>x.classList.toggle("sel",x===b));
 ["guitar","piano","bass","voice","drums"].forEach(i=>$("#view-"+i).classList.toggle("hidden",i!==b.dataset.inst));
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
 [0,1,2,3,4,5,4,3].forEach((si,i)=>setTimeout(()=>playString(si,.75),i*170));};
$("#voiceStyles").innerHTML=VSTYLES.map(s=>`<button class="chip${s===vStyle?" sel":""}" data-vs="${s}">${s}</button>`).join("");
$$("#voiceStyles button").forEach(b=>b.onclick=()=>{
 vStyle=b.dataset.vs;
 if(typeof atApplyMix==="function")atApplyMix();
 $$("#voiceStyles button").forEach(x=>x.classList.toggle("sel",x===b));
 voiceNote(69);
});
$("#voicePads").innerHTML=[60,62,64,67,69,72,74,76].map(m=>`<button class="pad" data-vm="${m}">${nname(m)}</button>`).join("");
$$("#voicePads button").forEach(b=>b.addEventListener("pointerdown",e=>{e.preventDefault();voiceNote(+b.dataset.vm);}));
$("#unlock").onclick=()=>{
 audio();AC.resume();initTone();
 $("#status").textContent="ENGINE LIVE · guitar / piano / drums / voice";
 strum(1,.8);
 setTimeout(()=>pianoNote(64,.9),650);
 setTimeout(()=>{drum("kick");drum("hat");},1200);
 setTimeout(()=>drum("snare"),1450);
 setTimeout(()=>voiceNote(69),1750);
 ghostSay("engine live. play something real.");
};

/* ---------- Tone.js enhancement layer (CDN, native fallback) ---------- */
let toneReady=false,tonePiano=null,toneSampler=null,samplerReady=false,toneKick=null,toneHat=null,toneSnare=null,toneChorus=null;
async function initTone(){
 if(toneReady||typeof Tone==="undefined")return;
 try{
  await Tone.start();
  const verbT=new Tone.Reverb({decay:2.4,wet:.22});
  try{verbT.connect(master);}catch(e){verbT.toDestination();}
  toneChorus=new Tone.Chorus(1.8,3.5,.35).start();
  tonePiano=new Tone.PolySynth(Tone.Synth,{oscillator:{type:"triangle8"},
    envelope:{attack:.005,decay:.4,sustain:.25,release:2.2}});
  tonePiano.connect(toneChorus);toneChorus.connect(verbT);
  try{ /* real sampled grand (Salamander, free) — velocity layers are in the samples */
   toneSampler=new Tone.Sampler({urls:{A1:"A1.mp3",C2:"C2.mp3","D#2":"Ds2.mp3","F#2":"Fs2.mp3",A2:"A2.mp3",C3:"C3.mp3","D#3":"Ds3.mp3","F#3":"Fs3.mp3",A3:"A3.mp3",C4:"C4.mp3","D#4":"Ds4.mp3","F#4":"Fs4.mp3",A4:"A4.mp3",C5:"C5.mp3","D#5":"Ds5.mp3","F#5":"Fs5.mp3",A5:"A5.mp3",C6:"C6.mp3"},
    release:2.4,baseUrl:"https://tonejs.github.io/audio/salamander/",
    onload:()=>{samplerReady=true;}}).connect(verbT);
  }catch(e){}
  toneKick=new Tone.MembraneSynth({pitchDecay:.04,octaves:7});try{toneKick.connect(master);}catch(e){toneKick.toDestination();}
  toneSnare=new Tone.NoiseSynth({noise:{type:"pink"},envelope:{decay:.16}}).connect(verbT);
  toneHat=new Tone.MetalSynth({envelope:{attack:.001,decay:.06,release:.03},harmonicity:5.1});try{toneHat.connect(master);}catch(e){toneHat.toDestination();}
  toneReady=true;
  $("#status").textContent="ENGINE LIVE · Tone.js + amp sim + master chain";
 }catch(e){/* native engine still works */}
}
const _pianoNative=pianoNote;
let keysMode="rhodes";
pianoNote=function(midi,vel=.8,opts={}){
 audio();
 if(keysMode!=="grand"&&typeof playSampled==="function"){
   const v=playSampled(keysMode,midi,humVel(vel,.06),
     {tremolo:true,channel:"keys",gain:.9,wet:.34,release:(opts.sustain||sustainOn)?4.6:3.2});
   if(v){recordNote({type:"piano",midi,vel});ghostReact(midi);return;}
 }
 if(toneReady&&(samplerReady||tonePiano)){
   try{(samplerReady?toneSampler:tonePiano).triggerAttackRelease(Tone.Frequency(midi,"midi").toNote(),(opts.sustain||sustainOn)?"1m":"2n",undefined,vel);
   recordNote({type:"piano",midi,vel});ghostReact(midi);return;}catch(e){}
 }
 _pianoNative(midi,vel,opts);
};
/* Drums use the detailed layered native kit above (transient+body+noise), not Tone one-shots. */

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
 if(Math.random()<.35)ghostSay(pick(["in-key harmony. theory brain engaged ","tapped in, on scale, obviously","ghost note → "+nname(harm)+" "]));
};

/* ---------- Autotune: live pitch correction to key/scale ----------
   Detection: Pitchy (McLeod) primary, YIN fallback (autocorrPitch).
   Shifting: AudioWorklet granular delay-line pitch shifter (two Hann-
   crossfaded taps) — the classic low-latency approach; ScriptProcessor
   fallback with the same math where worklets are unavailable.
   Formant preserve is an approximation: formant-region EQ is counter-
   shifted against the pitch move so vowels keep their character.
   Honest latency: detection window + grain ≈ 60-120 ms on a phone. */
/* AT-LOGIC-START */
const AT_SCALES={chromatic:[0,1,2,3,4,5,6,7,8,9,10,11],major:[0,2,4,5,7,9,11],
 minor:[0,2,3,5,7,8,10],majorPent:[0,2,4,7,9],minorPent:[0,3,5,7,10],
 dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],blues:[0,3,5,6,7,10]};
function atGenreRootPc(){const c=CHORDS[G.prog[0]];return c?((c.root%12)+12)%12:4;}
function atGenrePcs(){
 const pcs=[...new Set(genreScaleMidis().map(m=>((m%12)+12)%12))];
 return pcs.length?pcs:[0,2,4,7,9];
}
function atScalePcs(key,scale){
 if(key==="auto"&&scale==="auto")return atGenrePcs();
 const root=key==="auto"?atGenreRootPc():(+key);
 if(scale==="auto"){ /* genre pattern transposed to chosen root */
   const base=atGenreRootPc();
   return atGenrePcs().map(pc=>(pc-base+root+24)%12);
 }
 return (AT_SCALES[scale]||AT_SCALES.chromatic).map(iv=>(root+iv)%12);
}
function atNearestScaleMidi(midiFloat,pcs,prevTarget){
 let best=null,bestDist=1e9;
 const center=Math.round(midiFloat);
 for(let m=center-7;m<=center+7;m++){
   if(!pcs.includes(((m%12)+12)%12))continue;
   let d=Math.abs(m-midiFloat);
   if(prevTarget!==null&&m===prevTarget)d-=.06; /* hysteresis: don't flip-flop on a boundary */
   if(d<bestDist){bestDist=d;best=m;}
 }
 return best===null?center:best;
}
function atRetuneTauMs(retune){ /* 0 natural -> 100 hard snap */
 const t=Math.max(0,Math.min(100,retune))/100;
 return Math.exp(Math.log(300)+(Math.log(6)-Math.log(300))*t);
}
function atDesiredSemis(midiFloat,slowMidi,targetMidi,amount,humanize){
 /* output goal = target + preserved vibrato (humanize share of the
    fast deviation from the slow pitch line); amount scales the pull */
 const vibrato=midiFloat-slowMidi;
 const goal=targetMidi+vibrato*(humanize/100);
 let semis=(goal-midiFloat)*(amount/100);
 return Math.max(-4,Math.min(4,semis));
}
/* AT-LOGIC-END */
const AT_PRESETS={
 natural:{retune:18,amount:72,wet:88,human:78,formant:80,label:"invisible polish"},
 soul:{retune:55,amount:88,wet:92,human:45,formant:65,label:"warm soul polish"},
 pop:{retune:74,amount:95,wet:96,human:28,formant:55,label:"glossy pop"},
 hard:{retune:96,amount:100,wet:100,human:6,formant:35,label:"hard T-Pain snap"},
 robot:{retune:100,amount:100,wet:100,human:0,formant:12,label:"full robot snap"}};
const AT={on:false,preset:"soul",key:"auto",scale:"auto",retune:55,amount:88,
 wet:92,human:45,formant:65,deess:45,gate:30,harm:"off",harmAmt:45,double:0,manual:0,chain:"soul",
 smoothed:0,slow:null,target:null,sung:null,
 lastAt:0,voiced:false,nodes:null,workletReady:false,workletFailed:false};
try{const saved=JSON.parse(localStorage.getItem("mfv-autotune")||"null");
 if(saved)Object.assign(AT,saved,{on:false,nodes:null,smoothed:0,slow:null,target:null});
}catch(e){}
function atSave(){try{localStorage.setItem("mfv-autotune",JSON.stringify(
 {preset:AT.preset,key:AT.key,scale:AT.scale,retune:AT.retune,amount:AT.amount,
  wet:AT.wet,human:AT.human,formant:AT.formant,deess:AT.deess,gate:AT.gate,
  harm:AT.harm,harmAmt:AT.harmAmt,double:AT.double,chain:AT.chain}));}catch(e){}}
function atKeyLabel(){
 const root=AT.key==="auto"?atGenreRootPc():+AT.key;
 const minor=/m(?!aj)/.test(G.prog[0]);
 const scaleName=AT.scale==="auto"?(minor?"minor pent (genre)":"major pent (genre)"):
   AT.scale.replace("Pent"," pent");
 return NAMES[root]+" "+scaleName+(AT.key==="auto"?" · auto":"");
}
const AT_WORKLET_SRC=`
class MFVPitchShift extends AudioWorkletProcessor{
 constructor(){super();this.ratio=1;this.targetRatio=1;this.grain=3072;
  this.buf=new Float32Array(32768);this.write=0;this.phase=0;
  this.port.onmessage=e=>{if(e.data.ratio)this.targetRatio=e.data.ratio;
   if(e.data.grain)this.grain=Math.max(1024,Math.min(6144,e.data.grain));};}
 read(delay){const n=this.buf.length;let i=(this.write-delay)%n;if(i<0)i+=n;
  const i0=Math.floor(i),i1=(i0+1)%n,f=i-i0;
  return this.buf[i0]*(1-f)+this.buf[i1]*f;}
 process(inputs,outputs){
  const inp=inputs[0]&&inputs[0][0],out=outputs[0];
  if(!inp||!out||!out[0])return true;
  const n=this.buf.length;
  for(let i=0;i<inp.length;i++){
   this.buf[this.write]=inp[i];
   this.ratio+=(this.targetRatio-this.ratio)*.004; /* click-free ratio glide */
   const g=this.grain;
   const p1=this.phase,p2=(this.phase+.5)%1;
   const w1=Math.sin(Math.PI*p1),w2=Math.sin(Math.PI*p2);
   const v=this.read(p1*g)*w1*w1+this.read(p2*g)*w2*w2;
   for(let c=0;c<out.length;c++)out[c][i]=v;
   this.phase+=(1-this.ratio)/g;
   this.phase-=Math.floor(this.phase);
   this.write=(this.write+1)%n;
  }
  return true;
 }
}
registerProcessor("mfv-pitch-shift",MFVPitchShift);`;
async function atEnsureWorklet(){
 if(AT.workletReady)return true;
 if(AT.workletFailed||!AC.audioWorklet)return false;
 try{
   const url=URL.createObjectURL(new Blob([AT_WORKLET_SRC],{type:"application/javascript"}));
   await AC.audioWorklet.addModule(url);URL.revokeObjectURL(url);
   AT.workletReady=true;return true;
 }catch(e){AT.workletFailed=true;return false;}
}
function atStyleDrive(){
 return vStyle==="Scream"?.85:vStyle==="Rock"?.55:vStyle==="Rap"?.3:
   vStyle==="Pop"?.18:vStyle==="Choir"?.05:.12;
}
function atApplyMix(){
 const n=AT.nodes;if(!n||!AC)return;const t=AC.currentTime;
 const wet=AT.on?AT.wet/100:0;
 n.wetGain.gain.setTargetAtTime(wet*.95,t,.04);
 n.dryGain.gain.setTargetAtTime((1-wet)*.95,t,.04);
 if(n.shifter.port)n.shifter.port.postMessage({grain:AT.retune>85?2048:AT.retune>45?3072:4096});
 n.dryDelay.delayTime.setTargetAtTime((AT.retune>85?2048:AT.retune>45?3072:4096)/2/AC.sampleRate,t,.05);
 const drive=atStyleDrive();
 n.driveGain.gain.setTargetAtTime(.6+drive*1.5,t,.05);
}
const VOCAL_CHAINS={
 soul:{label:"Soul vocal",hp:65,presence:2.2,deess:45,gate:25,comp:-16,drive:.12,verb:38},
 rap:{label:"Rap vocal",hp:80,presence:3,deess:55,gate:45,comp:-12,drive:.3,verb:22},
 pop:{label:"Pop vocal",hp:75,presence:3.6,deess:60,gate:35,comp:-14,drive:.18,verb:32},
 raw:{label:"Raw / natural",hp:55,presence:.8,deess:25,gate:12,comp:-20,drive:.05,verb:18},
 phone:{label:"Phone demo rescue",hp:110,presence:2.6,deess:70,gate:55,comp:-10,drive:.22,verb:26}};
function atApplyChain(){
 const c=VOCAL_CHAINS[AT.chain]||VOCAL_CHAINS.soul,n=AT.nodes;
 AT.deess=c.deess;AT.gate=c.gate;
 if(n&&AC){const t=AC.currentTime;
  if(n.hp)n.hp.frequency.setTargetAtTime(c.hp,t,.05);
  if(n.presence)n.presence.gain.setTargetAtTime(c.presence,t,.05);
  if(n.comp)n.comp.threshold.setTargetAtTime(c.comp,t,.05);
  if(n.deess)n.deess.gain.setTargetAtTime(-AT.deess/100*7,t,.05);}
 const d=$("#atDeess"),g=$("#atGate");
 if(d){d.value=AT.deess;$("#atDeessVal").textContent=AT.deess+"%";}
 if(g){g.value=AT.gate;$("#atGateVal").textContent=AT.gate+"%";}
}
async function atBuildChain(src){
 atTeardownChain();
 const input=AC.createGain();input.gain.value=1;
 const hp=AC.createBiquadFilter();hp.type="highpass";hp.frequency.value=68;
 const presence=AC.createBiquadFilter();presence.type="peaking";
 presence.frequency.value=3200;presence.Q.value=.8;presence.gain.value=1.6;
 /* formant-approx EQ pair, counter-shifted in atUpdateFormant */
 const form1=AC.createBiquadFilter();form1.type="peaking";form1.Q.value=1.1;
 const form2=AC.createBiquadFilter();form2.type="peaking";form2.Q.value=1.4;
 const driveGain=AC.createGain();
 const drive=AC.createWaveShaper();const dc=new Float32Array(512);
 for(let i=0;i<512;i++){const x=i/256-1;dc[i]=Math.tanh(1.8*x);}
 drive.curve=dc;drive.oversample="2x";
 const comp=AC.createDynamicsCompressor();
 comp.threshold.value=-14;comp.knee.value=14;comp.ratio.value=3.5;
 comp.attack.value=.003;comp.release.value=.14;
 const wetGain=AC.createGain(),dryGain=AC.createGain();
 const dryDelay=AC.createDelay(.12);
 let shifter;
 if(await atEnsureWorklet()){
   shifter=new AudioWorkletNode(AC,"mfv-pitch-shift",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
 }else{ /* ScriptProcessor fallback, same granular math */
   shifter=AC.createScriptProcessor(2048,1,1);
   const buf=new Float32Array(32768);let write=0,phase=0,ratio=1,targetRatio=1,grain=3072;
   shifter.port={postMessage:m=>{if(m.ratio)targetRatio=m.ratio;if(m.grain)grain=m.grain;}};
   const read=d=>{const n=buf.length;let i=(write-d)%n;if(i<0)i+=n;
     const i0=Math.floor(i),f=i-i0;return buf[i0]*(1-f)+buf[(i0+1)%n]*f;};
   shifter.onaudioprocess=e=>{
     const inp=e.inputBuffer.getChannelData(0),out=e.outputBuffer.getChannelData(0);
     for(let i=0;i<inp.length;i++){buf[write]=inp[i];
       ratio+=(targetRatio-ratio)*.004;
       const p2=(phase+.5)%1,w1=Math.sin(Math.PI*phase),w2=Math.sin(Math.PI*p2);
       out[i]=read(phase*grain)*w1*w1+read(p2*grain)*w2*w2;
       phase+=(1-ratio)/grain;phase-=Math.floor(phase);
       write=(write+1)%buf.length;}
   };
 }
 const gateGain=AC.createGain();gateGain.gain.value=1;
 const deess=AC.createBiquadFilter();deess.type="peaking";deess.frequency.value=6500;deess.Q.value=1.6;deess.gain.value=-3;
 /* multiband glue: low / mid / high split, each gently compressed */
 const mbIn=AC.createGain(),mbOut=AC.createGain();
 const mbDefs=[["lowpass",220,-18],["bandpass",900,-16],["highpass",3800,-20]];
 const mbNodes=mbDefs.map(([type,freq,thr])=>{
  const f=AC.createBiquadFilter();f.type=type;f.frequency.value=freq;if(type==="bandpass")f.Q.value=.7;
  const c=AC.createDynamicsCompressor();c.threshold.value=thr;c.ratio.value=2.4;c.attack.value=.006;c.release.value=.16;
  const g=AC.createGain();g.gain.value=.62;
  mbIn.connect(f);f.connect(c);c.connect(g);g.connect(mbOut);return{f,c,g};});
 src.connect(input);
 input.connect(gateGain);gateGain.connect(hp);hp.connect(shifter);shifter.connect(form1);form1.connect(form2);
 form2.connect(presence);presence.connect(deess);deess.connect(driveGain);driveGain.connect(drive);
 drive.connect(comp);comp.connect(mbIn);mbOut.connect(wetGain);
 /* harmonies + doubling: extra granular shifters fed from the tuned path */
 const harmNodes=[];
 for(let i=0;i<3;i++){
  let hs;
  if(await atEnsureWorklet())hs=new AudioWorkletNode(AC,"mfv-pitch-shift",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  else{hs=AC.createGain();hs.port={postMessage:()=>{}};}
  const hg=AC.createGain();hg.gain.value=0;
  let pan=null;
  if(AC.createStereoPanner){pan=AC.createStereoPanner();pan.pan.value=[-.45,.45,0][i];}
  hp.connect(hs);hs.connect(hg);
  if(pan){hg.connect(pan);pan.connect(wetGain);}else hg.connect(wetGain);
  harmNodes.push({shifter:hs,gain:hg,pan});}
 input.connect(dryDelay);dryDelay.connect(dryGain);
 const dest=channelIn("voice");
 wetGain.connect(dest);dryGain.connect(dest);
 AT.nodes={input,shifter,form1,form2,driveGain,wetGain,dryGain,dryDelay,src,hp,presence,comp,deess,gateGain,harmNodes,mbNodes};
 atApplyChain();atApplyHarm();
 AT.smoothed=0;AT.slow=null;AT.target=null;
 atApplyMix();atUpdateFormant(0);
}
function atTeardownChain(){
 const n=AT.nodes;if(!n)return;
 try{n.src.disconnect(n.input);}catch(e){}
 [n.input,n.wetGain,n.dryGain,...(n.harmNodes||[]).map(h=>h.gain)].forEach(x=>{try{x.disconnect();}catch(e){}});
 if(n.shifter.onaudioprocess)n.shifter.onaudioprocess=null;
 AT.nodes=null;
}
function atUpdateFormant(semis){
 const n=AT.nodes;if(!n||!AC)return;
 const amt=AT.formant/100,t=AC.currentTime;
 const counter=Math.pow(2,-semis*amt/12);
 n.form1.frequency.setTargetAtTime(730*counter,t,.06);
 n.form2.frequency.setTargetAtTime(1090*counter,t,.06);
 n.form1.gain.setTargetAtTime(amt*3.2,t,.06);
 n.form2.gain.setTargetAtTime(amt*2.4,t,.06);
}
function atHarmOffsets(){
 /* semitone offsets from the corrected note; third follows scale flavour approx */
 const minor=/m(?!aj)/.test(G.prog[0]);
 return {"off":[],"third":[minor?3:4],"fifth":[7],"thirdFifth":[minor?3:4,7],
  "octave":[12],"octaveDown":[-12],"stack":[minor?3:4,7,12]}[AT.harm]||[];}
function atApplyHarm(){
 const n=AT.nodes;if(!n||!n.harmNodes||!AC)return;const t=AC.currentTime;
 const offs=atHarmOffsets();
 n.harmNodes.forEach((h,i)=>{
  let amt=0;
  if(i<offs.length)amt=AT.harmAmt/100*.5;
  if(i===2&&AT.double>0&&offs.length<3)amt=AT.double/100*.55;
  h.gain.gain.setTargetAtTime(amt,t,.06);});
 atSetRatio(AT.smoothed||0);
}
function atSetRatio(semis){
 const n=AT.nodes;if(!n)return;
 const ratio=Math.pow(2,semis/12);
 if(n.shifter.port)n.shifter.port.postMessage({ratio});
 if(n.harmNodes){const offs=atHarmOffsets();
  n.harmNodes.forEach((h,i)=>{
   let off=offs[i];
   if(off===undefined&&i===2&&AT.double>0)off=.09; /* detuned double */
   if(off!==undefined&&h.shifter.port)
    h.shifter.port.postMessage({ratio:Math.pow(2,(semis+off)/12)});});}
 atUpdateFormant(semis);
}
function atDisplay(sungMidiFloat,targetMidi,correctionCents,clarity){
 const sung=$("#atSung"),fixed=$("#atFixed"),detail=$("#atDetail");
 if(!sung)return;
 if(sungMidiFloat===null){
   sung.textContent="sung —";fixed.textContent="in key —";
   detail.textContent=AT.on?("Listening in "+atKeyLabel()+" · sing one note · headphones on"):
     "Headphones on, then tap Autotune. It follows your genre key.";
   return;
 }
 sung.textContent=nname(Math.round(sungMidiFloat));
 fixed.textContent=nname(targetMidi);
 const dir=correctionCents>4?"▲ +":correctionCents<-4?"▼ ":"● ";
 detail.textContent=atKeyLabel()+" · correction "+dir+Math.round(correctionCents)+
   " cents · "+(AT_PRESETS[AT.preset]?AT_PRESETS[AT.preset].label:"custom")+" · clarity "+Math.round(clarity*100)+"%";
}
function atProcessPitch(freq,clarity,rms){
 const now=performance.now();
 const dt=Math.min(120,Math.max(4,now-(AT.lastAt||now)));AT.lastAt=now;
 const voiced=AT.on&&freq>55&&freq<1400&&clarity>.8&&rms>.01;
 if(AT.nodes&&AT.nodes.gateGain&&AC){
  const thr=.004+AT.gate/100*.05;
  const open=rms>thr?1:Math.max(.06,rms/thr);
  AT.nodes.gateGain.gain.setTargetAtTime(open,AC.currentTime,.012);}
 if(!voiced){
   AT.voiced=false;
   /* unvoiced (breath/consonants/silence): glide correction back to zero */
   AT.smoothed+=(0-AT.smoothed)*(1-Math.exp(-dt/90));
   if(Math.abs(AT.smoothed)<.002)AT.smoothed=0;
   atSetRatio(AT.smoothed);
   if(now-(AT.lastVoicedAt||0)>700){AT.slow=null;AT.target=null;atDisplay(null);}
   return null;
 }
 AT.voiced=true;AT.lastVoicedAt=now;
 const midiFloat=69+12*Math.log2(freq/440);
 AT.sung=midiFloat;
 if(AT.slow===null)AT.slow=midiFloat;
 AT.slow+=(midiFloat-AT.slow)*(1-Math.exp(-dt/260));
 const pcs=atScalePcs(AT.key,AT.scale);
 const target=atNearestScaleMidi(AT.slow,pcs,AT.target);
 AT.target=target;
 const desired=atDesiredSemis(midiFloat,AT.slow,target,AT.amount,AT.human)+(AT.manual||0);
 const tau=atRetuneTauMs(AT.retune);
 AT.smoothed+=(desired-AT.smoothed)*(1-Math.exp(-dt/tau));
 atSetRatio(AT.smoothed);
 atDisplay(midiFloat,target,AT.smoothed*100,clarity);atGraphPush(midiFloat,target);
 return{targetMidi:target,sungMidiFloat:midiFloat,correctionCents:AT.smoothed*100};
}
function atSnapMidi(midi){ /* voice pads obey the same key when autotune is on */
 if(!AT.on)return midi;
 const target=atNearestScaleMidi(midi,atScalePcs(AT.key,AT.scale),null);
 return Math.round(midi+(target-midi)*(AT.amount/100));
}
function atSyncUI(){
 const tog=$("#atToggle");if(!tog)return;
 tog.textContent="Autotune: "+(AT.on?"on":"off");
 tog.classList.toggle("sel",AT.on);
 $("#atPanel").classList.toggle("on",AT.on);
 $("#atPreset").value=AT.preset;$("#atKey").value=AT.key;$("#atScale").value=AT.scale;
 const set=(id,val,label)=>{$(id).value=val;$(id+"Val").textContent=label;};
 set("#atRetune",AT.retune,AT.retune>90?"hard snap":AT.retune>65?"fast":AT.retune>35?"medium":"natural");
 set("#atAmount",AT.amount,AT.amount+"%");
 set("#atWet",AT.wet,AT.wet+"% wet");
 set("#atHuman",AT.human,AT.human>65?"vibrato kept":AT.human>30?"some life":"locked");
 set("#atFormant",AT.formant,AT.formant+"%");
 if(!AT.voiced)atDisplay(null);
}
(function initAutotune(){
 const keySel=$("#atKey");if(!keySel)return;
 keySel.innerHTML='<option value="auto">Key · genre auto</option>'+
   NAMES.map((n,i)=>`<option value="${i}">Key · ${n}</option>`).join("");
 atSyncUI();
 $("#atToggle").onclick=async()=>{
   audio();AT.on=!AT.on;atSyncUI();atSave();
   if(AT.on){
     ghostSay("autotune ON, "+atKeyLabel()+". headphones, then sing like you mean it");
     if(!micOn)toggleMic();
     else if(micSrc&&!AT.nodes)await atBuildChain(micSrc);
     atApplyMix();
   }else{
     AT.smoothed=0;atSetRatio(0);atApplyMix();atDisplay(null);
     ghostSay("autotune off. raw voice era.");
   }
 };
 $("#atPreset").onchange=e=>{
   AT.preset=e.target.value;
   if(AT_PRESETS[AT.preset])Object.assign(AT,AT_PRESETS[AT.preset]);
   delete AT.label;atSyncUI();atSave();atApplyMix();
   ghostSay((AT_PRESETS[AT.preset]?AT_PRESETS[AT.preset].label:"custom settings")+". taste.");
 };
 keySel.onchange=e=>{AT.key=e.target.value;AT.target=null;atSyncUI();atSave();};
 $("#atScale").onchange=e=>{AT.scale=e.target.value;AT.target=null;atSyncUI();atSave();};
 [["#atRetune","retune"],["#atAmount","amount"],["#atWet","wet"],
  ["#atHuman","human"],["#atFormant","formant"]].forEach(([id,prop])=>{
   $(id).addEventListener("input",e=>{
     AT[prop]=+e.target.value;AT.preset="custom";
     atSyncUI();atSave();atApplyMix();
   });
 });
})();


/* ---------- Live instrument mic: Pitchy (McLeod) + autocorrelation fallback ---------- */
let micOn=false,micStream=null,micRAF=null,pitchDetector=null,lastLiveNote=-1,lastLiveAt=0,micSrc=null;
function autocorrPitch(buf,sr){
 // YIN pitch detection (fallback when Pitchy CDN unavailable)
 let rms=0;for(let i=0;i<buf.length;i++)rms+=buf[i]*buf[i];
 rms=Math.sqrt(rms/buf.length);if(rms<.012)return[-1,0];
 const minLag=Math.floor(sr/1600),maxLag=Math.min(Math.floor(sr/30),buf.length-2);
 const W=Math.min(2048,buf.length-maxLag);
 if(W<256)return[-1,0];
 const d=new Float32Array(maxLag+1);
 for(let lag=minLag;lag<=maxLag;lag++){
   let sum=0;
   for(let i=0;i<W;i++){const diff=buf[i]-buf[i+lag];sum+=diff*diff;}
   d[lag]=sum;
 }
 // cumulative mean normalized difference
 const cmnd=new Float32Array(maxLag+1);cmnd[0]=1;let running=0;
 for(let lag=1;lag<=maxLag;lag++){
   running+=d[lag];
   cmnd[lag]=running>0?d[lag]*lag/running:1;
 }
 let lag=-1;
 for(let l=minLag;l<=maxLag;l++){
   if(cmnd[l]<.15){
     while(l+1<=maxLag&&cmnd[l+1]<cmnd[l])l++;
     lag=l;break;
   }
 }
 if(lag<0){ // no clear period: take global minimum if it's convincing
   let best=1e9;
   for(let l=minLag;l<=maxLag;l++)if(cmnd[l]<best){best=cmnd[l];lag=l;}
   if(best>.35)return[-1,0];
 }
 // parabolic interpolation for sub-sample accuracy
 let shift=0;
 if(lag>minLag&&lag<maxLag){
   const a=cmnd[lag-1],b=cmnd[lag],c=cmnd[lag+1],den=a-2*b+c;
   if(den!==0)shift=.5*(a-c)/den;
 }
 return[sr/(lag+shift),Math.max(0,Math.min(1,1-cmnd[lag]))];
}
async function toggleMic(){
 const btn=$("#micToggle");
 if(micOn){micOn=false;cancelAnimationFrame(micRAF);
   atTeardownChain();micSrc=null;
   if(micStream)micStream.getTracks().forEach(t=>t.stop());
   btn.textContent=" Start Listening";$("#tunerNote").textContent="—";
   $("#tunerCents").textContent="mic off";atDisplay(null);return;}
 if(uniOn)stopUniMic(); // one mic at a time: tuner + live share the ear
 audio();
 try{
   micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
 }catch(e){
   $("#tunerCents").textContent="Mic blocked — allow microphone in browser settings, use headphones.";
   ghostSay("mic said no. check permissions, I believe in you");return;
 }
 const src=AC.createMediaStreamSource(micStream);micSrc=src;
 const analyser=AC.createAnalyser();analyser.fftSize=AT.on?2048:4096;src.connect(analyser);
 let buf=new Float32Array(analyser.fftSize);
 if(!pitchDetector){
   try{const mod=await import("https://esm.sh/pitchy@4");
     pitchDetector=mod.PitchDetector.forFloat32Array(4096);
   }catch(e){pitchDetector=null;}
 }
 micOn=true;btn.textContent="⏹ Stop Listening";
 if(AT.on)await atBuildChain(src);
 ghostSay("I'M LISTENING. play your real guitar. no pressure ");
 const loop=()=>{
   if(!micOn)return;
   const wantFft=AT.on?2048:4096;
   if(analyser.fftSize!==wantFft){analyser.fftSize=wantFft;buf=new Float32Array(wantFft);}
   analyser.getFloatTimeDomainData(buf);
   let freq=-1,clarity=0;
   if(pitchDetector){[freq,clarity]=pitchDetector.findPitch(buf,AC.sampleRate);}
   else{[freq,clarity]=autocorrPitch(buf,AC.sampleRate);}
   let rmsAll=0;for(let i=0;i<buf.length;i+=4)rmsAll+=buf[i]*buf[i];
   rmsAll=Math.sqrt(rmsAll/(buf.length/4));
   const tuned=atProcessPitch(freq,clarity,rmsAll);
   if(freq>30&&freq<1600&&clarity>.82){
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
       if(tuned)recordNote({type:"voice",midi:tuned.targetMidi,vel:.85,
         tuneCents:Math.round(tuned.correctionCents)});
       else recordNote({type:"guitar",midi,vel:.8});
       ghostHarmonize(midi);
       if(typeof ghostFutureObserve==="function")ghostFutureObserve(midi,"mic");
       const nx=ghostNextNotes(midi);
       $("#liveGhost").textContent=(typeof ghostFutureSummary==="function"&&ghostFutureSummary())||("ghost future → "+nx.map(nname).join(" · "));
     }
   }
   micRAF=requestAnimationFrame(loop);
 };
 loop();
}
$("#micToggle").onclick=toggleMic;
$("#ampToggle").onclick=e=>{ampOn=!ampOn;
 e.target.textContent="Amp sim: "+(ampOn?"on":"off");e.target.classList.toggle("sel",ampOn);};


/* ---------- Drums UI: pads, techniques, sequencer ---------- */
const DRUM_PADS=[
 ["crash","CRASH","grab = choke","cymbal"],["ride","RIDE","bell + wash","cymbal"],["openHat","OPEN HAT","sizzle","cymbal"],
 ["tomHi","TOM HI","rack",""],["tomMid","TOM MID","rack",""],["tomLo","FLOOR TOM","deep",""],
 ["hat","HI-HAT","closed tick","cymbal"],["snare","SNARE","center crack · edge ghost",""],["kick","KICK","deep thump","kickPad"]
];
let drumTech="normal";
function buildDrums(){
 const kit=$("#drumKit");if(!kit)return;
 kit.innerHTML=DRUM_PADS.map(([kind,label,sub,cls])=>
  `<button class="drumPad ${cls}" data-drum="${kind}">${label}<small>${sub}</small></button>`).join("");
 kit.querySelectorAll(".drumPad").forEach(pad=>{
  let rollTimer=null,rollVel=.55,downAt=0,isDown=false;
  const stopRoll=()=>{if(rollTimer){clearInterval(rollTimer);rollTimer=null;}};
  pad.addEventListener("pointerdown",e=>{
   e.preventDefault();audio();
   try{pad.setPointerCapture(e.pointerId);}catch(err){}
   const r=pad.getBoundingClientRect();
   const dx=(e.clientX-(r.left+r.width/2))/(r.width/2);
   const dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
   const dist=Math.min(1,Math.hypot(dx,dy));
   const vel=1.05-dist*.68; // center loud, edge soft/ghost
   const kind=pad.dataset.drum;
   pad.classList.add("hit");setTimeout(()=>pad.classList.remove("hit"),130);
   downAt=performance.now();isDown=true;rollVel=Math.max(.3,vel*.7);
   if(drumTech==="roll"){
     drum(kind,vel);
     rollTimer=setInterval(()=>{ // press roll: strokes build
       rollVel=Math.min(1,rollVel+.06);
       drum(kind,rollVel*(0.82+Math.random()*.3),{noGhost:true});
       pad.classList.add("hit");setTimeout(()=>pad.classList.remove("hit"),70);
     },92);
     techSay("press roll  hold it, strokes build like a real roll");
   }else if(drumTech==="choke"&&(kind==="crash"||kind==="ride"||kind==="openHat")){
     drum(kind,vel);techSay("grab the cymbal on release to choke it");
   }else{
     drumTechnique(kind,vel,drumTech);
     techSay(drumTech==="ghost"?"ghost note  barely there, all feel":
       drumTech==="flam"?"flam: grace note + main hit, fat and wide":
       drumTech==="drag"?"drag: two grace strokes into the accent":
       vel>.85?"center hit — full crack":vel<.55?"edge hit — soft, ghosty":"pad hit, velocity by position");
   }
  });
  const release=()=>{
   isDown=false;stopRoll();
   const kind=pad.dataset.drum;
   if(drumTech==="choke"&&(kind==="crash"||kind==="ride"||kind==="openHat")
      &&performance.now()-downAt>90)chokeCymbals();
   // holding any pad long also rolls, even in normal mode (freedom)
   pad.classList.remove("hit");
  };
  pad.addEventListener("pointerup",release);
  pad.addEventListener("pointercancel",release);
  // long-hold roll in normal mode too
  pad.addEventListener("pointerdown",e=>{
   if(drumTech!=="normal")return;
   const kind=pad.dataset.drum;
   setTimeout(()=>{
     if(isDown&&!rollTimer){
       rollTimer=setInterval(()=>drum(kind,.55+Math.random()*.25,{noGhost:true}),96);
       techSay("holding = roll. release to stop.");
     }
   },450);
  });
 });
 buildSequencer();
}
/* sequencer: 16 steps, one lane edited at a time */
const SEQ_LANES=["kick","snare","hat","openHat","tomHi","tomMid","tomLo","crash","ride","rim"];
let seqLane="kick",seqOn=false,seqStep=0,seqTimer=null;
let seqPattern={};
function seqPreset(){
 const P={};SEQ_LANES.forEach(l=>P[l]=Array(16).fill(false));
 const put=(lane,steps)=>steps.forEach(i=>P[lane][i]=true);
 if(kitName==="trap"){
   put("kick",[0,7,10]);put("snare",[4,12]);put("hat",[0,2,4,6,8,10,12,14,15]);
   put("openHat",[14]);
 }else if(kitName==="soul"){
   put("kick",[0,6,8]);put("snare",[4,12]);put("hat",[0,2,4,6,8,10,12,14]);
   put("rim",[7,15]);
 }else if(kitName==="rock"){
   put("kick",[0,8,10]);put("snare",[4,12]);put("hat",[0,2,4,6,8,10,12,14]);
   put("crash",[0]);put("tomLo",[14,15]);
 }else{ // emo: driving, pretty, a little busy
   put("kick",[0,6,8,11]);put("snare",[4,12]);put("hat",[0,2,4,6,8,10,12,14]);
   put("openHat",[6]);put("tomHi",[14]);put("tomMid",[15]);
 }
 seqPattern=P;drawSequencer();
}
function drawSequencer(){
 const el=$("#sequencer");if(!el)return;
 el.innerHTML=seqPattern[seqLane].map((on,i)=>
  `<button class="seqStep${on?" on":""}${i%4===0?" beat":""}" data-step="${i}">${i+1}</button>`).join("");
 el.querySelectorAll(".seqStep").forEach(b=>b.onclick=()=>{
   audio();const i=+b.dataset.step;
   seqPattern[seqLane][i]=!seqPattern[seqLane][i];
   if(seqPattern[seqLane][i])drum(seqLane,.85,{noRecord:true,noGhost:true});
   drawSequencer();
 });
 $("#seqLanes").innerHTML=SEQ_LANES.map(l=>
  `<button class="chip${l===seqLane?" sel":""}" data-lane="${l}">${l.replace("tomHi","tom hi").replace("tomMid","tom mid").replace("tomLo","floor").replace("openHat","open hat")}</button>`).join("");
 $$("#seqLanes button").forEach(b=>b.onclick=()=>{seqLane=b.dataset.lane;drawSequencer();});
}
function buildSequencer(){
 if(!Object.keys(seqPattern).length)seqPreset();else drawSequencer();
}
function seqTick(){
 const bpm=+$("#seqTempo").value,stepMs=60000/bpm/4;
 SEQ_LANES.forEach(lane=>{
   if(seqPattern[lane]&&seqPattern[lane][seqStep]){
     const accent=seqStep%4===0?.95:seqStep%2===0?.78:.62;
     const swingMs=seqStep%2===1?stepMs*.16:0; /* laid-back off-beats */
     setTimeout(()=>drum(lane,humVel(accent,.1),{noRecord:true,noGhost:true}),
       Math.max(0,swingMs+humMs(6)));
   }
 });
 $$("#sequencer .seqStep").forEach((b,i)=>b.classList.toggle("playing",i===seqStep));
 seqStep=(seqStep+1)%16;
 seqTimer=setTimeout(seqTick,stepMs);
}
$("#seqPlay").onclick=e=>{
 audio();seqOn=!seqOn;
 e.target.textContent=seqOn?"⏸ Stop groove":"▶ Play groove";
 if(seqOn){seqStep=0;seqTick();ghostSay(KITS[kitName].label+" groove. now play over it.");}
 else{clearTimeout(seqTimer);$$("#sequencer .seqStep").forEach(b=>b.classList.remove("playing"));}
};
$("#seqPreset").onclick=()=>{audio();seqPreset();ghostSay("preset loaded — now break it your way");};
$("#seqClear").onclick=()=>{SEQ_LANES.forEach(l=>seqPattern[l]=Array(16).fill(false));drawSequencer();};
$("#seqTempo").oninput=e=>$("#seqTempoLabel").textContent=e.target.value+" BPM";
$("#kitSelect").onchange=e=>{audio();kitName=e.target.value;seqPreset();
 drum("kick",.9,{noRecord:true});setTimeout(()=>drum("snare",.85,{noRecord:true}),180);
 setTimeout(()=>drum("crash",.6,{noRecord:true}),360);
 ghostSay(KITS[kitName].label+" kit. hear the difference?");};
$("#hatToggle").onclick=e=>{hatOpen=!hatOpen;
 e.target.textContent="Hi-hat: "+(hatOpen?"open":"closed");
 e.target.classList.toggle("sel",hatOpen);audio();drum("hat",.8,{noRecord:true});};
$$("#drumTech button").forEach(b=>b.onclick=()=>{
 drumTech=b.dataset.tech;
 $$("#drumTech button").forEach(x=>x.classList.toggle("sel",x===b));
 techSay("drum technique: "+drumTech);
});

/* ---------- technique wiring: guitar mode, palm, pedal ---------- */
$("#gModeChord").onclick=()=>{guitarMode="chord";
 $("#gModeChord").classList.add("sel");$("#gModeLead").classList.remove("sel");
 techSay("chord fingers: hold shape, strum with other hand");};
$("#gModeLead").onclick=()=>{guitarMode="lead";
 $("#gModeLead").classList.add("sel");$("#gModeChord").classList.remove("sel");
 techSay("lead: bend ↑ · shake = vibrato · slide · hammer-on · top-edge harmonic");};
$("#palmPressure").oninput=e=>{
 palmPressure=e.target.value/100;
 $("#palmLabel").textContent=palmPressure<.3?"light, ringy":palmPressure<.7?"medium chunk":"heavy chug, dead strings";
 if(palmPressure>.05&&!palmMute){palmMute=true;$("#palm").textContent="Palm mute: on";$("#palm").classList.add("sel");}
};
(function(){
 const pedal=$("#sustainPedal");if(!pedal)return;
 const on=e=>{e.preventDefault();audio();sustainOn=true;pedal.classList.add("on");
   pedal.textContent=" Pedal DOWN — ringing";};
 const off=()=>{sustainOn=false;pedal.classList.remove("on");
   pedal.textContent=" Hold sustain pedal";};
 pedal.addEventListener("pointerdown",on);
 pedal.addEventListener("pointerup",off);
 pedal.addEventListener("pointercancel",off);
 pedal.addEventListener("pointerleave",off);
})();

buildAnatomy();drawGuitar();drawBass();buildDrums();applyGenre(genreName);loadDemos();

/* ---------- Universal tuner: any instrument, string-by-string ---------- */
const TUNINGS={
 "Guitar · Standard":{inst:"guitar",strings:[["6 · E",40],["5 · A",45],["4 · D",50],["3 · G",55],["2 · B",59],["1 · e",64]]},
 "Guitar · Drop D":{inst:"guitar",strings:[["6 · D",38],["5 · A",45],["4 · D",50],["3 · G",55],["2 · B",59],["1 · e",64]]},
 "Guitar · DADGAD":{inst:"guitar",strings:[["6 · D",38],["5 · A",45],["4 · D",50],["3 · G",55],["2 · A",57],["1 · d",62]]},
 "Guitar · FACGCE (Midwest emo)":{inst:"guitar",strings:[["6 · F",41],["5 · A",45],["4 · C",48],["3 · G",55],["2 · C",60],["1 · e",64]]},
 "Guitar · Half-step down":{inst:"guitar",strings:[["6 · E♭",39],["5 · A♭",44],["4 · D♭",49],["3 · G♭",54],["2 · B♭",58],["1 · e♭",63]]},
 "Song · Coldplay — Yellow (E A B G B E♭)":{inst:"guitar",strings:[["6 · E",40],["5 · A",45],["4 · B",47],["3 · G",55],["2 · B",59],["1 · e♭",63]]},
 "Bass · Standard":{inst:"bass",strings:[["4 · E",28],["3 · A",33],["2 · D",38],["1 · G",43]]},
 "Ukulele · Standard":{inst:"uke",strings:[["4 · G",67],["3 · C",60],["2 · E",64],["1 · A",69]]},
 "Violin · Standard":{inst:"violin",strings:[["4 · G",55],["3 · D",62],["2 · A",69],["1 · E",76]]},
 "Chromatic · any instrument":{inst:"chromatic",strings:[]}
};
let uniPreset="Guitar · Standard",uniManual=-1,uniDone=new Set(),uniCustom=null,uniSavedName=null;
function uniCurrent(){return uniCustom||TUNINGS[uniPreset];}
let uniOn=false,uniStream=null,uniRAF=null,uniSmooth=null,uniInTuneSince=null,uniLastHeard=0,uniActive=-1;
const uniA4=()=>+($("#a4Select")?$("#a4Select").value:440);
const uniFreq=midi=>uniA4()*Math.pow(2,(midi-69)/12);
const uniCents=(midiFloat,targetMidi)=>(midiFloat-targetMidi)*100;
let uniDisplay="words";
try{uniDisplay=localStorage.getItem("mfv-tuner-display")==="numbers"?"numbers":"words";}catch(e){}
const spellNote=midi=>NAMES[midi%12].replace("#"," sharp")+(NAMES[midi%12].includes("#")?"":" natural");
function uniWordsFor(cents){
 const abs=Math.abs(cents),dir=cents<0?"flat":"sharp",turn=cents<0?"turn up":"turn down",arrow=cents<0?"↑":"↓";
 if(abs<=5)return{main:"perfect — that's the note ",hint:"✓ PERFECT — hold it, don't touch that peg"};
 if(abs<=15)return{main:"almost there — a tiny bit "+dir,hint:turn+" slowly "+arrow+" just a hair"};
 if(abs<=35)return{main:"a little "+dir,hint:turn+" slowly "+arrow};
 if(abs<=70)return{main:"pretty "+dir,hint:"keep "+turn.replace("turn","turning")+" "+arrow};
 return{main:"way "+dir,hint:turn+" a lot "+arrow+" — or check you're on the right string"};
}
function uniSetDisplay(mode){
 uniDisplay=mode==="numbers"?"numbers":"words";
 try{localStorage.setItem("mfv-tuner-display",uniDisplay);}catch(e){}
 $("#uniWords").classList.toggle("sel",uniDisplay==="words");
 $("#uniNumbers").classList.toggle("sel",uniDisplay==="numbers");
 renderUniStrings();
}
function uniNearestString(midiFloat,strings){
 let best=-1,bestDist=1e9;
 strings.forEach((s,i)=>{const d=Math.abs(midiFloat-s[1]);if(d<bestDist){bestDist=d;best=i;}});
 return best;
}
function uniRefTone(midi){
 audio();const inst=uniCurrent().inst;
 if(uniA4()===440&&(inst==="guitar"||inst==="bass"||inst==="uke")){
   pluck(midi,.9,{bass:inst==="bass",noRecord:true,noGhost:true});return;
 }
 const t=AC.currentTime,f=uniFreq(midi),g=AC.createGain();
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.42,t+.02);
 g.gain.setValueAtTime(.42,t+1.1);g.gain.exponentialRampToValueAtTime(.0001,t+2);
 [1,2,3].forEach((h,i)=>{const o=AC.createOscillator();o.type=i?"sine":"triangle";
   o.frequency.value=f*h;const og=AC.createGain();og.gain.value=[1,.35,.12][i];
   o.connect(og);og.connect(g);o.start(t);o.stop(t+2.1);});
 out(g,.25);
}
function uniProgressText(){
 const total=uniCurrent().strings.length;
 $("#uniProgress").textContent=total?uniDone.size+"/"+total+" strings ✓":"";
}
function renderUniStrings(){
 const strings=uniCurrent().strings,box=$("#uniStrings");
 box.innerHTML=strings.map((s,i)=>
  `<button class="uniString${uniDone.has(i)?" done":""}${i===uniActive?" active":""}" data-uni="${i}">${uniDone.has(i)?"✓ ":""}${s[0]}<small>${uniDisplay==="words"?spellNote(s[1]):nname(s[1])+" · "+uniFreq(s[1]).toFixed(1)+" Hz"}</small></button>`).join("");
 box.querySelectorAll(".uniString").forEach(b=>b.onclick=()=>{
   const i=+b.dataset.uni;uniManual=i;uniActive=i;
   $("#uniAuto").classList.remove("sel");
   uniRefTone(strings[i][1]);renderUniStrings();
   $("#uniTarget").textContent="locked: string "+strings[i][0]+" ("+nname(strings[i][1])+")";
   $("#uniHint").textContent="match that tone, then check the needle";
   ghostSay("string "+strings[i][0]+". hear it? now be it.");
   if(uniCustom)uniLoadEditor(i);
 });
 uniProgressText();
}
function uniResetDisplay(msg){
 uniSmooth=null;uniActive=-1;uniInTuneSince=null;
 $("#uniNote").textContent="—";$("#uniNote").classList.remove("dim");
 $("#uniCents").textContent="";$("#uniGauge").classList.remove("inTune");
 $("#uniNeedleG").style.transform="rotate(0deg)";
 $("#uniTarget").textContent=uniCurrent().strings.length?
   "play any string — I'll find it":"chromatic: play any note";
 $("#uniHint").textContent=msg||"play one string, let it ring";
 renderUniStrings();
}
function uniCelebrate(idx){
 const strings=uniCurrent().strings;
 if(uniDone.size>=strings.length){
   ghostSay(pick(["ALL STRINGS IN TUNE. she's SINGING now ",
     "fully tuned!! go make something pretty, immediately",
     "that guitar is legally a weapon now. play."]));
   ghostSing(strings[strings.length-1][1]+12);
 }else{
   ghostSay(pick(["✓ "+strings[idx][0]+" locked. next string, you got this",
     "in tune!! that string is behaving now",
     "✓ perfect. "+uniDone.size+" down, "+(strings.length-uniDone.size)+" to go"]));
 }
}
function uniShowPitch(freq){
 const midiFloatRaw=69+12*Math.log2(freq/uniA4());
 if(uniSmooth===null||Math.abs(midiFloatRaw-uniSmooth)>1.5)uniSmooth=midiFloatRaw;
 else uniSmooth+= (midiFloatRaw-uniSmooth)*.35; // steady needle, no jitter
 uniLastHeard=Date.now();
 const strings=uniCurrent().strings;
 let targetMidi,targetLabel,idx=-1;
 if(strings.length){
   idx=uniManual>=0?uniManual:uniNearestString(uniSmooth,strings);
   targetMidi=strings[idx][1];
   targetLabel="string "+strings[idx][0]+" · target "+nname(targetMidi);
 }else{
   targetMidi=Math.round(uniSmooth);
   targetLabel="nearest note "+nname(targetMidi);
 }
 if(idx!==uniActive){uniActive=idx;uniInTuneSince=null;renderUniStrings();}
 const cents=uniCents(uniSmooth,targetMidi),abs=Math.abs(cents);
 const inTune=abs<=5,near=abs<=15;
 $("#uniNote").textContent=nname(Math.round(uniSmooth));
 $("#uniNote").classList.remove("dim");
 $("#uniTarget").textContent=uniDisplay==="words"?
   targetLabel+" — aim for "+spellNote(targetMidi):targetLabel;
 $("#uniCents").textContent=uniDisplay==="words"?uniWordsFor(cents).main:
   (cents>0?"+":"")+Math.round(cents)+" cents · "+freq.toFixed(1)+" Hz";
 $("#uniNeedleG").style.transform="rotate("+(Math.max(-50,Math.min(50,cents))*.9)+"deg)";
 $("#uniGauge").classList.toggle("inTune",inTune);
 $("#uniHint").textContent=uniDisplay==="words"?uniWordsFor(cents).hint:
   inTune?"✓ IN TUNE — hold it…":
   near?(cents<0?"so close — tune UP a hair ↑":"so close — tune DOWN a hair ↓"):
   cents<0?"flat — tune UP ↑":"sharp — tune DOWN ↓";
 if(inTune&&idx>=0&&!uniDone.has(idx)){
   if(uniInTuneSince===null)uniInTuneSince=Date.now();
   else if(Date.now()-uniInTuneSince>650){
     uniDone.add(idx);uniInTuneSince=null;renderUniStrings();uniCelebrate(idx);
   }
 }else if(!inTune)uniInTuneSince=null;
}
function stopUniMic(){
 uniOn=false;cancelAnimationFrame(uniRAF);
 if(uniStream)uniStream.getTracks().forEach(t=>t.stop());
 uniStream=null;
 $("#uniMic").textContent=" Start Tuner";
 uniResetDisplay("tuner off — tap Start when ready");
}
async function toggleUniMic(){
 if(uniOn){stopUniMic();return;}
 if(micOn)toggleMic(); // one mic at a time
 audio();
 try{
   uniStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
 }catch(e){
   $("#uniHint").textContent="Mic blocked — allow microphone, use headphones.";
   ghostSay("mic said no. check permissions, I believe in you");return;
 }
 const src=AC.createMediaStreamSource(uniStream);
 const analyser=AC.createAnalyser();analyser.fftSize=4096;src.connect(analyser);
 const buf=new Float32Array(analyser.fftSize);
 if(!pitchDetector){
   try{const mod=await import("https://esm.sh/pitchy@4");
     pitchDetector=mod.PitchDetector.forFloat32Array(analyser.fftSize);
   }catch(e){pitchDetector=null;}
 }
 uniOn=true;$("#uniMic").textContent="⏹ Stop Tuner";
 uniResetDisplay("listening… play one string");
 ghostSay("tuner ears ON. one string, let it ring ");
 const loop=()=>{
   if(!uniOn)return;
   analyser.getFloatTimeDomainData(buf);
   let rms=0;for(let i=0;i<buf.length;i+=4)rms+=buf[i]*buf[i];
   rms=Math.sqrt(rms/(buf.length/4));
   let freq=-1,clarity=0;
   if(rms>.008){
     if(pitchDetector){[freq,clarity]=pitchDetector.findPitch(buf,AC.sampleRate);}
     else{[freq,clarity]=autocorrPitch(buf,AC.sampleRate);}
   }
   if(freq>30&&freq<1600&&clarity>.8)uniShowPitch(freq);
   else if(Date.now()-uniLastHeard>900&&uniSmooth!==null){
     $("#uniNote").classList.add("dim");
     $("#uniHint").textContent="play a string, let it ring…";
     $("#uniGauge").classList.remove("inTune");
   }
   uniRAF=requestAnimationFrame(loop);
 };
 loop();
}
(function initUniTuner(){
 // gauge ticks every 10 cents
 let ticks="";
 for(let c=-50;c<=50;c+=10){
   const a=(c*.9-90)*Math.PI/180,r1=c===0?112:122,r2=134;
   ticks+=`<line x1="${(160+r1*Math.cos(a)).toFixed(1)}" y1="${(170+r1*Math.sin(a)).toFixed(1)}" x2="${(160+r2*Math.cos(a)).toFixed(1)}" y2="${(170+r2*Math.sin(a)).toFixed(1)}" stroke="rgba(232,228,220,${c===0?.9:.4})" stroke-width="${c===0?3:2}"/>`;
 }
 $("#uniTicks").innerHTML=ticks;
 $("#uniMic").onclick=toggleUniMic;
 $("#uniWords").onclick=()=>{uniSetDisplay("words");ghostSay("words mode. plain and simple, I got you.");};
 $("#uniNumbers").onclick=()=>{uniSetDisplay("numbers");ghostSay("numbers mode. Hz, cents, exact science.");};
 uniSetDisplay(uniDisplay);
 $("#tunerPreset").onchange=e=>{
   if(e.target.value.startsWith("custom:")){uniLoadSaved(e.target.value.slice(7));return;}
   uniPreset=e.target.value;uniCustom=null;uniSavedName=null;uniManual=-1;uniDone=new Set();
   $("#uniEditor").classList.add("hidden");
   $("#uniAuto").classList.add("sel");
   uniResetDisplay("play one string, let it ring");
   ghostSay(uniPreset+" — taste. tap a string to hear it first if you want.");
 };
 $("#a4Select").onchange=()=>{renderUniStrings();
   ghostSay("A4 = "+uniA4()+" Hz. fancy.");};
 $("#uniAuto").onclick=()=>{uniManual=-1;$("#uniAuto").classList.add("sel");
   uniResetDisplay("auto-detect on — play any string");};
 $("#uniPlayAll").onclick=()=>{
   const strings=uniCurrent().strings;
   if(!strings.length){uniRefTone(69);ghostSay("chromatic mode — that's your A4 reference.");return;}
   strings.forEach((s,i)=>setTimeout(()=>{uniActive=i;renderUniStrings();uniRefTone(s[1]);},i*520));
   ghostSay("hear them all? now match me string by string.");
 };
 renderUniStrings();
})();

/* ---------- Custom tuning builder: any string -> any note, saved by song ---------- */
let uniEditIdx=0;
const uniSavedList=()=>{try{return JSON.parse(localStorage.getItem("mfv-tunings")||"[]");}catch(e){return[];}};
function uniRefreshSavedOptions(){
 const list=uniSavedList(),grp=$("#uniSavedGroup");
 grp.innerHTML=list.map(t=>`<option value="custom:${t.name.replace(/"/g,"&quot;")}">★ ${t.name}</option>`).join("");
}
function uniLoadEditor(i){
 if(!uniCustom)return;
 uniEditIdx=Math.max(0,Math.min(i,uniCustom.strings.length-1));
 const s=uniCustom.strings[uniEditIdx];
 $("#uniEditTitle").textContent="String "+s[0]+" → target "+nname(s[1]);
 $("#uniNoteSel").value=String(s[1]%12);
 $("#uniOctSel").value=String(Math.floor(s[1]/12)-1);
}
function uniApplyTarget(midi,hear=true){
 if(!uniCustom)return;
 midi=Math.max(24,Math.min(84,Math.round(midi)));
 const s=uniCustom.strings[uniEditIdx];
 s[1]=midi;s[0]=s[0].split(" · ")[0]+" · "+NAMES[midi%12];
 uniDone.delete(uniEditIdx);uniManual=uniEditIdx;uniActive=uniEditIdx;
 $("#uniAuto").classList.remove("sel");
 renderUniStrings();uniLoadEditor(uniEditIdx);
 $("#uniTarget").textContent="locked: string "+s[0]+" ("+nname(midi)+")";
 $("#uniHint").textContent="tune that string to "+nname(midi)+" — needle guides you";
 if(hear)uniRefTone(midi);
}
function uniStartCustom(){
 const base=uniCurrent().strings.length?uniCurrent():TUNINGS["Guitar · Standard"];
 uniCustom={name:"Custom",inst:base.inst==="chromatic"?"guitar":base.inst,
   strings:base.strings.map(s=>[s[0],s[1]])};
 uniSavedName=null;uniDone=new Set();uniManual=0;uniActive=0;
 $("#uniEditor").classList.remove("hidden");
 $("#uniDeleteSaved").classList.add("hidden");
 $("#uniSaveName").value="";
 renderUniStrings();uniLoadEditor(0);
 $("#uniTarget").textContent="custom tuning — tap a string, set its note";
 $("#uniHint").textContent="any string, any note. make it yours";
 ghostSay("custom tuning mode ✏ low E down to D for one song? say less.");
}
function uniLoadSaved(name){
 const t=uniSavedList().find(x=>x.name===name);
 if(!t)return;
 uniCustom={name:t.name,inst:t.inst,strings:t.strings.map(s=>[s[0],s[1]])};
 uniSavedName=name;uniDone=new Set();uniManual=-1;uniActive=-1;
 $("#uniAuto").classList.add("sel");
 $("#uniEditor").classList.remove("hidden");
 $("#uniDeleteSaved").classList.remove("hidden");
 $("#uniSaveName").value=name;
 uniResetDisplay("play one string, let it ring");
 uniLoadEditor(0);
 ghostSay("★ "+name+" loaded. tune up, then play it like the song deserves.");
}
(function initUniCustom(){
 $("#uniNoteSel").innerHTML=NAMES.map((n,i)=>`<option value="${i}">${n}</option>`).join("");
 $("#uniOctSel").innerHTML=[1,2,3,4,5,6].map(o=>`<option value="${o}">octave ${o}</option>`).join("");
 uniRefreshSavedOptions();
 $("#uniCustomBtn").onclick=()=>{audio();uniStartCustom();};
 const fromSelects=()=>uniApplyTarget((+$("#uniOctSel").value+1)*12+(+$("#uniNoteSel").value));
 $("#uniNoteSel").onchange=fromSelects;
 $("#uniOctSel").onchange=fromSelects;
 $("#uniSemiDown").onclick=()=>{if(uniCustom)uniApplyTarget(uniCustom.strings[uniEditIdx][1]-1);};
 $("#uniSemiUp").onclick=()=>{if(uniCustom)uniApplyTarget(uniCustom.strings[uniEditIdx][1]+1);};
 $("#uniHearTarget").onclick=()=>{if(uniCustom)uniRefTone(uniCustom.strings[uniEditIdx][1]);};
 const renumber=()=>uniCustom.strings.forEach((s,i)=>
   s[0]=(uniCustom.strings.length-i)+" · "+NAMES[s[1]%12]);
 $("#uniAddString").onclick=()=>{
   if(!uniCustom||uniCustom.strings.length>=8)return;
   const last=uniCustom.strings[uniCustom.strings.length-1];
   uniCustom.strings.push(["x",Math.min(84,last[1]+5)]);renumber();
   uniDone=new Set();renderUniStrings();uniLoadEditor(uniCustom.strings.length-1);
   ghostSay("extra string?! okay extended range era");
 };
 $("#uniRemoveString").onclick=()=>{
   if(!uniCustom||uniCustom.strings.length<=1)return;
   uniCustom.strings.splice(uniEditIdx,1);renumber();
   uniDone=new Set();uniManual=-1;uniActive=-1;
   renderUniStrings();uniLoadEditor(0);
 };
 $("#uniSave").onclick=()=>{
   if(!uniCustom)return;
   const name=$("#uniSaveName").value.trim();
   if(!name){ghostSay("name it first — song name, vibe name, anything");$("#uniSaveName").focus();return;}
   const list=uniSavedList().filter(t=>t.name!==name);
   list.push({name,inst:uniCustom.inst,strings:uniCustom.strings.map(s=>[s[0],s[1]])});
   localStorage.setItem("mfv-tunings",JSON.stringify(list));
   uniSavedName=name;uniCustom.name=name;uniRefreshSavedOptions();
   $("#tunerPreset").value="custom:"+name;
   $("#uniDeleteSaved").classList.remove("hidden");
   ghostSay("★ saved: "+name+". it's in your tunings forever now.");
 };
 $("#uniDeleteSaved").onclick=()=>{
   if(!uniSavedName)return;
   localStorage.setItem("mfv-tunings",
     JSON.stringify(uniSavedList().filter(t=>t.name!==uniSavedName)));
   ghostSay("deleted ★ "+uniSavedName+". gone but not forgotten");
   uniSavedName=null;uniRefreshSavedOptions();
   $("#uniDeleteSaved").classList.add("hidden");
   $("#tunerPreset").value=uniPreset;
 };
})();

/* ---------- Console: mixer faders + live waveform/meter ---------- */
function startScope(){
 const cv=$("#waveform");if(!cv||!analyser||startScope.on)return;startScope.on=true;
 const ctx=cv.getContext("2d"),data=new Uint8Array(analyser.fftSize);
 const dot=document.querySelector(".recDot");if(dot)dot.classList.add("live");
 (function draw(){
  requestAnimationFrame(draw);
  analyser.getByteTimeDomainData(data);
  const W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
  ctx.strokeStyle="rgba(200,162,74,.16)";ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(0,H/2);ctx.lineTo(W,H/2);ctx.stroke();
  ctx.strokeStyle="#c8a24a";ctx.lineWidth=2;ctx.beginPath();
  let peak=0;const step=Math.ceil(data.length/W);
  for(let x=0;x<W;x++){let mn=255,mx=0;
    for(let j=0;j<step;j++){const v=data[x*step+j]||128;if(v<mn)mn=v;if(v>mx)mx=v;}
    peak=Math.max(peak,Math.abs(mx-128),Math.abs(128-mn));
    ctx.moveTo(x,(mn/255)*H);ctx.lineTo(x,(mx/255)*H);}
  ctx.stroke();
  const fill=$("#meterFill");if(fill)fill.style.height=Math.min(100,peak/128*118)+"%";
 })();
}
(function initMixer(){
 const bind=(id,key,apply,fmt)=>{
  const el=$(id);if(!el)return;
  el.addEventListener("input",()=>{
   MIX[key]=el.value/100;audio();apply(MIX[key]);
   const db=$("#db"+id.slice(4));if(db)db.textContent=fmt(MIX[key]);
  });
 };
 const pct=v=>Math.round(v*100);
 bind("#mixMaster","master",v=>{if(master)master.gain.setTargetAtTime(v,AC.currentTime,.03);},
   v=>v<=0?"-inf":(20*Math.log10(v)).toFixed(0)+" dB");
 bind("#mixVerb","verb",v=>{if(verbGain)verbGain.gain.setTargetAtTime(v,AC.currentTime,.03);},pct);
 bind("#mixDelay","delay",v=>{if(delayWet)delayWet.gain.setTargetAtTime(v*.6,AC.currentTime,.03);},pct);
 bind("#mixDrive","drive",v=>{if(driveGain)driveGain.gain.setTargetAtTime(.7+v*1.6,AC.currentTime,.03);},pct);
 bind("#mixWidth","width",v=>{if(widthGain)widthGain.gain.setTargetAtTime(v*.5,AC.currentTime,.03);},pct);
})();

/* ---------- Spacious layout: dropdowns, help + advanced behind menus ---------- */
(function declutter(){
 const wrap=(els,label,cls)=>{
  const list=els.filter(Boolean);if(!list.length)return;
  const d=document.createElement("details");d.className=cls||"more";
  const sm=document.createElement("summary");sm.textContent=label;d.appendChild(sm);
  list[0].parentNode.insertBefore(d,list[0]);
  list.forEach(el=>d.appendChild(el));
 };
 /* every hint becomes an optional "How it works" — screen stays calm */
 $$(".hint").forEach(h=>{
  if(h.id==="techReadout"||h.id==="liveGhost"||h.id==="uniProgress")return;
  if(h.closest("details"))return;
  wrap([h],"How it works","help");
 });
 /* guitar secondary controls */
 const palmRow=$("#palm")?$("#palm").closest(".row"):null;
 const palmLabel=$("#palmPressure")?$("#palmPressure").closest("label"):null;
 wrap([palmRow,palmLabel,$("#techReadout")],"More guitar controls");
 /* voice sliders */
 wrap(["#vPitch","#vOct","#vVerb"].map(id=>$(id)?$(id).closest("label"):null),"Voice controls");
 /* drum technique row */
 wrap([$("#drumTech")],"Playing techniques");
 /* tuner display toggle row */
 wrap([$("#uniDisplayRow")],"Display settings");
 /* instrument dropdown drives the existing chip wiring */
 const sel=$("#instSelect");
 if(sel)sel.addEventListener("change",()=>{
  const btn=document.querySelector(`#instRow button[data-inst="${sel.value}"]`);
  if(btn)btn.click();
 });
 /* mixer collapsed until asked */
 const mt=$("#mixerToggle"),mx=$("#mixer");
 if(mt&&mx)mt.addEventListener("click",()=>{
  const open=mx.classList.toggle("collapsed")===false;
  mt.setAttribute("aria-expanded",String(open));
  mt.textContent=open?"Mixer — hide":"Mixer";
 });
})();

/* ---------- Sampled instruments (free CDN, synth fallback) ----------
   Drums: Tone.js acoustic-kit. Melodic: FluidR3_GM soundfont (CC-BY 3.0,
   gleitz/midi-js-soundfonts). Piano grand: Salamander (above). */
const FLAT=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
const flatName=m=>FLAT[m%12]+(Math.floor(m/12)-1);
const SAMPLE_SETS={
 bass:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_bass_finger-mp3/",notes:[33,36,38,40,43,45,48,50,52,55]},
 guitarClean:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_guitar_clean-mp3/",notes:[40,45,48,52,55,57,60,64,67,69,72]},
 guitarNylon:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_guitar_nylon-mp3/",notes:[40,45,48,52,55,57,60,64,67,69]},
 rhodes:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_piano_1-mp3/",notes:[48,53,57,60,65,69,72,77,81]},
 wurli:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/electric_piano_2-mp3/",notes:[48,53,57,60,65,69,72,77]},
 oohs:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/voice_oohs-mp3/",notes:[60,65,69,72]},
 organ:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/drawbar_organ-mp3/",notes:[48,53,57,60,65,69,72,77]},
 clav:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/clavinet-mp3/",notes:[48,53,57,60,65,69,72,77]},
 vibes:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/vibraphone-mp3/",notes:[60,65,69,72,77,81]},
 marimba:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/marimba-mp3/",notes:[48,53,57,60,65,69,72]},
 harp:{base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/orchestral_harp-mp3/",notes:[48,53,57,60,65,69,72,77,81]}
};
const DRUM_SAMPLES={
 kick:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/kick.mp3",
 snare:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/snare.mp3",
 hat:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/hihat.mp3",
 tomHi:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom1.mp3",
 tomMid:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom2.mp3",
 tomLo:"https://tonejs.github.io/audio/drum-samples/acoustic-kit/tom3.mp3"
};
const sampleBufs={},sampleLoading=new Set();
let samplesStarted=false;
function loadSample(url){
 if(sampleBufs[url]||sampleLoading.has(url))return;
 sampleLoading.add(url);
 fetch(url).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer();})
  .then(ab=>AC.decodeAudioData(ab))
  .then(buf=>{sampleBufs[url]=buf;})
  .catch(()=>{/* synth fallback stays */})
  .finally(()=>sampleLoading.delete(url));
}
function preloadSamples(){
 if(samplesStarted||!AC)return;samplesStarted=true;
 Object.values(DRUM_SAMPLES).forEach(loadSample);
 Object.values(SAMPLE_SETS).forEach(set=>set.notes.forEach(m=>loadSample(set.base+flatName(m)+".mp3")));
}
const humVel=(v,amt=.12)=>Math.max(.03,Math.min(1.15,v*(1+(Math.random()*2-1)*amt)));
const humMs=(ms=7)=>(Math.random()*2-1)*ms;
/* Play nearest sampled note, pitch-shifted; velocity shapes gain + brightness.
   Returns a voice handle (bend/vibrato/stop) or null if not loaded yet. */
function playSampled(setName,midi,vel,opts={}){
 const set=SAMPLE_SETS[setName];if(!set||!AC)return null;
 let best=set.notes[0];
 for(const n of set.notes)if(Math.abs(n-midi)<Math.abs(best-midi))best=n;
 const buf=sampleBufs[set.base+flatName(best)+".mp3"];
 if(!buf)return null;
 const t=AC.currentTime+(opts.delay||0);
 const src=AC.createBufferSource();src.buffer=buf;
 src.playbackRate.value=Math.pow(2,(midi-best)/12)*(1+(Math.random()-.5)*.0015);
 const flt=AC.createBiquadFilter();flt.type="lowpass";
 flt.frequency.value=(900+5200*Math.pow(vel,1.4))*(opts.dark?1-.72*opts.dark:1);
 const g=AC.createGain();g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(vel*(opts.gain||.85),t+.006);
 const rel=opts.release||2.6;
 g.gain.setTargetAtTime(.0001,t+Math.max(.25,rel-.7),.32);
 src.connect(flt);flt.connect(g);
 if(opts.tremolo){ /* Rhodes/Wurli soul: slow tremolo + gentle stereo drift */
  const lfo=AC.createOscillator();lfo.frequency.value=4.6;
  const lg=AC.createGain();lg.gain.value=vel*.16;
  lfo.connect(lg);lg.connect(g.gain);lfo.start(t);lfo.stop(t+rel+.2);
 }
 if(opts.amp&&ampOn){g.connect(ampIn);const wg=AC.createGain();wg.gain.value=.18;g.connect(wg);wg.connect(verb);}
 else out(g,opts.wet??.28,opts.channel);
 src.start(t);src.stop(t+rel+.3);
 const voice={src,gain:g,baseMidi:midi,bend:0,vibDepth:0,vibPhase:0,stopped:false,
  setSemis(semi,glide=.03){this.bend=semi;
   src.playbackRate.setTargetAtTime(Math.pow(2,(midi-best+semi)/12),AC.currentTime,glide);},
  slideTo(newMidi){this.setSemis(newMidi-this.baseMidi,.055);},
  stop(fade=.12){if(this.stopped)return;this.stopped=true;
   try{g.gain.setTargetAtTime(.0001,AC.currentTime,fade/3);src.stop(AC.currentTime+fade+.05);}catch(e){}}};
 voice._vibTimer=setInterval(()=>{
  if(voice.stopped||voice.vibDepth<.01)return;
  voice.vibPhase+=.55;
  const semi=voice.bend+Math.sin(voice.vibPhase)*voice.vibDepth;
  src.playbackRate.setTargetAtTime(Math.pow(2,(midi-best+semi)/12),AC.currentTime,.018);
 },30);
 setTimeout(()=>clearInterval(voice._vibTimer),(rel+1)*1000);
 return voice;
}
function playDrumSample(kind,vel,when=0){
 const buf=sampleBufs[DRUM_SAMPLES[kind]];if(!buf||!AC)return false;
 const t=AC.currentTime+when;
 const src=AC.createBufferSource();src.buffer=buf;
 src.playbackRate.value=1+(Math.random()-.5)*.02; /* round-robin feel */
 const flt=AC.createBiquadFilter();flt.type="lowpass";
 flt.frequency.value=1400+9000*Math.pow(vel,1.3);
 const g=AC.createGain();g.gain.value=vel*1.05;
 src.connect(flt);flt.connect(g);out(g,.16,"drums");
 src.start(t);
 return true;
}

/* ---------- Studio editors: piano roll + drum roll, one transport ---------- */
const ROLL_STEPS=16,ROLL_LANES=["crash","openHat","hat","tomHi","tomMid","tomLo","snare","kick"];
const rollNotes=new Map(); /* "midi:step" -> velocity */
const rollDrums=new Map(); /* "lane:step" -> velocity */
let rollOn=false,rollStep=0,rollTimer=null,rollHuman=true;
const rollKey=(a,b)=>a+":"+b;
function drawPianoRoll(){
 const el=$("#pianoRoll");if(!el)return;
 const base=+($("#rollOctave")?$("#rollOctave").value:60);
 let html="";
 for(let m=base+11;m>=base;m--){
  const black=[1,3,6,8,10].includes(m%12);
  html+=`<div class="rollRow"><span class="rollLabel${black?" black":""}">${nname(m)}</span>`;
  for(let st=0;st<ROLL_STEPS;st++){
   const v=rollNotes.get(rollKey(m,st));
   html+=`<button class="rollCell${st%4===0?" beat":""}${black?" blackRow":""}${v?" on":""}"
     data-midi="${m}" data-step="${st}" ${v?`style="opacity:${.35+v*.65}"`:""}
     aria-label="${nname(m)} step ${st+1}"></button>`;
  }
  html+="</div>";
 }
 el.innerHTML=html;
 el.querySelectorAll(".rollCell").forEach(c=>c.onclick=()=>{
  audio();const m=+c.dataset.midi,st=+c.dataset.step,k=rollKey(m,st);
  if(rollNotes.has(k))rollNotes.delete(k);
  else{rollNotes.set(k,+$("#rollVel").value/100);rollPlayNote(m,+$("#rollVel").value/100);}
  drawPianoRoll();
 });
}
function drawDrumRoll(){
 const el=$("#drumRoll");if(!el)return;
 const labels={crash:"CRASH",openHat:"OPEN",hat:"HAT",tomHi:"TOM H",tomMid:"TOM M",tomLo:"TOM L",snare:"SNARE",kick:"KICK"};
 let html="";
 for(const lane of ROLL_LANES){
  html+=`<div class="rollRow"><span class="rollLabel">${labels[lane]}</span>`;
  for(let st=0;st<ROLL_STEPS;st++){
   const v=rollDrums.get(rollKey(lane,st));
   html+=`<button class="rollCell${st%4===0?" beat":""}${v?" on":""}"
     data-lane="${lane}" data-step="${st}" ${v?`style="opacity:${.35+v*.65}"`:""}
     aria-label="${labels[lane]} step ${st+1}"></button>`;
  }
  html+="</div>";
 }
 el.innerHTML=html;
 el.querySelectorAll(".rollCell").forEach(c=>c.onclick=()=>{
  audio();const lane=c.dataset.lane,st=+c.dataset.step,k=rollKey(lane,st);
  if(rollDrums.has(k))rollDrums.delete(k);
  else{const v=+$("#rollVel").value/100;rollDrums.set(k,v);drum(lane,v,{noRecord:true,noGhost:true});}
  drawDrumRoll();
 });
}
function rollPlayNote(midi,vel){
 const inst=$("#rollInst")?$("#rollInst").value:"rhodes";
 const v=rollHuman?humVel(vel,.09):vel;
 if(inst==="guitar")pluck(midi,v,{noRecord:true,noGhost:true});
 else if(inst==="bass")pluck(midi-12,v,{bass:true,noRecord:true,noGhost:true});
 else if(inst==="grand"){const keep=keysMode;keysMode="grand";pianoNote(midi,v);keysMode=keep;}
 else{const keep=keysMode;keysMode=["organ","vibes","harp"].includes(inst)?inst:"rhodes";pianoNote(midi,v);keysMode=keep;}
}
function rollTick(){
 const bpm=+$("#rollTempo").value,stepMs=60000/bpm/4;
 const swing=+$("#rollSwing").value/100;
 const delay=Math.max(0,(rollStep%2===1?stepMs*swing:0)+(rollHuman?humMs(6):0));
 setTimeout(()=>{
  if(!rollOn)return;
  rollNotes.forEach((vel,k)=>{
   const[m,st]=k.split(":").map(Number);
   if(st===rollStep)rollPlayNote(m,vel);
  });
  rollDrums.forEach((vel,k)=>{
   const[lane,st]=k.split(":");
   if(st===rollStep)drum(lane,rollHuman?humVel(vel,.1):vel,{noRecord:true,noGhost:true});
  });
  $$("#pianoRoll .rollCell,#drumRoll .rollCell").forEach(c=>
   c.classList.toggle("playing",+c.dataset.step===rollStep));
 },delay);
 rollStep=(rollStep+1)%ROLL_STEPS;
 rollTimer=setTimeout(rollTick,stepMs);
}
function rollSoulPreset(){
 rollNotes.clear();rollDrums.clear();
 const base=+($("#rollOctave")?$("#rollOctave").value:60);
 /* Am7 -> Dm7 soul voicings, laid-back placement */
 [[57,0,.62],[60,0,.55],[64,0,.6],[67,6,.5],[62,8,.58],[65,8,.52],[69,8,.6],[64,14,.45]]
  .forEach(([m,st,v])=>rollNotes.set(rollKey(base-3+(m-57),st),v));
 [[ "kick",0,.95],["kick",7,.7],["kick",10,.8],["snare",4,.9],["snare",12,.92],
  ["hat",0,.5],["hat",2,.32],["hat",4,.45],["hat",6,.3],["hat",8,.5],["hat",10,.32],
  ["hat",12,.45],["hat",14,.36],["openHat",14,.4]]
  .forEach(([lane,st,v])=>rollDrums.set(rollKey(lane,st),v));
 drawPianoRoll();drawDrumRoll();
}
(function initRolls(){
 drawPianoRoll();drawDrumRoll();rollSoulPreset();
 const ks=$("#keysSelect");
 if(ks){keysMode=ks.value;ks.addEventListener("change",()=>{audio();keysMode=ks.value;pianoNote(64,.75);});}
 const bind=(id,label,suffix)=>{const el=$(id);if(el)el.addEventListener("input",()=>{
   const l=$(label);if(l)l.textContent=el.value+suffix;});};
 bind("#rollVel","#rollVelLabel","");bind("#rollSwing","#rollSwingLabel","%");
 bind("#rollTempo","#rollTempoLabel"," BPM");
 const oct=$("#rollOctave");if(oct)oct.addEventListener("change",drawPianoRoll);
 const play=$("#rollPlay");
 if(play)play.onclick=()=>{
  audio();rollOn=!rollOn;
  play.textContent=rollOn?"Stop loop":"Play loop";
  if(rollOn){rollStep=0;rollTick();}
  else{clearTimeout(rollTimer);
   $$("#pianoRoll .rollCell,#drumRoll .rollCell").forEach(c=>c.classList.remove("playing"));}
 };
 const preset=$("#rollPreset");if(preset)preset.onclick=()=>{audio();rollSoulPreset();};
 const clear=$("#rollClear");if(clear)clear.onclick=()=>{
  rollNotes.clear();rollDrums.clear();drawPianoRoll();drawDrumRoll();};
 const hum=$("#rollHuman");if(hum)hum.onclick=()=>{
  rollHuman=!rollHuman;hum.textContent="Humanize: "+(rollHuman?"on":"off");
  hum.classList.toggle("sel",rollHuman);};
})();

/* ---------- DAW channel mixer: EQ / comp / saturation / sends per channel ---------- */
const CHAN_DEFAULT={gain:85,low:0,mid:0,high:0,comp:20,verb:25,delay:12,sat:10,muted:false};
const chanState={},chanNodes={};
["guitar","keys","bass","drums","voice"].forEach(c=>chanState[c]={...CHAN_DEFAULT});
function satCurve(amount){const c=new Float32Array(512),k=1+amount*4;
 for(let i=0;i<512;i++){const x=i/256-1;c[i]=Math.tanh(k*x)/Math.tanh(k);}return c;}
function channelIn(name){
 if(!AC)return master;
 if(chanNodes[name])return chanNodes[name].input;
 const st=chanState[name]||CHAN_DEFAULT;
 const input=AC.createGain();
 const low=AC.createBiquadFilter();low.type="lowshelf";low.frequency.value=180;
 const mid=AC.createBiquadFilter();mid.type="peaking";mid.frequency.value=900;mid.Q.value=.9;
 const high=AC.createBiquadFilter();high.type="highshelf";high.frequency.value=5200;
 const comp=AC.createDynamicsCompressor();comp.knee.value=16;comp.ratio.value=3;
 comp.attack.value=.005;comp.release.value=.16;
 const sat=AC.createWaveShaper();sat.oversample="2x";
 const fader=AC.createGain();
 const verbSend=AC.createGain(),delaySendCh=AC.createGain();
 input.connect(low);low.connect(mid);mid.connect(high);high.connect(comp);
 comp.connect(sat);sat.connect(fader);fader.connect(master);
 fader.connect(verbSend);verbSend.connect(verb);
 fader.connect(delaySendCh);delaySendCh.connect(delaySend);
 chanNodes[name]={input,low,mid,high,comp,sat,fader,verbSend,delaySendCh};
 applyChannel(name);
 return input;
}
function applyChannel(name){
 const n=chanNodes[name],st=chanState[name];if(!n||!st)return;
 const t=AC.currentTime;
 n.fader.gain.setTargetAtTime(st.muted?0:st.gain/100,t,.03);
 n.low.gain.setTargetAtTime(st.low,t,.03);
 n.mid.gain.setTargetAtTime(st.mid,t,.03);
 n.high.gain.setTargetAtTime(st.high,t,.03);
 n.comp.threshold.setTargetAtTime(-6-st.comp*.34,t,.03);
 n.sat.curve=satCurve(st.sat/100);
 n.verbSend.gain.setTargetAtTime(st.verb/100*.7,t,.03);
 n.delaySendCh.gain.setTargetAtTime(st.delay/100*.6,t,.03);
}
const CHAN_SLIDERS=[
 ["gain","Gain",0,120,v=>v],["low","Low EQ",-12,12,v=>(v>0?"+":"")+v+" dB"],
 ["mid","Mid EQ",-12,12,v=>(v>0?"+":"")+v+" dB"],["high","High EQ",-12,12,v=>(v>0?"+":"")+v+" dB"],
 ["comp","Compressor",0,100,v=>v],["sat","Saturation",0,100,v=>v],
 ["verb","Reverb send",0,100,v=>v],["delay","Delay send",0,100,v=>v]
];
function drawChanSliders(){
 const box=$("#chanSliders");if(!box)return;
 const name=$("#chanSelect").value,st=chanState[name];
 box.innerHTML=CHAN_SLIDERS.map(([key,label,min,max])=>
  `<label><span>${label}</span><input type="range" data-chan="${key}" min="${min}" max="${max}" value="${st[key]}">
   <span class="val" id="cv-${key}"></span></label>`).join("");
 box.querySelectorAll("input").forEach(inp=>{
  const key=inp.dataset.chan,fmt=CHAN_SLIDERS.find(s=>s[0]===key)[4];
  const show=()=>{$("#cv-"+key).textContent=fmt(+inp.value);};show();
  inp.addEventListener("input",()=>{audio();channelIn(name);
   chanState[name][key]=+inp.value;applyChannel(name);show();});
 });
 const mute=$("#chanMute");
 if(mute){mute.textContent=st.muted?"Unmute":"Mute";mute.classList.toggle("sel",st.muted);}
}
(function initChanMixer(){
 const sel=$("#chanSelect");if(!sel)return;
 drawChanSliders();
 sel.addEventListener("change",drawChanSliders);
 $("#chanMute").onclick=()=>{audio();const n=sel.value;channelIn(n);
  chanState[n].muted=!chanState[n].muted;applyChannel(n);drawChanSliders();};
 $("#chanReset").onclick=()=>{audio();const n=sel.value;channelIn(n);
  chanState[n]={...CHAN_DEFAULT};applyChannel(n);drawChanSliders();};
})();

/* ---------- Master effects rack (VST-style inserts) ---------- */
const FX={chorus:{on:false,amt:35},phaser:{on:false,amt:30},
 tape:{on:false,amt:30},vinyl:{on:false,amt:18},tremolo:{on:false,amt:40},
 autopan:{on:false,amt:40},crush:{on:false,amt:25}};
let fxNodes=null;
function buildFx(){
 if(fxNodes||!fxIn)return;
 /* chorus: modulated delay blended in */
 const chDelay=AC.createDelay(.06);chDelay.delayTime.value=.018;
 const chLfo=AC.createOscillator();chLfo.frequency.value=.7;
 const chLfoG=AC.createGain();chLfoG.gain.value=.005;
 chLfo.connect(chLfoG);chLfoG.connect(chDelay.delayTime);chLfo.start();
 const chGain=AC.createGain();chGain.gain.value=0;
 fxIn.connect(chDelay);chDelay.connect(chGain);chGain.connect(fxOut);
 /* phaser: swept allpass chain */
 let phIn=fxIn;const phStages=[];
 for(let i=0;i<4;i++){const ap=AC.createBiquadFilter();ap.type="allpass";ap.frequency.value=700;
  phIn.connect(ap);phIn=ap;phStages.push(ap);}
 const phLfo=AC.createOscillator();phLfo.frequency.value=.35;
 const phLfoG=AC.createGain();phLfoG.gain.value=480;
 phLfo.connect(phLfoG);phStages.forEach(ap=>phLfoG.connect(ap.frequency));phLfo.start();
 const phGain=AC.createGain();phGain.gain.value=0;
 phIn.connect(phGain);phGain.connect(fxOut);
 /* tape: extra dark echo */
 const tpDelay=AC.createDelay(1);tpDelay.delayTime.value=.42;
 const tpFb=AC.createGain();tpFb.gain.value=.34;
 const tpFilt=AC.createBiquadFilter();tpFilt.type="lowpass";tpFilt.frequency.value=1800;
 const tpGain=AC.createGain();tpGain.gain.value=0;
 fxIn.connect(tpDelay);tpDelay.connect(tpFilt);tpFilt.connect(tpFb);tpFb.connect(tpDelay);
 tpDelay.connect(tpGain);tpGain.connect(fxOut);
 /* vinyl: soft crackle bed */
 const vnSrc=AC.createBufferSource();vnSrc.buffer=noiseBuf(2);vnSrc.loop=true;
 const vnFilt=AC.createBiquadFilter();vnFilt.type="bandpass";vnFilt.frequency.value=4200;vnFilt.Q.value=.6;
 const vnGain=AC.createGain();vnGain.gain.value=0;
 vnSrc.connect(vnFilt);vnFilt.connect(vnGain);vnGain.connect(fxOut);vnSrc.start();
 /* tremolo: amplitude LFO on a parallel path */
 const trGain=AC.createGain();trGain.gain.value=0;
 const trLfo=AC.createOscillator();trLfo.frequency.value=5.2;
 const trDepth=AC.createGain();trDepth.gain.value=.35;
 trLfo.connect(trDepth);trDepth.connect(trGain.gain);trLfo.start();
 fxIn.connect(trGain);trGain.connect(fxOut);
 /* auto-pan: stereo sweep */
 let apGain=null;
 if(AC.createStereoPanner){const ap=AC.createStereoPanner();
  const apLfo=AC.createOscillator();apLfo.frequency.value=.6;
  const apDepth=AC.createGain();apDepth.gain.value=.8;
  apLfo.connect(apDepth);apDepth.connect(ap.pan);apLfo.start();
  apGain=AC.createGain();apGain.gain.value=0;
  fxIn.connect(ap);ap.connect(apGain);apGain.connect(fxOut);}
 /* crush: stepped waveshaper grit */
 const crShape=AC.createWaveShaper();const cc=new Float32Array(512);
 for(let i=0;i<512;i++){const x=i/256-1;cc[i]=Math.round(x*14)/14;}
 crShape.curve=cc;const crGain=AC.createGain();crGain.gain.value=0;
 fxIn.connect(crShape);crShape.connect(crGain);crGain.connect(fxOut);
 fxNodes={chorus:chGain,phaser:phGain,tape:tpGain,vinyl:vnGain,tremolo:trGain,autopan:apGain,crush:crGain};
 applyFx();
}
function applyFx(){
 if(!fxNodes)return;const t=AC.currentTime;
 const scale={chorus:.5,phaser:.45,tape:.4,vinyl:.05,tremolo:.55,autopan:.5,crush:.35};
 for(const k in FX)if(fxNodes[k])fxNodes[k].gain.setTargetAtTime(
  FX[k].on?FX[k].amt/100*scale[k]:0,t,.05);
}
(function initFxRack(){
 const box=$("#fxRack");if(!box)return;
 const labels={chorus:"Chorus",phaser:"Phaser",tape:"Tape Echo",vinyl:"Vinyl Dust",tremolo:"Tremolo",autopan:"Auto-Pan",crush:"Bit Crush"};
 box.innerHTML=Object.keys(FX).map(k=>
  `<div class="fxRow"><button class="chip" data-fx="${k}">${labels[k]}</button>
   <input type="range" data-fxamt="${k}" min="0" max="100" value="${FX[k].amt}" aria-label="${labels[k]} amount"></div>`).join("");
 box.querySelectorAll("[data-fx]").forEach(b=>b.onclick=()=>{
  audio();const k=b.dataset.fx;FX[k].on=!FX[k].on;
  b.classList.toggle("sel",FX[k].on);applyFx();});
 box.querySelectorAll("[data-fxamt]").forEach(inp=>inp.addEventListener("input",()=>{
  audio();FX[inp.dataset.fxamt].amt=+inp.value;applyFx();}));
})();

/* ---------- Pitch graph editor: sung vs corrected, drag = manual offset ---------- */
const AT_GRAPH=[];
function atGraphPush(sung,target){
 AT_GRAPH.push({sung,target});if(AT_GRAPH.length>160)AT_GRAPH.shift();
 const cv=$("#atGraph");if(!cv)return;const ctx=cv.getContext("2d");
 const W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
 ctx.fillStyle="#0b0b0d";ctx.fillRect(0,0,W,H);
 const midis=AT_GRAPH.flatMap(p=>[p.sung,p.target]);
 let lo=Math.min(...midis)-2,hi=Math.max(...midis)+2;if(hi-lo<8){hi+=4;lo-=4;}
 ctx.strokeStyle="rgba(200,162,74,.16)";ctx.lineWidth=1;
 for(let m=Math.ceil(lo);m<=hi;m++){if([0,2,4,5,7,9,11].includes(((m%12)+12)%12)){
  const y=H-(m-lo)/(hi-lo)*H;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}}
 const line=(key,color,w)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();
  AT_GRAPH.forEach((p,i)=>{const x=i/(159)*W,y=H-(p[key]-lo)/(hi-lo)*H;
   i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();};
 line("sung","rgba(232,228,220,.55)",1.4);line("target","#c8a24a",2.4);
 ctx.fillStyle="#9a968e";ctx.font="20px JetBrains Mono,monospace";
 ctx.fillText("sung —   corrected —   drag graph = manual shift "+(AT.manual>0?"+":"")+AT.manual.toFixed(1)+" st",14,28);
}
(function initVocalChain(){
 const chain=$("#atChain");if(!chain)return;
 chain.value=AT.chain||"soul";
 const harm=$("#atHarm");if(harm)harm.value=AT.harm||"off";
 const set=(id,val,label)=>{const el=$(id);if(el){el.value=val;const v=$(id+"Val");if(v)v.textContent=label;}};
 set("#atDeess",AT.deess,AT.deess+"%");set("#atGate",AT.gate,AT.gate+"%");
 set("#atHarmAmt",AT.harmAmt,AT.harmAmt+"%");set("#atDouble",AT.double,AT.double+"%");
 chain.onchange=e=>{AT.chain=e.target.value;atApplyChain();atSave();
  ghostSay(VOCAL_CHAINS[AT.chain].label+" chain loaded.");};
 if(harm)harm.onchange=e=>{audio();AT.harm=e.target.value;atApplyHarm();atSave();};
 [["#atDeess","deess"],["#atGate","gate"],["#atHarmAmt","harmAmt"],["#atDouble","double"]]
 .forEach(([id,prop])=>{const el=$(id);if(el)el.addEventListener("input",e=>{
   AT[prop]=+e.target.value;$(id+"Val").textContent=AT[prop]+"%";
   if(prop==="deess"&&AT.nodes&&AT.nodes.deess)
    AT.nodes.deess.gain.setTargetAtTime(-AT.deess/100*7,AC.currentTime,.05);
   if(prop==="harmAmt"||prop==="double")atApplyHarm();atSave();});});
 const cv=$("#atGraph");
 if(cv){let dragY=null,startManual=0;
  cv.addEventListener("pointerdown",e=>{dragY=e.clientY;startManual=AT.manual||0;cv.setPointerCapture(e.pointerId);});
  cv.addEventListener("pointermove",e=>{if(dragY===null)return;
   AT.manual=Math.max(-2,Math.min(2,startManual+(dragY-e.clientY)/45));
   if(AT_GRAPH.length)atGraphPush(AT_GRAPH[AT_GRAPH.length-1].sung,AT_GRAPH[AT_GRAPH.length-1].target);});
  cv.addEventListener("pointerup",()=>{dragY=null;});
  const clr=$("#atGraphClear");
  if(clr)clr.onclick=()=>{AT.manual=0;AT_GRAPH.length=0;
   const c=cv.getContext("2d");c.clearRect(0,0,cv.width,cv.height);atDisplay(null);};}
})();

/* ---------- Mastering: approx LUFS, EQ curve, reference matching ---------- */
const REF_PRESETS={
 soul:{label:"Soul warmth",target:-14,mix:{master:82,verb:42,delay:30,drive:38,width:48},
  chan:{voice:{low:-2,mid:1,high:2,comp:45,verb:38,delay:16,sat:18},
        keys:{low:1,mid:0,high:1,comp:25,verb:34,delay:12,sat:12}},fx:{chorus:25,vinyl:12}},
 rap:{label:"Rap punch",target:-11,mix:{master:88,verb:24,delay:26,drive:52,width:36},
  chan:{voice:{low:-4,mid:2,high:3,comp:65,verb:20,delay:22,sat:24},
        drums:{low:3,mid:-1,high:2,comp:55,verb:12,delay:4,sat:20}},fx:{tape:22}},
 pop:{label:"Pop gloss",target:-12,mix:{master:86,verb:36,delay:34,drive:34,width:56},
  chan:{voice:{low:-3,mid:1,high:4,comp:58,verb:30,delay:26,sat:14}},fx:{chorus:32,autopan:18}},
 emo:{label:"Emo twinkle",target:-14,mix:{master:80,verb:46,delay:38,drive:30,width:52},
  chan:{guitar:{low:-2,mid:1,high:3,comp:30,verb:42,delay:30,sat:10}},fx:{chorus:28,tape:18}},
 lofi:{label:"Lo-fi dust",target:-15,mix:{master:78,verb:40,delay:28,drive:58,width:30},
  chan:{keys:{low:2,mid:-1,high:-3,comp:40,verb:36,delay:18,sat:42}},fx:{vinyl:55,tape:35,crush:18}}};
function drawEqCurve(){
 const cv=$("#eqCurve");if(!cv)return;const ctx=cv.getContext("2d");
 const W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
 ctx.fillStyle="#0b0b0d";ctx.fillRect(0,0,W,H);
 ctx.strokeStyle="rgba(232,228,220,.14)";ctx.beginPath();ctx.moveTo(0,H/2);ctx.lineTo(W,H/2);ctx.stroke();
 const sel=$("#chanSelect"),st=chanState[sel?sel.value:"voice"]||CHAN_DEFAULT;
 const pts=[[0,st.low],[.28,st.low*.55+st.mid*.45],[.5,st.mid],[.74,st.mid*.4+st.high*.6],[1,st.high]];
 ctx.strokeStyle="#c8a24a";ctx.lineWidth=3;ctx.beginPath();
 pts.forEach(([x,db],i)=>{const px=x*W,py=H/2-db/12*(H/2-14);i?ctx.lineTo(px,py):ctx.moveTo(px,py);});
 ctx.stroke();
 ctx.fillStyle="#9a968e";ctx.font="20px JetBrains Mono,monospace";
 ctx.fillText((sel?sel.value:"voice")+" EQ  low "+st.low+"  mid "+st.mid+"  high "+st.high+" dB",14,28);
 ctx.fillText("20Hz        200        1k        5k        16k",14,H-12);
}
let lufsState={sum:0,n:0,peak:0,last:0};
function lufsTick(){
 const el=$("#lufsReadout");
 if(el&&analyser){
  const buf=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(buf);
  let s=0,pk=0;for(const v of buf){s+=v*v;pk=Math.max(pk,Math.abs(v));}
  const rms=Math.sqrt(s/buf.length);
  if(rms>.0005){lufsState.sum+=rms*rms;lufsState.n++;}
  lufsState.peak=Math.max(lufsState.peak*.995,pk);
  const mom=rms>.00001?20*Math.log10(rms)-3:-70;
  const integ=lufsState.n?10*Math.log10(lufsState.sum/lufsState.n)-3:-70;
  const peakDb=lufsState.peak>0?20*Math.log10(lufsState.peak):-70;
  el.innerHTML="Momentary ≈ <b>"+mom.toFixed(1)+" LUFS</b> · Integrated ≈ <b>"+
   integ.toFixed(1)+" LUFS</b> · Peak ≈ <b>"+peakDb.toFixed(1)+" dBFS</b>"+
   (peakDb>-1?" · ceiling close — ease master":" · headroom ok");
 }
 drawEqCurve();
 setTimeout(lufsTick,450);
}
(function initMastering(){
 const ceil=$("#masterCeil");if(!ceil)return;
 const show=()=>{$("#masterCeilVal").textContent=ceil.value+"%";};
 ceil.value=Math.round(MIX.master*100);show();
 ceil.addEventListener("input",()=>{audio();MIX.master=ceil.value/100;
  if(master)master.gain.setTargetAtTime(MIX.master,AC.currentTime,.04);show();
  const mm=$("#mixMaster");if(mm)mm.value=ceil.value;});
 const apply=$("#refApply");
 if(apply)apply.onclick=()=>{audio();const key=$("#refSelect").value,r=REF_PRESETS[key];
  Object.assign(MIX,r.mix);
  if(master)master.gain.setTargetAtTime(MIX.master/100*1.0,AC.currentTime,.05);
  if(verbGain)verbGain.gain.setTargetAtTime(MIX.verb/100,AC.currentTime,.05);
  if(delayWet)delayWet.gain.setTargetAtTime(MIX.delay/100*.8,AC.currentTime,.05);
  if(widthGain)widthGain.gain.setTargetAtTime(MIX.width/100*.5,AC.currentTime,.05);
  for(const ch in r.chan){Object.assign(chanState[ch],r.chan[ch]);channelIn(ch);applyChannel(ch);}
  for(const k in FX){FX[k].on=!!r.fx[k];if(r.fx[k])FX[k].amt=r.fx[k];}
  buildFx();applyFx();
  const box=$("#fxRack");if(box)box.querySelectorAll("[data-fx]").forEach(b=>
   b.classList.toggle("sel",FX[b.dataset.fx].on));
  drawChanSliders();drawEqCurve();
  $("#refInfo").textContent=r.label+" matched: mixer, channel EQ/comp/sends and FX set. Target ≈ "+
   r.target+" LUFS integrated. A/B by ear — reference matching is a starting point, not a copy.";
  ghostSay(r.label+" reference loaded. now make it yours.");};
 const cs=$("#chanSelect");if(cs)cs.addEventListener("change",drawEqCurve);
 lufsTick();
})();

/* ---------- Lessons ---------- */
const LESSONS={
 chordSwitch:{title:"Chord switches without stopping",body:"Goal: Em → G → C → D, strum hand never stops. 1) Lock Em, strum 4 slow. 2) Switch on beat 4, even if fingers land late. 3) Two minutes daily beats one long messy session. Boss level: same loop at genre tempo with palm mute on verses.",play:()=>["Em","G","C","D"].forEach((c,i)=>setTimeout(()=>pianoChord(c),i*850))},
 twinkle:{title:"Midwest twinkle riff",body:"Let open strings ring while one finger moves. FACGCE tuning in the Tuner tab, hammer-on/pull-off in Lead mode, delay + chorus from the FX rack. Pretty comes from ringing, not speed.",play:()=>[64,67,71,74,76,74,71,67].forEach((m,i)=>setTimeout(()=>pluck(m,.7),i*240))},
 soulPocket:{title:"Soul pocket",body:"Rhodes, swing 18–25%, chords a hair late, bass on 1 and the and-of-3. Am7 → Dm7 → G7 → Cmaj7. If it feels like nodding in a warm room, you are in the pocket.",play:()=>["Am7","Dm7","G7","Cmaj7"].forEach((c,i)=>setTimeout(()=>pianoChord(c),i*1050))},
 groove:{title:"Groove + ghost notes",body:"Kick on 1, snare on 2 and 4, hats steady, then ghost snares at low velocity between. In the Drum Roll, velocity is the difference between a beat and a groove.",play:()=>{drum("kick",.95);setTimeout(()=>drum("hat",.5),0);setTimeout(()=>drum("snare",.9),420);setTimeout(()=>drum("snare",.28),640);setTimeout(()=>drum("kick",.8),840);setTimeout(()=>drum("snare",.92),1260);}},
 vocal:{title:"Sing in key",body:"Headphones on, Autotune Soul preset, genre key auto. Sing one note, watch sung → corrected on the pitch graph. Then try Hard and feel the snap. Natural first, effect second.",play:()=>voiceNote(69)},
 mix:{title:"Vocal that sits",body:"High-pass the mud, de-ess the harsh S, compress steady, reverb behind not on top. Load the Rap or Soul vocal chain, then match a reference in Mastering and A/B.",play:()=>voiceNote(72)},
 master:{title:"Loud without crushing",body:"Watch integrated LUFS and peak together. Near −14 LUFS with peaks under −1 dBFS streams clean. Louder than that trades punch for volume — choose on purpose.",play:()=>{drum("kick",.95);pianoChord("Cmaj7");}},
 song:{title:"Finish a 30-second demo",body:"One progression, one groove, one melody, record it, save it, export the take. Finished small beats perfect never. Future you needs demos to steal from.",play:()=>["Am7","Dm7","G7","Cmaj7"].forEach((c,i)=>setTimeout(()=>pianoChord(c),i*700))}};
(function initLessons(){
 const sel=$("#lessonSelect");if(!sel)return;
 const show=()=>{const l=LESSONS[sel.value];
  $("#lessonBody").innerHTML="<b>"+l.title+"</b><br>"+l.body;};
 sel.onchange=show;show();
 $("#lessonPlay").onclick=()=>{audio();LESSONS[sel.value].play();};
})();

/* ---------- Demo export (master-bus audio take) ---------- */
(function initExport(){
 const btn=$("#exportBtn");if(!btn)return;
 let rec=null,chunks=[];
 btn.onclick=()=>{
  audio();
  if(rec&&rec.state==="recording"){rec.stop();return;}
  try{
   const dest=AC.createMediaStreamDestination();analyser.connect(dest);
   rec=new MediaRecorder(dest.stream);chunks=[];
   rec.ondataavailable=e=>chunks.push(e.data);
   rec.onstop=()=>{
    const blob=new Blob(chunks,{type:rec.mimeType||"audio/webm"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);
    a.download="music-future-vision-take.webm";a.click();
    btn.textContent="Export audio take";
    $("#demoInfo").textContent="Take exported ✓ (webm audio)";};
   rec.start();btn.textContent="Stop + download take";
   $("#demoInfo").textContent="Recording master bus — play your demo, then stop.";
  }catch(e){$("#demoInfo").textContent="Export not supported in this browser.";}
 };
 const dup=$("#demoDup");
 if(dup)dup.onclick=()=>{
  const list=JSON.parse(localStorage.getItem("mfv-demos")||"[]");
  if(!list.length){$("#demoInfo").textContent="No saved demo to duplicate yet.";return;}
  const copy=JSON.parse(JSON.stringify(list[list.length-1]));
  copy.name=copy.name+" copy";copy.at=Date.now();list.push(copy);
  localStorage.setItem("mfv-demos",JSON.stringify(list));loadDemos();
  $("#demoInfo").textContent="Duplicated ✓";};
})();

/* ---------- Knowledge base + local Q&A (original summaries, no copied text) ---------- */
const KB=[
["Guitar","Open chords that cover most songs","Em, G, C, D, Am and A cover a huge share of pop, soul and emo songs. Practice switching Em to G and C to D without stopping your strum hand — clean changes at slow tempo beat fast messy ones. Anchor fingers that stay put between chords."],
["Guitar","Barre chords without the pain","Roll your index finger slightly onto its bony side, keep your thumb centered behind the neck, and pull the neck gently toward you instead of squeezing harder. Practice F major at the 1st fret for one minute a day; buzzing strings usually mean one string is sitting in a finger joint crease."],
["Guitar","Midwest emo / math rock riff feel","The pretty twinkle sound comes from open strings ringing over moving fretted notes, hammer-ons and pull-offs, and chords with added 9ths. Try FACGCE tuning, let the top strings drone, and move one finger at a time on the low strings while everything rings."],
["Guitar","Alternate tunings worth knowing","Drop D (low string down a whole step) gives heavy one-finger power chords. DADGAD makes everything sound folk and open. Half-step down is easier on singing and bends. Song tunings like Coldplay Yellow (E A B G B Eb) exist so open strings match the record — use the Tuner tab presets."],
["Guitar","Bends and vibrato that sound human","Bend by pushing the string with two or three fingers supporting each other, and aim for a target note you can hear in your head first. Vibrato is a small repeated bend, not shaking the whole hand — slow and wide reads soulful, fast and narrow reads nervous."],
["Guitar","Fingerpicking basics","Thumb owns the low three strings, index/middle/ring own G/B/e. A simple Travis pattern alternates bass notes while fingers pluck a steady pattern on top. Keep the thumb metronome-steady and let the fingers be lazy — that contrast is the groove."],
["Guitar","Palm muting and dynamics","Rest the edge of your picking hand lightly on the strings near the bridge. More pressure equals shorter, chunkier notes. Dynamics — playing some notes soft on purpose — is what separates a riff that breathes from one that just repeats."],
["Guitar","Capo logic","A capo raises every string by the same amount, so chord shapes stay the same but sound higher. Capo 2 plus G shapes sounds in A. Use it to fit a song to your voice instead of relearning shapes."],
["Theory","Major scale and why it works","Whole, whole, half, whole, whole, whole, half steps. Every major key is that pattern from a different start note. The chords built from it follow I ii iii IV V vi — learn that sequence and you can predict most chord progressions."],
["Theory","Minor pentatonic: the safe solo scale","Five notes, almost impossible to sound wrong over blues, rock and soul. In A minor: A C D E G. Add the flat 5 between D and E for the blues note, but land on chord tones on strong beats so phrases resolve."],
["Theory","ii-V-I, the jazz/soul engine","In C major: Dm7, G7, Cmaj7. The ii sets up tension, the V pulls hard, the I resolves home. Neo-soul stretches each chord with 9ths and 13ths and slides between them. If a progression feels like it is floating home, it is probably this."],
["Theory","Chord extensions: 7ths, 9ths, 13ths","Stacking extra thirds on a triad adds color. Maj7 sounds dreamy, dominant 7 wants to move, minor 7 is smooth, add9 is the emo/pop sparkle. Rhodes and guitar voicings in soul music live on these — try Am9 instead of Am."],
["Theory","Modes in plain words","Modes are the major scale started on different notes. Dorian (start on 2) is minor but brighter — the funk/soul sound. Mixolydian (start on 5) is major with a flat 7 — blues-rock. Same notes, different home base, different mood."],
["Theory","Swing and groove","Swing delays the off-beat 16ths so pairs of notes limp in a good way. Around 55-60 percent swing feels like hip-hop and neo-soul; straight 50 percent feels like pop-punk. The drum roll swing slider here does exactly this."],
["Theory","Keys and the circle of fifths","Each step clockwise adds a sharp and moves the tonic up a fifth: C G D A E. Neighboring keys share most notes, so modulating to a neighbor sounds smooth. Relative minor is three semitones down from major — C major and A minor share every note."],
["Theory","Time signatures","4/4 is four quarter-note beats per bar — most music you love. 3/4 waltzes. 6/8 sways in two groups of three. Odd meters like 7/8 in math rock feel like the floor moves; count them as groups, like 4+3."],
["Mixing","Gain staging first","Set levels so nothing clips anywhere in the chain, peaks around -12 to -6 dB on tracks. Every plugin behaves better with sane input level, and your mix decisions get honest when loudness is not fooling you."],
["Mixing","EQ: cut before you boost","Most mud lives at 200-400 Hz, harshness at 2-5 kHz, air above 10 kHz. Cut the mud on guitars and keys so vocals and kick own the low-mids. Boosting everything just makes a louder mess; carving space makes clarity."],
["Mixing","Compression in plain words","A compressor turns down loud moments automatically. Threshold is where it starts, ratio is how hard, attack is how fast, release is how soon it lets go. Slow attack keeps punch, fast attack tames peaks. 3-4 dB of gain reduction is a sane start on vocals."],
["Mixing","Reverb that does not wash out","Use a send, not an insert, so you control the blend. Pre-delay (20-60 ms) keeps the dry vocal in front while the room blooms behind it. Short rooms glue drums, long halls suit ballads. If you can clearly hear the reverb, it is probably 2 dB too loud."],
["Mixing","Delay throws and echoes","Tempo-synced delay (dotted eighth is the pop/emo classic) fills gaps without clutter. Filter the repeats darker so they sit behind the source. Throw delay on just the last word of a phrase for a pro vocal moment."],
["Mixing","Saturation: glue and warmth","Saturation adds harmonics, making thin sounds feel full and loud without raising peaks. A little on the master bus glues a mix; more on bass helps it read on phone speakers. If it starts sounding like distortion, back off — warmth is subtle."],
["Mixing","Why your vocal sounds muddy","Usually too much 200-400 Hz, recording too close to the mic (proximity effect), or reverb with no pre-delay. High-pass the vocal around 80-100 Hz, cut a little low-mid, add gentle presence near 4-6 kHz, and keep the room behind the voice."],
["Mixing","Making drums knock","Kick and bass must not fight: decide which owns the sub (below 60 Hz) and which owns the punch (80-120 Hz). Parallel compression — a crushed copy blended under the dry drums — adds weight without killing transients. Transient shaping beats turning everything up."],
["Mixing","Stereo width without phase problems","Width comes from differences between left and right: double-tracked guitars panned apart, stereo keys, short stereo delays. Check in mono — if the vocal or kick disappears, something is out of phase. Keep kick, bass and lead vocal centered."],
["Mixing","Sidechain compression","A compressor on the bass listening to the kick ducks the bass for a split second on every kick hit. That pumping space is the heartbeat of EDM and modern R&B. Fast release keeps it invisible; slow release makes it bounce on purpose."],
["Mixing","Automation is the secret mix move","Riding vocal volume phrase by phrase beats any plugin for intelligibility. Automate reverb up in choruses, delay throws on line endings, and filter sweeps into drops. Pros automate constantly; static mixes sound amateur."],
["Mastering","How loud should a master be","Streaming services normalize loudness, so chasing maximum volume mostly adds distortion. Around -14 to -9 LUFS integrated with true peaks under -1 dB is a healthy modern range. Louder than that is a genre choice, not a quality upgrade."],
["Mastering","Limiting without squashing","A limiter is a brick-wall compressor for final peaks. Push until you hear pumping or distortion, then back off 1 dB. If the mix needs more than 3-4 dB of limiting to feel loud, the mix itself needs work first."],
["Mastering","Mastering chain order","Corrective EQ, gentle compression, saturation, stereo check, limiting last. Small moves: mastering is polishing, not fixing. Always compare level-matched against a reference track you admire in the same genre."],
["Recording","Home studio chain","Mic into an audio interface, interface into your computer or phone, headphones for monitoring. A condenser mic needs phantom power (48V) from the interface. Record at 24-bit, peaks near -12 dB, and treat the room with blankets or a closet of clothes before buying anything fancy."],
["Recording","Mic technique for vocals","Six to eight inches away, slightly off-axis to reduce harsh sibilance, pop filter between you and the mic. Consistent distance matters more than expensive gear — swaying in and out makes volume jump that no compressor fully fixes."],
["Recording","Recording guitar direct vs amp","Direct (DI) is clean and lets you re-amp or use amp sims later — always record a DI safety track. A mic on a real amp captures speaker character but also your room. In this app, the amp sim plus cabinet model imitates that chain."],
["Recording","Latency and buffer size","Small buffer (64-128 samples) feels instant while recording but taxes the CPU; large buffer (512-1024) is for mixing with many plugins. If you hear echo while tracking, lower the buffer or use interface direct monitoring."],
["DAW","Pro Tools workflow ideas","Industry standard for recording and editing audio: playlists for takes, elastic audio for timing, clip gain before plugins. Steal the habits anywhere: name tracks, color code, comp the best phrases from multiple takes."],
["DAW","Ableton Live workflow ideas","Session view for looping ideas like an instrument, arrangement view for finishing songs. Warping stretches audio to tempo. Steal the habit: build loops first, perform the arrangement by launching scenes, then edit."],
["DAW","FL Studio workflow ideas","Step sequencer and piano roll are its superpowers — pattern-based drums, fast melodic editing, slide notes. Steal the habit: program drums in patterns, humanize velocity, and use the piano roll ghost notes to stay in key. The Studio tab here borrows this."],
["DAW","BandLab workflow ideas","Free, browser and phone based, built for collaboration and quick demos with loops and presets. Steal the habit: capture ideas fast with loops, then replace parts with your own playing as the song grows up."],
["DAW","Cakewalk workflow ideas","Free full DAW on Windows with pro mixing, comping and plugin support. Steal the habit: a real mixer view with sends and buses teaches signal flow that transfers to every other DAW."],
["DAW","Buses, sends and inserts","Insert effects sit in series on one track (EQ, compression). Sends copy signal to a shared effect (one reverb for the whole mix). Buses group tracks (all drums) for one fader and shared processing. That routing is the same in every DAW."],
["DAW","Comping and editing takes","Record several takes, then assemble the best phrases into one comp. Crossfade every edit by a few milliseconds to avoid clicks. Tuning and timing fixes come after the comp, never before."],
["Genres","Neo-soul / Steve Lacy feel","Warm Rhodes or guitar chords with 9ths, swung drums slightly behind the beat, round bass playing melodic lines, vocals close and dry-ish. Space is an instrument — leave holes. Slight detune and tape warmth sell the era."],
["Genres","Trap production basics","808 as both kick and bassline, tuned to the key. Hats with rolls and velocity variation, snare on 3, dark minor melodies with lots of empty space. Sidechain or arrange so the 808 and kick never blur together."],
["Genres","Emo and pop-punk production","Bright guitars double-tracked hard left and right, snappy snare, bass following root notes with pick attack, vocals upfront and emotional. Midwest emo swaps distortion for clean twinkle and odd time signatures."],
["Genres","Lo-fi texture","Dusty samples, vinyl crackle, rolled-off highs, wobbly pitch from tape or chorus, swung dusty drums. Imperfection is the aesthetic — but the groove and chord choices still have to be musical."],
["Songwriting","Writing a hook","A hook repeats a simple melodic shape with one surprising turn. Keep the range narrow, land on chord tones, and make the rhythm as memorable as the notes. If you cannot hum it after one listen, simplify."],
["Songwriting","Chord progressions that feel like songs","I-V-vi-IV (pop), vi-IV-I-V (emotional), ii-V-I (soul/jazz), i-VI-III-VII (Andalusian, dramatic). Borrow one chord from the parallel minor for instant melancholy. The progression is a loop; melody and rhythm make it a song."],
["Songwriting","Arrangement energy","Energy comes from contrast: strip the verse to two elements so the chorus can add drums, bass and harmonies. Every 4-8 bars, something should enter, exit, or change — ears notice change, not constant loudness."],
["Songwriting","Lyrics that sound like you","Write how you actually talk, then edit for rhythm. Specific details (a street, a color, a name) beat generic feelings. Read lines out loud over the beat; if you trip saying it, you will trip singing it."],
["App", "What FMV — Future Music Vision is", "A guitar-first studio and learning instrument that shows and plays where your song could go next: ghost notes predict likely next chords and notes, every instrument is playable on the phone, and a real instrument can be heard through the mic. Simple to start, hard to master, built like a pro studio not a toy.", "overview what is app fmv future music vision ghost notes purpose"],
["App", "Sound ON and first test", "Tap Sound ON first — phone browsers block audio until you touch. Then use the test sound, check your phone is not on silent, and raise media volume. Headphones reveal reverb, bass and stereo width that phone speakers hide.", "no sound silent audio unlock test speaker headphones"],
["App", "Play tab layout", "One main instrument fills the screen. Instrument, keys sound and genre are dropdowns so the surface stays calm. Secondary controls live behind More controls, hints behind How it works, and the mixer behind its toggle. If it feels crowded, collapse menus — playing space comes first.", "layout crowded dropdown menu screen tabs navigate"],
["App", "Guitar: fingers plus strum", "Place two or three fingers on frets to form a chord — two fingers can make Em, three can make G — then swipe across strings with the other hand to strum. Swipe speed controls loudness and brightness. Chord locks hold a shape while you focus on rhythm.", "guitar chord fingers strum swipe Em G play"],
["App", "Guitar lead techniques", "In lead mode drag up to bend, shake for vibrato, slide between frets for glide, tap a higher fret while holding for hammer-on, lift to a lower held note for pull-off, and touch the top edge lightly for harmonics. Palm pressure shortens notes for chunky muting.", "bend vibrato slide hammer pull harmonic lead technique"],
["App", "Piano and keys sounds", "Keys dropdown switches Grand, Rhodes and Wurlitzer. Rhodes is the warm soul default with tremolo. Tap position shapes velocity, dragging glides between notes, and holding sustain lets chords bloom. Two octaves keep it playable with one full hand on a phone.", "piano rhodes wurli keys velocity sustain glide"],
["App", "Bass playing", "Four strings, frets for real basslines, slide bend and vibrato like guitar. Slap adds a bright transient for funk. Bass should lock with kick drum rhythm and leave space — root notes on strong beats, passing notes to walk into the next chord.", "bass slap funk bassline root groove"],
["App", "Drums: pads and velocity", "Kick, snare, rim, toms, hats, crash and ride. Tap center for full hit, edge for soft ghost notes. Genre kits change tuning, decay and brightness — soul is round, trap is deep 808, emo is snappy. Humanized timing keeps it from feeling robotic.", "drums pads kick snare hat velocity kit ghost"],
["App", "Drum techniques", "Ghost notes are quiet taps between main hits. Flam is a grace note just before a main hit, drag is two quick grace notes, hold for a roll, and grab a cymbal on release to choke it. These small moves are the difference between a loop and a drummer.", "flam drag roll choke ghost note drum technique"],
["App", "Voices and see-the-sound", "Voice styles cover pop, rock, scream, rap, choir and soul with pitch, octave and reverb control. See-the-sound animates mouth, jaw, tongue, throat and vocal cords so you can watch how a note is made — higher pitch opens more, vowels change mouth shape. It is a stylized learning diagram, not medical.", "voice sing mouth throat vocal cords anatomy scream rap choir"],
["App", "Genre worlds", "Switching genre changes progression, tempo, tone, drum kit, colors and ghost suggestions together — Midwest emo, soul and R&B, rap trap, pop, shoegaze, skater pop-punk and more. A genre is a whole world, not just a label: listen to what changed in drums and chords.", "genre soul emo trap pop shoegaze punk switch world"],
["App", "Jam mode and ghost notes", "Jam gives you a backing groove and shows the likely next chord before it arrives. Ghost notes are a prediction, not a command — follow them to learn, or deliberately play against them to find your own move. The bar indicator keeps you oriented in the loop.", "jam backing groove ghost next chord prediction loop"],
["App", "Ghost companion", "Ghost floats in the corner, plays along on your instrument, and harmonizes with thirds, sixths, ninths and octaves in key instead of copying you. She coaches with humor, can be muted or hidden, and never blocks playing. Future fits unlock as you progress.", "ghost companion harmonize mute hide coach anime"],
["App", "Universal tuner", "Presets cover guitar standard, Drop D, DADGAD, FACGCE, half-step down, bass, ukulele, violin and chromatic for any instrument. Play one string at a time; the needle and string guide show flat or sharp, reference tones let you tune by ear, and Ghost celebrates a locked string.", "tuner tune string needle flat sharp reference chromatic"],
["App", "Custom and song tunings", "Custom builder sets any string to any exact target note and octave — for songs that move one string, like Coldplay Yellow at E A B G B Eb. Save tunings by song name, add or remove strings, and load them from the preset dropdown under My tunings.", "custom tuning song yellow coldplay save string target"],
["App", "Tuner words vs numbers", "Words mode says it plainly: a little flat, turn up slowly, perfect. Numbers mode shows exact cents and hertz. Words is the beginner default; numbers is for precision. Your choice is remembered on the phone.", "words numbers cents hertz tuner display beginner"],
["App", "Live instrument mic mode", "Allow microphone access, play your real guitar or sing, and pitch detection shows note, cents and a ghost-future line. Detected notes feed the demo recorder and Ghost harmony. It hears one note at a time, so play single strings cleanly, close to the phone, in a quiet room.", "live mic microphone real guitar pitch detection sing"],
["App", "Studio piano roll", "Sixteen steps, instrument and octave dropdowns, per-note velocity. Tap steps to place notes, vary velocity so some notes whisper and others speak, add swing and humanize so the loop breathes. Ghost notes in key help you stay musical while experimenting.", "piano roll editor steps velocity midi compose"],
["App", "Studio drum roll", "Eight lanes for kick, snare, hats and percussion with per-hit velocity. Main hits loud, ghost hits quiet, hats with accents and swing. A soul preset is loaded as a starting point — mute lanes one at a time to learn what each drum does.", "drum roll sequencer lanes velocity swing beat"],
["App", "Demo recorder", "Record what you play on any instrument, play it back, and save demos on the phone. Capture ideas fast and imperfect; a saved rough idea beats a perfect idea you forgot. Name demos by feeling or date so future you can find them.", "demo record save playback idea recorder"],
["App", "Mixer channels", "Guitar, Keys, Bass, Drums and Voice each have EQ, compression, saturation, reverb and delay sends, gain and mute. Instruments route through their channel, so a vocal mud fix or drum punch fix happens where the sound lives. Reset a channel if you get lost.", "mixer channel eq compressor saturation send gain mute"],
["App", "Master effects rack", "Chorus widens, phaser sweeps, tape echo repeats darker each time, vinyl dust adds age. Engage one at a time and set amount low first. Master chain glues with saturation, stereo width, compression and limiting so the whole thing feels like one record.", "effects rack chorus phaser echo vinyl master vst plugin"],
["App", "Knowledge base and Ask", "Search or pick a category dropdown. Ask answers from built-in original knowledge on this phone — app features first, music deep, general subjects too. No internet, so no live prices, news or weather, and health or money answers are basics, not personal advice. For deeper or live answers, ask in chat.", "ask knowledge search question help assistant limits"],
["App", "Learning path: beginner", "Start with Sound ON, Em and G chord switches, strumming on beat, and the tuner in words mode. Jam in one genre, follow ghost chords, record a 30-second demo. Ten focused minutes daily beats one long overwhelmed session.", "beginner learn start practice path easy first"],
["App", "Learning path: intermediate", "Add barre chords, fingerpicking, basslines that walk, drum ghost notes, piano-roll composing with velocity, and mixer basics: gain, EQ cuts, one reverb send. Learn one genre deeply before hopping worlds.", "intermediate practice barre fingerpicking mixer compose"],
["App", "Learning path: advanced", "Odd time signatures, modal soloing, custom tunings, live mic performance, automation-style dynamics, mastering loudness, and arranging with contrast. Hard should still feel pretty — if practice stops sounding musical, slow down and make it beautiful first.", "advanced hard master modes odd time arrangement"],
["App", "Practice that sticks", "Short loops, slow tempo, one target per session, record and listen back. Spaced repetition: revisit yesterday riff for two minutes before learning new. Sleep consolidates motor learning, so ending on a clean slow rep helps tomorrow hands.", "practice routine memory learn faster habit"],
["App", "Troubleshooting mic and sound", "No sound: tap Sound ON, silent switch off, volume up. Mic not hearing: allow permission, quiet room, single notes, phone close to instrument, tuner and live share the mic so starting one stops the other. Samples need internet on first load, synth fallback covers offline.", "troubleshoot fix mic permission no sound offline samples"],
["App", "Ac sound: influences", "The app is tuned toward warm soul and R&B in the Steve Lacy direction, pretty Midwest emo and math-rock riffs in the Mom Jeans direction, skater energy, and real rap and pop. If a sound feels plastic, that is a bug against the vision — soul and realism win.", "ac influences steve lacy mom jeans soul emo vision"],
["App", "Ac projects in this app", "FMV — Future Music Vision is the instrument, studio and teacher in one: play without an instrument, play with a real one, make demos, learn how you learn. Companion projects live outside the app — trading research, job applications, videos and birthday planning — Ask only carries their basics, chat carries the live work.", "projects vision goals studio teacher learn how i learn"],
["Science", "Why the sky is blue", "Sunlight contains all colors; air molecules scatter short blue wavelengths much more than red, so blue reaches your eyes from every direction. At sunset light travels through more air, blue is scattered away, and reds and oranges remain.", "sky blue sunset scattering light physics"],
["Science", "Gravity and orbits", "Gravity pulls masses together. An orbit is falling toward a planet while moving sideways fast enough to keep missing it. The Moon falls around Earth, Earth falls around the Sun — same rule, different speeds and distances.", "gravity orbit moon planet physics space"],
["Science", "How vaccines train immunity", "A vaccine shows the immune system a harmless piece or weakened form of a germ so it builds memory cells. If the real germ arrives later, the response is faster and stronger. This is general information, not medical advice for a specific person.", "vaccine immune system health biology"],
["Science", "Photosynthesis in one line", "Plants use sunlight, water and carbon dioxide to make sugar for energy and release oxygen. Nearly all life runs on that stored sunlight, directly or by eating something that did.", "photosynthesis plants oxygen sunlight biology"],
["Math", "Percentages without fear", "Percent means per hundred. Ten percent of 50 is 5, so 20 percent is 10. To find a discount, multiply price by the percent you still pay: 30 percent off means pay 70 percent, price times 0.7.", "percent percentage discount math money"],
["Math", "Fractions, decimals and ratios", "A fraction is division in disguise: 3/4 equals 0.75. A ratio compares amounts, like 2 cups rice to 3 cups water. Scaling a recipe or a mix keeps the ratio the same while amounts change.", "fraction decimal ratio math recipe"],
["Math", "Compound growth", "Growth on top of growth: 10 percent yearly on 100 becomes 110, then 121, not 120. The same math works against debt, which is why interest rates matter. Small consistent gains compound; so do losses.", "compound interest growth exponential math investing"],
["History", "How to read a historical claim", "Ask who wrote it, when, for whom, and what evidence survives. Primary sources are from the time; secondary sources interpret later. Agreement between independent sources raises confidence; one dramatic story alone is a lead, not proof.", "history source evidence primary claim"],
["History", "Printing press changed everything", "Movable type printing in the 1400s made books cheap enough to spread ideas faster than authorities could control them. Literacy, science, religion and politics all reshaped because copying knowledge stopped being rare and expensive.", "printing press gutenberg books history"],
["Geography", "Reading a map", "North is usually up, scale tells distance, contour lines show elevation — close lines mean steep. Rivers flow downhill to larger water. Coordinates: latitude is north-south position, longitude east-west.", "map geography latitude longitude scale"],
["Geography", "Why California has earthquakes", "California sits on the boundary of the Pacific and North American tectonic plates. Stress builds as plates grind past each other, then releases suddenly as an earthquake. The San Andreas Fault is the famous seam.", "california earthquake fault plates geology"],
["Money", "Budget basics", "List money in, then fixed bills, then flexible spending. A simple split many use is needs, wants, savings — but the real rule is giving every dollar a job before the month starts and tracking for two weeks to see truth.", "budget money save bills spending"],
["Money", "Trading basics and risk", "A trade needs a reason, entry, target, stop and max loss decided before entering. Position size controls risk more than prediction does. Never trade money you cannot lose, never chase losses, and no strategy guarantees profit. This is education, not financial advice.", "trading stocks risk stop loss position size invest"],
["Money", "Credit score basics", "Lenders score how reliably you repay. Paying on time, keeping card balances low versus limits, and avoiding many new accounts at once help. A score is a reputation number, not a measure of worth.", "credit score card debt loan money"],
["Jobs", "Resume that gets read", "One page, clear job titles and dates, bullet points with results and numbers where honest. Match words from the posting without lying. Contact info correct, no typos in email or phone — small errors cost interviews.", "resume job application interview work"],
["Jobs", "Interview basics", "Research the place, arrive early, answer with short real examples: situation, what you did, result. Ask one good question about the team or schedule. Thank them after. Confidence is calm preparation, not pretending.", "interview job hire questions work"],
["Health", "Sleep basics", "Adults generally need 7 to 9 hours. Consistent wake time, morning light, cool dark room, and screens dimmed before bed help. Sleep repairs memory, mood and reaction time — it is training, not laziness. General info only, not medical advice.", "sleep health tired rest brain"],
["Health", "Exercise basics", "Movement you repeat beats perfect plans you quit. Walking daily, strength work twice a week, and mobility cover most bases. Start easier than you think and add a little each week. General info only, not medical advice.", "exercise workout fitness health strength"],
["Health", "When to get medical help", "Chest pain, trouble breathing, signs of stroke, severe bleeding or thoughts of harming yourself need urgent help — call emergency services. This app gives general basics only and cannot diagnose anyone.", "medical emergency doctor health help urgent"],
["Tech", "How the internet moves data", "Your device breaks messages into packets, routers pass them across networks using IP addresses, and the receiving device reassembles them. DNS translates names like example.com into those addresses, like a phone book.", "internet wifi dns ip packets tech"],
["Tech", "Passwords and account safety", "Use a unique long password per account, turn on two-factor authentication, and never share codes or passwords in chat. A password manager remembers so you do not reuse. Official sites only for ID and banking steps.", "password security two factor scam account safety"],
["Tech", "AI in plain words", "AI models learn patterns from huge amounts of examples and predict likely next words, notes or pixels. They can be fluent and still wrong, so verify important facts. In this app, Ask is local knowledge, not a live AI.", "ai artificial intelligence model chatgpt tech"],
["Cars", "Buying a first car checklist", "Budget total cost: price, insurance, registration, gas, repairs. Get a mechanic inspection before buying, check title is clean, test brakes, steering, AC and transmission on a real drive. A cheap car with expensive repairs is not cheap.", "car buy first vehicle insurance mechanic"],
["Cars", "Basic car maintenance", "Oil, tires, brakes and fluids decide safety and lifespan. Check tire pressure monthly, oil on schedule, and never ignore brake grinding or overheating. Keep registration and insurance current and in the car.", "car maintenance oil tires brakes"],
["Cooking", "Knife and heat basics", "A sharp knife is safer than a dull one because it goes where you aim. Dry food browns, wet food steams — pat meat dry, do not crowd the pan, and let pans heat before food goes in.", "cooking knife pan heat food chef"],
["Cooking", "Seasoning in layers", "Salt early to season inside, acid like lemon or vinegar at the end to brighten, fat carries flavor, heat adds excitement. Taste as you go; you can add, you cannot subtract.", "cooking salt seasoning flavor recipe"],
["Relationships", "Communication that works", "Say the feeling and the need, not just the complaint: I feel, I need, can we. Listen to understand before defending. Small consistent kindness — remembering details, showing up — builds more trust than grand gestures.", "relationship communication girlfriend boyfriend love talk"],
["Relationships", "Apologizing well", "Name what you did, own it without excuses, say how you will change, then actually change. A real apology is behavior over time, not just words in the moment.", "apology sorry relationship trust"],
["Skate", "Skateboarding basics", "Start with pushing, stopping, and riding comfortably before tricks. Bend knees, keep weight centered, look where you want to go. Ollie comes from pop, slide and jump timing together — practice on flat ground, wear protection while learning.", "skate skateboard ollie trick park"],
["Skate", "Skatepark etiquette", "Watch the flow before dropping in, take turns, call your line, and do not sit on obstacles. If you fall, get up and clear the landing. Respect earns respect in every park.", "skatepark etiquette skate rules"],
["Art", "Color theory basics", "Complementary colors opposite on the wheel vibrate together, like blue and orange. Analogous neighbors feel calm. Warm colors advance, cool colors recede. Limit a palette and repeat colors to make work feel intentional.", "art color palette painting design"],
["Art", "Drawing what you see", "Draw shapes and angles, not symbols: a head is planes and shadows before it is eyes and nose. Squint to see big light and dark masses, measure proportions with your pencil, and draw daily badly rather than rarely perfectly.", "drawing art sketch portrait"],
["Language", "Learning a language faster", "Short daily speaking beats rare long study. Learn the most common thousand words first, make sentences about your real life, and accept sounding like a kid for a while. Input you enjoy — songs, shows — keeps you coming back.", "language spanish learn words speak"],
["Language", "Why words change meaning", "Slang spreads through music and social media, gets adopted, then fades or becomes standard. Language is alive; dictionaries record usage, they do not command it. Context decides whether a word lands as joke or insult.", "slang language words meaning"],
["Life", "Making a decision under pressure", "Name the real deadline, list options, worst case for each, and what you would advise a friend. If it is reversible, decide fast and learn. If it is permanent, slow down and get information.", "decision choice pressure advice life"],
["Life", "Focus and phone habits", "Put the phone in another room for deep work, single-task in 25 minute sprints, and make the good action easy: guitar out, book open, shoes by door. Environment beats willpower most days.", "focus phone distraction habits productivity"],
["App", "Calm layout: one thing at a time", "The redesign puts one main instrument on screen and hides secondary controls behind dropdowns and More controls menus. If a screen ever feels crowded, collapse panels and use the instrument dropdown instead of scrolling everything at once. Calm layout is a feature: it protects your focus while you play.", "layout calm crowded dropdown spacious focus overstimulated"],
["App", "Autotune: live pitch correction", "In the Live tab, tap Autotune with headphones on. It hears one voice, snaps it to your genre key (or a key and scale you pick), and shows sung note to corrected note with the correction in cents. Retune speed runs natural to hard T-Pain snap, Amount is pull strength, Wet is blend, Humanize keeps your vibrato alive, and Formant preserve keeps vowels sounding like you instead of a chipmunk. Presets: Natural, Soul, Pop, Hard, Robot. Voice style colors the corrected voice and the Demo Recorder saves corrected notes. Expect a little monitor delay on a phone; sing one note at a time, close to the mic.", "autotune auto tune pitch correction retune t-pain vocal key scale formant humanize"],
["App", "Waveform and peak meter reading", "The waveform shows the shape of sound leaving the master chain, and the peak meter shows its loudest moment. Peaks that constantly pin at the top mean the mix is clipping or the limiter is working too hard. Leave a little headroom and let loud moments stand out.", "waveform meter peak clipping headroom analyser"],
["App", "Velocity: how hard you tap matters", "Tap position and speed shape loudness and brightness on guitar, keys, bass and drums, like hitting a real instrument harder. Soft taps should sound darker, not just quieter. Practice playing the same riff at three strengths to build real dynamics.", "velocity dynamics tap soft loud brightness"],
["App", "Humanize and swing toggles", "Humanize adds tiny timing and velocity variations so sequenced parts stop sounding like a grid robot. Swing delays off-beats for a laid-back pocket. Small amounts feel alive; huge amounts feel drunk, so start subtle.", "humanize swing timing groove sequencer pocket"],
["App", "Genre switching changes more than color", "Switching genre changes tempo, key, chord progression, drum kit, tone and ghost suggestions together. That is why a riff can feel emo in one world and soul in another. When stuck writing, keep your melody and switch the world under it.", "genre switch world tempo key progression kit"],
["App", "Chord locks for beginners", "Chord locks hold a clean chord shape so your strumming hand can learn rhythm without your fretting hand panicking. Use them to practice groove first, then unlock and place fingers yourself. Rhythm learned early transfers to every song.", "chord lock beginner strum rhythm fingers"],
["App", "Strum direction and pattern", "Down-strums land heavier, up-strums feel lighter and funkier. Most grooves mix both with muted ghost strums in between. Keep your wrist moving like a pendulum even on rests so timing never collapses.", "strum pattern down up wrist groove muted"],
["App", "Lead mode vs chord mode", "Chord mode is for harmony and rhythm; lead mode frees one string for bends, slides and vibrato. Think singer versus backing band. Switch modes inside one jam to practice call and response with yourself.", "lead mode chord mode solo melody"],
["App", "Harmonics on the fretboard edge", "A light touch at the top edge of a fret can ring a bell-like harmonic instead of the normal note. Real harmonics live at exact string fractions like the 12th and 7th frets. Use them as sparkle at phrase endings, not everywhere.", "harmonic bell fret light touch sparkle"],
["App", "Piano glide and sustain pedal", "Dragging across keys glides between notes, and holding sustain lets notes ring into each other like a real pedal. Too much sustain turns harmony into soup. Lift the pedal when the chord changes, exactly like a pianist does.", "piano glide sustain pedal ring chord change"],
["App", "Bass slap, slide and vibrato", "Slap adds a percussive thumb attack, slides connect notes with grease, and shake vibrato makes long notes sing. Bass is rhythm and harmony at once, so leave space for the kick drum. One great note in the pocket beats ten busy ones.", "bass slap slide vibrato pocket kick"],
["App", "Drum kits: emo, rock, soul, trap", "Each kit retunes and reshapes the same pads: soul is warm and round, trap leans on deep 808 weight, rock cracks harder, emo stays tight and dry. Pick the kit before writing the pattern because sound changes what rhythm you invent.", "drum kit emo rock soul trap 808"],
["App", "Ghost notes in drumming", "Ghost notes are very quiet snare taps between the main hits. They add funk and forward motion without getting louder. In the drum roll, set their velocity low and feel the groove thicken.", "ghost note snare quiet velocity funk drum"],
["App", "Flam, drag, roll and choke", "A flam is two near-simultaneous hits for thickness, a drag adds small strokes before an accent, a roll sustains by repetition, and choking grabs a cymbal to stop it dead. These are drummer vocabulary, not effects. Use one per fill so it reads clearly.", "flam drag roll choke cymbal drummer"],
["App", "Voice styles: pop, soul, rap, scream", "Each voice style changes formant color, attack and phrasing, not just pitch. Soul rounds vowels, rap tightens rhythm, scream widens and roughens. Match style to genre, then use pitch and octave sliders for character.", "voice style pop soul rap scream formant"],
["App", "See-the-sound anatomy limits", "The mouth, throat and breath animation is a stylized teaching diagram driven by pitch and volume. It shows effort and shape ideas, not a medical view of your body. If singing hurts, stop; pain is information, not a badge.", "anatomy mouth throat breath singing diagram"],
["App", "Ghost harmony: thirds, sixths and ninths", "Ghost harmonizes instead of copying you, choosing notes a third, sixth, ninth or octave away that fit the key. That is why she can surprise you and still sound right. Mute her when you want to test your own ear alone.", "ghost harmony third sixth ninth mute companion"],
["App", "Tuner needle: flat, sharp, locked", "Left of center means flat, so tune up slowly; right means sharp, so tune down past the note then come back up. Locking in means holding within a few cents steady. Always approach the final pitch from below for stability.", "tuner needle flat sharp cents locked"],
["App", "A4 calibration 432, 440, 442", "A4 is the reference pitch the whole tuning hangs from; 440 Hz is the modern standard most records use. 432 and 442 shift everything slightly for feel or matching other instruments. When playing with a track, match the track, not a theory.", "a4 calibration 432 440 442 reference pitch"],
["App", "Chromatic tuner for any instrument", "Chromatic mode names whatever pitch it hears without assuming a string, so it works for voice, violin, ukulele or a random found sound. It is also the fastest way to identify a mystery note in a song you love.", "chromatic tuner any instrument note identify"],
["App", "Live mic: one note at a time", "Mic detection is monophonic, meaning it tracks one clear pitch at a time. Chords confuse it the way one ear cannot separate every voice in a choir. Play single notes near the phone in a quiet room for the cleanest read.", "live mic monophonic pitch detection quiet"],
["App", "Piano roll velocity painting", "In the piano roll, velocity per note is expression: accents on downbeats, softer passing notes, swells into a chorus. A flat-velocity melody sounds typed; a shaped one sounds played. Edit velocity before adding more notes.", "piano roll velocity expression accent melody"],
["App", "Drum roll lanes and fills", "Each lane is one drum sound across 16 steps. Build the main groove first, then add a fill in the last bar only. Fills that happen every bar stop being fills and become noise.", "drum roll lanes fill steps groove"],
["App", "Demo recorder: capture before you judge", "Record ideas the moment they appear, even rough. The recorder saves notes on this phone so a 2am melody survives sleep. Judge and polish later; capture and judgment are different jobs.", "demo recorder capture idea save rough"],
["App", "Mixer channel order of operations", "Each channel runs EQ, compression, saturation, then reverb and delay sends. Fix tone first, control dynamics second, add character third, add space last. Changing that order changes the result, so learn one order deeply.", "mixer channel eq compression saturation sends order"],
["App", "Master rack: chorus, phaser, echo, dust", "Chorus widens by detuned copies, phaser sweeps notches for movement, tape echo repeats with darkening tails, vinyl dust adds age. These are seasoning on the master, so small amounts. If you notice the effect before the song, back it off.", "master rack chorus phaser tape echo vinyl"],
["App", "Ask better questions", "Ask works best with concrete words: name the feature, sound or problem, like tuner flat string or muddy vocal. Vague questions match vague entries. If an answer misses, rephrase with the exact knob or instrument name.", "ask question concrete keywords help"],
["App", "Saving your work on this phone", "Demos and custom tunings save in browser storage on this device. Clearing browser data can erase them, so export or screenshot anything precious. Local saving means private and fast, but backup is still your job.", "save storage local backup export demos tunings"],
["Guitar", "String names and tuning memory", "From thick to thin: E A D G B e. Many players remember a sentence for the order; the real skill is hearing when one string drifts against its neighbors. Tune every time you pick the guitar up and your ear trains for free.", "string names eadgbe tuning memory"],
["Guitar", "Reading a chord diagram", "Vertical lines are strings, horizontal lines are frets, dots are fingers, X means do not play and O means open. Diagrams are drawn as if the guitar neck faces you. Check the X and O first; they change the whole sound.", "chord diagram read x o fingers frets"],
["Guitar", "Power chords and root movement", "A power chord is root plus fifth, no third, so it is neither major nor minor and survives heavy distortion. Moving one shape by root note gives punk, rock and emo drive. Mute unused strings or the shape turns to mud.", "power chord root fifth distortion punk"],
["Guitar", "Sus and add9 sparkle chords", "Sus chords replace the third with a 2nd or 4th, creating open tension that wants to resolve. Add9 keeps the triad and adds shimmer on top. Emo and pop live on these because they sound hopeful and unfinished at once.", "sus add9 sparkle chord tension emo"],
["Guitar", "Travis picking pattern", "The thumb alternates bass strings on every beat while fingers pluck a repeating pattern above. It sounds like two guitarists and powers folk, country and fingerstyle soul. Learn the thumb alone first until it is automatic.", "travis picking thumb fingerstyle pattern"],
["Guitar", "Muted strums as percussion", "Loosening your fretting hand turns chords into a chicka-chicka percussion sound. Funk guitar is mostly muted rhythm with tiny chord stabs. Your strumming hand is a drummer; treat it that way.", "muted strum percussion funk chicka rhythm"],
["Guitar", "Neck positions and CAGED idea", "The same chord can be played in several neck positions, each with a different brightness and fingering. CAGED maps five familiar open shapes up the neck. Position choice is tone choice, not just convenience.", "caged neck position chord shapes tone"],
["Guitar", "Slide guitar basics", "A slide glides pitch continuously, so intonation is your ear, not the frets. Keep the slide directly over the fret wire and mute behind it to kill extra ringing. Open tunings make whole chords available with one straight slide.", "slide guitar intonation open tuning glide"],
["Guitar", "Guitar maintenance that matters", "Fresh strings, clean frets and correct string height change playability more than most upgrades. Old strings sound dull and tune poorly. Wipe strings after playing and your tone lasts weeks longer.", "guitar maintenance strings setup action clean"],
["Guitar", "Playing with a metronome without hating it", "Start slower than feels necessary and subdivide: count eighths or sixteenths inside each click. Speed comes from accuracy at slow tempo, not forcing fast tempo. Five honest minutes daily beats one frustrated hour weekly.", "metronome tempo practice slow accuracy"],
["Theory", "Intervals: distance between notes", "An interval names how far apart two notes are: a third feels warm, a fifth feels open, an octave feels like home doubled. Melodies are interval stories. Sing intervals before playing them and your ear leads your fingers.", "interval distance third fifth octave ear"],
["Theory", "Triads and inversions", "A triad stacks root, third and fifth. Inversions put a different note on the bottom, smoothing bass movement between chords. Same harmony, different gravity. Soul piano and guitar voicings rely on inversions constantly.", "triad inversion voicing bass harmony"],
["Theory", "Relative major and minor", "Every major key shares its notes with a minor key starting on the sixth degree: C major and A minor are relatives. Same notes, different emotional center. That is why one progression can feel sunny or sad depending where it lands.", "relative major minor key center emotion"],
["Theory", "Borrowed chords and modal mixture", "Borrowing a chord from the parallel minor, like a minor iv in a major song, adds instant ache. Film scores and sad pop use it constantly. One borrowed chord per section is usually enough drama.", "borrowed chord modal mixture minor iv sad"],
["Theory", "Rhythm: subdivisions and syncopation", "Subdividing splits each beat into equal parts; syncopation accents the spaces between beats. Funk, trap hats and soul guitar all play with expectation this way. If a groove feels stiff, move one accent off the beat.", "rhythm subdivision syncopation accent groove"],
["Theory", "Melodic contour and repetition", "Memorable melodies repeat a shape with small changes: same rhythm, new ending. Pure repetition bores, pure novelty confuses. Aim for a pattern the ear learns, then one surprise it remembers.", "melody contour repetition motif hook"],
["Theory", "Call and response", "One phrase asks, another answers: voice and guitar, kick and snare, you and Ghost. Leaving a gap is what makes the answer land. Arrangement is conversation, not everyone talking at once.", "call response phrase gap arrangement"],
["Theory", "Transposing a song to your voice", "Move every chord by the same interval and the song keeps its shape in a new key. Capos and tuner presets do this physically; theory does it on paper. The right key is the one your voice can repeat nightly.", "transpose key voice capo shift"],
["Mixing", "Reference tracks: mix against a target", "Pick a finished song with the sound you want and A/B at matched volume. Your ears adapt to your mix within minutes; references reset them. Check low end, vocal level and brightness against the reference, not your mood.", "reference track ab compare target mix"],
["Mixing", "High-pass filters clean the basement", "Most instruments do not need deep bass; high-passing them leaves room for kick and bass guitar. Mud often is ten instruments all owning 100 Hz. Clear the basement and the whole house sounds bigger.", "high pass filter mud bass cleanup eq"],
["Mixing", "Compression attack and release", "Attack decides how much transient punch survives; release decides how fast the compressor lets go. Slow attack keeps drums snappy, fast attack tames peaks. Set release so gain reduction breathes with the groove, not against it.", "compression attack release transient punch"],
["Mixing", "De-essing harsh S sounds", "Sibilance is excess energy around 5 to 8 kHz on S and T sounds. A de-esser only turns down those moments instead of dulling the whole vocal. Fix it before brightening, or brightness makes it worse.", "de esser sibilance harsh vocal s sounds"],
["Mixing", "Parallel compression for drums", "Blend a heavily compressed copy under the dry drums: punch and room without losing transients. It is the classic New York drum trick. Raise the crushed copy until the kit feels dense, then back off a touch.", "parallel compression drums new york blend"],
["Mixing", "Reverb pre-delay keeps vocals clear", "Pre-delay gaps the dry vocal from its reverb tail, so words stay upfront while space blooms behind them. Short pre-delay feels glued; longer feels like a hall. Intelligibility first, atmosphere second.", "reverb pre delay vocal clarity space"],
["Mixing", "Mono check before you finish", "Summing to mono reveals phase cancellation and balance problems stereo hides. If the vocal or kick vanishes in mono, width tricks are stealing power. Phones and clubs often play near-mono, so pass this test.", "mono check phase balance phone club"],
["Mixing", "Mixing at low volume", "Quiet playback exposes balance: whatever still speaks at low volume is what listeners remember. Loud mixing flatters bass and hides harshness. Turn down to decide levels, turn up briefly to feel impact.", "low volume mixing balance quiet levels"],
["Mastering", "True peak and streaming headroom", "Streaming services convert audio and can create peaks above your ceiling, so leave roughly 1 dB of true-peak headroom. Loudness without headroom turns into distortion on phones. Clean and slightly quieter beats crushed and crunchy.", "true peak headroom streaming ceiling loudness"],
["Mastering", "Album consistency across songs", "Mastering also matches tone and loudness between tracks so an album feels like one world. Compare song transitions, not just single songs. A quiet interlude should be quiet on purpose, not by accident.", "album consistency mastering tracks transitions"],
["Mastering", "When a mix is not ready to master", "Mastering cannot fix buried vocals, muddy low end or harsh recording. If one element is wrong, fix the mix; mastering polishes balance, it does not rebuild it. Honest diagnosis saves money and frustration.", "mastering mix ready fix polish limits"],
["Recording", "Gain: record healthy, not hot", "Aim for peaks well below clipping, around minus 12 to minus 6 dB, with 24-bit recording. Digital clipping is permanent; quiet clean audio can always be raised. Headroom is free insurance.", "recording gain clipping headroom peaks level"],
["Recording", "Room treatment on a budget", "Soft materials absorb reflections: blankets, clothes, a closet full of fabric. Treat the wall behind the singer first and corners second. A dead-ish small space plus added reverb beats a bathroom echo every time.", "room treatment blankets closet reflections budget"],
["Recording", "Pop filter and plosives", "P and B sounds blast air that thumps a microphone. A pop filter, slight angle, or singing slightly across the mic tames it. Fix plosives at recording; editing them later is surgery.", "pop filter plosive mic p b air"],
["Recording", "Recording acoustic guitar in stereo", "Two mics, one near the neck joint and one over the shoulder or body, capture width and detail. Keep distances balanced to avoid phase thinning. Mono guitar can still be beautiful; stereo is a choice, not a rule.", "acoustic guitar stereo mic neck body phase"],
["Recording", "Headphone mix for better takes", "Singers perform to what they hear: a little reverb and the right beat level unlock confident takes. Too much of their own voice makes them hold back. Set the headphone mix like an instrument.", "headphone mix vocal take confidence reverb"],
["DAW", "MIDI vs audio, plainly", "MIDI is instructions, like sheet music for computers: editable notes with no sound of their own. Audio is the recorded sound itself. Record MIDI when you may change notes later; bounce to audio when you commit.", "midi audio difference editable notes bounce"],
["DAW", "Quantize without killing feel", "Quantize snaps notes to the grid; partial quantize moves them only partway. Drums often want tightness, soul keys want human lean. Strength around half keeps intention and groove together.", "quantize grid feel partial timing groove"],
["DAW", "Freeze and bounce to save CPU", "Freezing renders a heavy track to audio temporarily so your computer breathes. Bouncing commits it permanently. Either way, naming files clearly saves future you from archaeology.", "freeze bounce cpu render commit tracks"],
["DAW", "Templates speed up every session", "Save your usual tracks, routing and effects as a template so recording starts in seconds. Templates remove setup friction, which is where ideas die. Build one template per job: vocal, beat, guitar demo.", "template session setup workflow speed"],
["DAW", "Backup rule: three copies", "Keep your work in three places: the device, an external drive, and cloud storage. One copy is a rumor. Sessions, demos and masters are irreplaceable in a way gear never is.", "backup copies cloud drive sessions safety"],
["Genres", "Midwest emo production feel", "Twinkly open-tuned guitars, honest close vocals, drums that push and pull, and dynamics from whisper to shout. The emotion is in performance more than polish. Leave string noise and breath in; they are part of the genre.", "midwest emo production twinkle dynamics honest"],
["Genres", "Math rock rhythm tricks", "Odd time signatures, tapped arpeggios and sudden stops create the puzzle-box feel. Count in small groups, like 3 plus 2, instead of one long number. Complexity should still groove or it is just arithmetic.", "math rock odd time tapping rhythm count"],
["Genres", "Soul and R&B chord movement", "Seventh chords, gospel passing chords, Rhodes warmth and bass that sings counter-melodies. Space is an instrument: sparse drums let harmony glow. If everything plays all the time, nothing feels soulful.", "soul rnb chords rhodes gospel space"],
["Genres", "Skater pop-punk energy", "Fast palm-muted verses, open ringing choruses, octave lead lines and gang vocals. Tempos push forward and drums stay driving. The production is bright and compressed so it survives car speakers and skatepark noise.", "pop punk skater palm mute octave energy"],
["Genres", "Boom bap vs trap drums", "Boom bap swings chopped samples with dusty kick and snare; trap uses rolling hi-hats, deep 808s and sparse dark melodies. Same family, different pocket. Hat pattern and bass design tell you which world you are in.", "boom bap trap drums 808 hats sample"],
["Genres", "Shoegaze wall of sound", "Layers of detuned, reverbed guitars blur into one glowing mass with vocals buried like another instrument. The blur is intentional: melody emerges from texture. Record many simple parts instead of one complicated part.", "shoegaze layers reverb guitars texture wall"],
["Songwriting", "Verse, chorus, bridge jobs", "Verses tell the story, choruses deliver the feeling and title, bridges change perspective before the final lift. If a section has no job, it is probably decoration. Structure is hospitality for the listener.", "verse chorus bridge structure song sections"],
["Songwriting", "Topline writing over a loop", "Sing nonsense syllables over the chord loop until a melody shape sticks, then fit words to its rhythm. Melody first protects you from forcing lyrics into awkward notes. Record every pass; the keeper hides among throwaways.", "topline melody loop nonsense syllables writing"],
["Songwriting", "Titles that carry the song", "A strong title is a phrase people can repeat after one listen and search later. Put it at the start or end of the chorus where memory anchors. If the title needs explaining, it may not be the title yet.", "title hook chorus memorable song name"],
["Songwriting", "Writing from a real detail", "Specific details, a mascara color, a street, a phrase someone actually said, make songs feel lived instead of generic. One true image beats ten abstract claims about love. Collect details in notes before you need them.", "lyrics detail specific image real writing"],
["Songwriting", "Finishing songs: the 80 percent rule", "Most songs stall at polishing the first section. Sketch the whole structure roughly first, then refine. A finished rough song teaches more than a perfect eight bars, and you can always revisit with fresh ears.", "finishing songs structure rough complete"],
["Science", "Sound is moving air", "Sound is pressure waves traveling through air; pitch is how fast they vibrate and loudness is how hard. That is why a tuner measures frequency in hertz. No air, no sound: space explosions in movies are artistic lies.", "sound waves pitch frequency hertz air"],
["Science", "Electricity: voltage, current, resistance", "Voltage is pressure, current is flow, resistance is friction in the wire. Speakers turn electrical signals back into moving air. Understanding the water analogy makes cables, amps and batteries less mysterious.", "electricity voltage current resistance amp"],
["Math", "Averages can lie", "A mean can be dragged by one huge value; a median shows the middle. Income and house prices usually need medians. Always ask which average someone is quoting before believing the story.", "average mean median statistics lie"],
["History", "Music recording changed fame", "Before recording, music fame required being in the room; records let one performance reach millions and be replayed forever. Radio, then streaming, kept shrinking the distance between artist and listener. Each era rewarded different skills.", "recording history fame radio streaming music"],
["Geography", "Time zones and the date line", "Earth rotation makes local solar time differ by longitude, so we slice the planet into time zones. Crossing the international date line jumps a calendar day. Scheduling across zones means naming the zone, not just the hour.", "time zones date line longitude scheduling"],
["Money", "Emergency fund basics", "A small cash buffer turns surprises into inconveniences instead of debt. Start with a starter amount, then build toward months of essentials. Keep it boring and reachable, not invested in something volatile.", "emergency fund savings buffer cash basics"],
["Jobs", "Following up after applying", "A short polite follow-up after a week shows interest without pressure. Restate your name, role and availability, and thank them for their time. In-person follow-up suits local retail and food jobs especially well.", "follow up application job polite interest"],
["Health", "Hearing protection for musicians", "Loud rehearsals and concerts can permanently damage hearing, and damage is painless while it happens. Musician earplugs lower volume evenly so tone stays clear. Protect the ears your whole career depends on.", "hearing protection earplugs loud music ears"],
["Tech", "File formats: wav, mp3, midi", "WAV is uncompressed full quality, MP3 is smaller with some detail removed, MIDI is note instructions not sound. Send WAV for mixing and mastering, MP3 for quick sharing. Format choice is quality versus convenience.", "wav mp3 midi file format quality"],
["Cars", "Tires, brakes and fluids first", "On any car, tires, brakes and fluids are safety before style. Check pressure monthly, listen for brake squeal, and never ignore temperature warnings. Cheap maintenance prevents expensive failures.", "car tires brakes fluids maintenance safety"],
["Cooking", "Salt, acid, fat, heat balance", "Most flat dishes miss one of four: salt for flavor, acid for brightness, fat for richness, heat for transformation. Adjust one at a time and taste between. Cooking is mixing with your tongue as the meter.", "cooking salt acid fat heat balance taste"],
["Relationships", "Listening without fixing", "Sometimes a person wants to be heard, not solved. Ask whether they want comfort, advice or distraction, then honor the answer. Feeling understood lowers defenses faster than being corrected.", "listening relationships comfort advice heard"],
["Skate", "Falling safely", "Learn to roll out of falls and keep limbs loose instead of posting stiff arms. Pads and helmets buy you more attempts, and attempts are how tricks happen. Progression is mostly managed falling.", "skate falling safety pads helmet roll"],
["Art", "Composition: focal point and space", "Every strong image has a focal point and supporting space around it. Contrast, placement and leading lines guide the eye. If everything shouts, nothing is heard, in pictures and in mixes alike.", "composition focal point space art design"],
["Life", "Sleep, practice and memory", "Skills consolidate during sleep; practice then rest beats grinding exhausted. Short focused sessions with breaks build faster than marathon frustration. Your brain is an instrument too, tune it with rest.", "sleep practice memory learning rest focus"],
["Mixing","Vocal chain order that works","Gate or clean first, then EQ, de-ess, compression, saturation, then time effects on sends. Fix problems before adding flavor: a muddy vocal with reverb is just bigger mud. The Live tab vocal chains follow this order.","vocal chain order gate eq deess compression"],
["Mixing","De-esser without lisping","A de-esser dips only the harsh S frequencies, around 5 to 8 kHz, only when they spike. Too much turns S into TH. Set it so harshness calms down but words stay clear, then stop.","deesser sibilance harsh s lisp"],
["Mixing","Noise gate settings","A gate mutes audio below a threshold: room noise, headphone bleed, breaths between lines. Set threshold just above the noise floor. Too high chops word endings; too low does nothing.","noise gate threshold room noise bleed"],
["Mixing","Multiband compression","Splitting audio into low, mid and high bands and compressing each separately controls boomy lows without dulling highs. Powerful and easy to overdo: gentle ratios, or the mix pumps in pieces.","multiband compression bands low mid high"],
["Mixing","Stereo width without phase problems","Width from delay or panning tricks can collapse in mono. Check mono: if the vocal or kick disappears, narrow it. Keep bass and lead vocal centered, spread pads and harmonies.","stereo width mono phase compatibility"],
["Mixing","EQ curves: reading the picture","An EQ curve shows boost and cut by frequency. Low shelf shapes weight, mid bell shapes presence or mud, high shelf shapes air. Small moves, wide curves first; narrow cuts are for fixing problems.","eq curve shelf bell frequency"],
["Mastering","LUFS in plain words","LUFS measures perceived loudness over time. Integrated is the whole song, momentary is right now. Streaming near minus 14 integrated is a sane target; peak ceiling near minus 1 dBFS avoids distortion after conversion.","lufs loudness integrated momentary streaming"],
["Mastering","Limiter ceiling","A limiter is a brick wall for peaks. Ceiling sets how close to zero peaks may go. Pushing into it adds loudness and removes punch; if drums stop hitting, you went too far.","limiter ceiling peak loudness punch"],
["Mastering","Reference matching honestly","A reference track sets targets for loudness, brightness and width. Match the energy, not the exact sound: your song, voice and arrangement differ. A/B at equal volume or louder always wins the comparison unfairly.","reference track matching ab loudness"],
["App","Vocal chains in the Live tab","Soul, Rap, Pop, Raw and Phone Rescue chains set high-pass, presence, de-esser, gate and compression together. Phone Rescue is for demos recorded on a phone mic: it cuts rumble and tames harshness so ideas survive.","vocal chain preset soul rap pop phone rescue"],
["App","Harmonies and doubling","Harmony modes add pitch-shifted copies a 3rd, 5th or octave from your corrected note, panned wide. Doubling adds a detuned copy for thickness. Amount sliders blend them under the lead.","harmony third fifth octave doubling autotune"],
["App","Pitch graph editor","The graph draws sung pitch against corrected pitch over time. Drag it to shift correction manually up to two semitones for slides and intentional bends. Clear resets manual shift.","pitch graph editor manual shift drag"],
["App","Mastering panel","Studio, Mastering: approximate LUFS and peak from the master bus, ceiling control, channel EQ curve, and reference presets that set mixer, channel and FX together. Approximate meter, real decisions by ear.","mastering lufs limiter reference eq curve"],
["App","Lessons tab","Studio, Lessons: eight short learn-by-playing lessons from chord switches to finishing a demo, each with a hear-example button. Small finished reps beat long theory.","lessons learn practice example"],
["App","Export a take","Demo Recorder, Export audio take records the master bus and downloads a webm audio file. Play your loop or demo while it records, then stop to download.","export download take webm demo"],
["Genres","Math rock","Odd meters, tapping, twinkly open-string riffs and sudden stops. Count the riff in chunks, let notes ring, and keep drums tight against the guitar math.","math rock tapping odd meter twinkle"],
["Genres","Jazz and neo-soul chords","7ths, 9ths and smooth voice leading: each chord moves one or two notes to the next. Dm7 to G7 to Cmaj7 is the doorway. Rhodes plus swing sells it.","jazz neo soul seventh ninth voice leading"],
["Genres","Funk pocket","16th-note strumming with muted scratches, clavinet or clean guitar, bass and kick locked. Space is an instrument: play less, mean it more.","funk clavinet muted strum pocket 16th"],
["Genres","Blues basics","12-bar form, dominant 7th chords, minor pentatonic with the blue note bent into major thirds. Call and response between voice and guitar.","blues 12 bar pentatonic bend"],
["Genres","Lo-fi texture","Dusty vinyl, tape wobble, soft drums, jazzy chords slightly detuned. Imperfection is the aesthetic, but keep the melody clear through the dust.","lofi vinyl tape dust detune"],
["Genres","Gospel lift","Organ, big harmonies, chord walks up to the chorus. Dynamics do the preaching: quiet verse, full lift, leave room for the voices.","gospel organ harmony dynamics lift"],
["Genres","House and EDM build","Four on the floor kick, offbeat hats, bass following the kick gaps, builds by adding layers and opening filters. Drops hit because the build withheld.","house edm four floor build drop"],
["Genres","Reggae and dub space","Offbeat skank chords, one-drop drums, bass carrying melody, dub echoes throwing single hits into space. Reverb and delay are instruments here.","reggae dub skank echo one drop"],
["Theory","Voice leading","Move each note of a chord the shortest distance to the next chord. Smooth inner movement is why soul and jazz progressions feel expensive.","voice leading smooth chord movement"],
["Songwriting","Hook first","Write the part people hum before verses explain it. If the hook works a cappella in a voice note, production only has to not ruin it.","hook chorus melody songwriting"],
["Recording","Gain staging","Set each stage so signal is strong but never clipping: mic, interface, DAW track, plugins, master. Headroom at every step keeps options open later.","gain staging clipping headroom levels"],
["DAW","Automation","Automation moves volume, pan or effects over time: vocal up in the chorus, delay throw on one word, filter opening into the drop. Mixes breathe because things move.","automation volume pan effects movement"],
["Health","Voice care for singers","Hydrate, warm up gently, stop when it hurts. Shouting over loud rooms wrecks the instrument. Rest is training too.","voice care singing warm up hydration"],
["Money","Emergency fund basics","A small cash buffer turns surprises into errands instead of debt. Start with a tiny target, automate it, then grow it. Basics only, not personal financial advice.","emergency fund savings buffer budget"],
["Skate","Falling safely","Roll out of falls, pads while learning, progress on flat ground before obstacles. Commitment with a plan beats hesitation at speed.","skate falling pads safety ollie"],
["Life","Finishing small","A finished 30-second demo teaches more than an unfinished perfect song. Ship small, learn, repeat. Momentum compounds.","finishing demo small ship momentum"],
["Tech","Latency explained","Latency is delay between playing and hearing. Smaller buffers feel faster but strain the device. Monitoring through hardware or direct paths avoids the wait.","latency buffer delay monitoring"],
["Science","Harmonics and overtones","Most notes contain quieter higher notes at whole-number multiples of the fundamental. That recipe is timbre: why guitar and piano playing the same pitch sound different.","harmonics overtones timbre fundamental"],
["Art","Negative space","What you leave out frames what remains. In music and design, silence and empty space make the important parts louder.","negative space silence design composition"],
["Cooking","Salt acid fat heat","Balance a dish with salt for flavor, acid for brightness, fat for richness, heat for depth. Taste and adjust one at a time.","cooking salt acid fat heat balance"],
["Relationships","Repair after conflict","Name what happened, own your part, say what you need, agree the next step. Repair speed matters more than never fighting.","relationships conflict repair communication"]
];
const KB_STOP=new Set("the a an and or to of in on for with how what why when where who is are do does can i you my me it this that".split(" "));
const KB_SYN={song:"music track",tune:"tuner tuning",beat:"drums drum",sing:"voice vocal",loud:"mastering loudness volume",muddy:"mixing vocal eq",money:"budget trading",job:"jobs resume interview",car:"cars vehicle",skateboard:"skate",girlfriend:"relationships",boyfriend:"relationships",phone:"app tech focus"};
function kbScore(entry,q){
 const raw=q.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&!KB_STOP.has(w));
 const words=[...new Set(raw.flatMap(w=>[w,...(KB_SYN[w]||"").split(" ").filter(Boolean)]))];
 const title=entry[1].toLowerCase(),cat=entry[0].toLowerCase(),keys=(entry[3]||"").toLowerCase();
 const hay=(cat+" "+title+" "+entry[2]+" "+keys).toLowerCase();
 let score=0;
 if(q.trim().length>3&&title.includes(q.trim().toLowerCase()))score+=8;
 for(const w of words){
  if(title.includes(w))score+=4;
  if(keys.split(/[^a-z0-9]+/).includes(w))score+=3;
  if(cat===w)score+=3;
  if(hay.includes(w))score+=1;
  if(w.length>4&&hay.includes(w.slice(0,-1)))score+=1;
 }
 return score;
}
function drawKB(){
 const box=$("#kbResults");if(!box)return;
 const q=($("#kbSearch").value||"").trim(),cat=$("#kbCat").value;
 let list=KB.filter(e=>!cat||e[0]===cat);
 if(q)list=list.map(e=>[kbScore(e,q),e]).filter(x=>x[0]>0)
   .sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
 box.innerHTML=list.length?list.slice(0,30).map(e=>
  `<details class="kbItem"><summary><span class="cat">${e[0]}</span>${e[1]}</summary><p>${e[2]}</p></details>`).join("")
  :'<p class="hint">Nothing matched. Try a shorter word — "tuner", "ghost", "mixer", "budget", "skate".</p>';
}
(function initKB(){
 const s=$("#kbSearch"),c=$("#kbCat");if(!s||!c)return;
 drawKB();s.addEventListener("input",drawKB);c.addEventListener("change",drawKB);
 const ask=()=>{
  const q=$("#qaInput").value.trim(),out=$("#qaAnswer");
  if(!q)return;
  const ranked=KB.map(e=>[kbScore(e,q),e]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]);
  if(!ranked.length){
   out.innerHTML="I don't have that in my built-in knowledge yet. I know this app deeply, music, plus science, math, history, money, jobs, health basics, tech, cars, cooking, relationships, skate, art and language. I am local knowledge, not live internet — for current or personal answers, send it in chat.";
   return;
  }
  const best=ranked[0][1];
  const more=ranked.slice(1,3).map(x=>x[1][1]).join(" · ");
  const disc=(best[0]==="Health"||best[0]==="Money")?'<br><br><span class="cat">Basics only — not medical or financial advice.</span>':"";
  out.innerHTML=`<span class="cat">${best[0]}</span><br><strong>${best[1]}</strong><br>${best[2]}${disc}`+
   (more?`<br><br><span class="cat">Related</span><br>${more}`:"");
 };
 $("#qaAsk").onclick=ask;
 $("#qaInput").addEventListener("keydown",e=>{if(e.key==="Enter")ask();});
})();

/* ================================================================
   GHOST FUTURE — the core idea, hefty edition.
   Real-time next-note / next-chord prediction from touch + live mic.
   Three futures (safe / pretty / wild) with confidence, ghost notes
   ahead of the playhead, hear future / keep future, call-and-response,
   genre-aware theory + a learning profile that adapts to Ac's habits
   (localStorage, on-device only). Built in, free, no plugins.
   ================================================================ */
/* GF-LOGIC-START */
const GF_DIFF={
 easy:{len:4,leap:7,chromatic:0,ext:0,label:"Easy"},
 medium:{len:6,leap:9,chromatic:0,ext:.4,label:"Medium"},
 hard:{len:8,leap:12,chromatic:.25,ext:.8,label:"Hard"},
 extra:{len:8,leap:14,chromatic:.7,ext:1.2,label:"Extra hard"}};
const gfPc=m=>((m%12)+12)%12;
function gfEmptyProfile(){return{v:1,total:0,pc:{},pcTrans:{},intTrans:{},chordTrans:{},
 genres:{},kept:0,callWins:0,callTries:0,sessions:0,lastAt:0};}
function gfBump(obj,key,amt){obj[key]=(obj[key]||0)+(amt||1);}
function gfLearn(profile,prevMidi,midi,prevInterval,genreName){
 profile.total++;
 gfBump(profile.pc,gfPc(midi));
 if(prevMidi!==null&&prevMidi!==undefined){
   gfBump(profile.pcTrans,gfPc(prevMidi)+">"+gfPc(midi));
   if(prevInterval!==null&&prevInterval!==undefined)
     gfBump(profile.intTrans,prevInterval+">"+(midi-prevMidi));
 }
 if(genreName)gfBump(profile.genres,genreName);
 if(profile.total>6000){ /* gentle forgetting so recent Ac outweighs old Ac */
   for(const bag of[profile.pc,profile.pcTrans,profile.intTrans,profile.chordTrans])
     for(const k in bag){bag[k]*=.5;if(bag[k]<.05)delete bag[k];}
   profile.total=3000;
 }
 return profile;
}
function gfChordTones(chord){ /* {rootPc,minor,ext} -> pitch classes */
 const iv=chord.minor?[0,3,7,10,14,17]:[0,4,7,11,14,17];
 return iv.map(i=>(chord.rootPc+i)%12);
}
function gfCandidateScore(ctx,cand){
 /* ctx: {last,prevInterval,history,profile,genre,diff,step,path} */
 const{last,history,profile,genre,diff,step,path}=ctx;
 const pc=gfPc(cand),interval=cand-last,abs=Math.abs(interval);
 const chord=genre.prog[(genre.bar+Math.floor(step/2))%genre.prog.length]||genre.prog[0];
 const tones=gfChordTones(chord);
 const inScale=genre.scalePcs.includes(pc);
 let s=0;const why=[];
 if(inScale)s+=2.2;else{s-=2.6-diff.chromatic*2.2;if(diff.chromatic>.4)why.push("chromatic color note");}
 if(tones.slice(0,3).includes(pc)){s+=1.7;why.push("lands on a "+chord.name+" chord tone");}
 else if(tones.slice(3).includes(pc)){s+=.7*diff.ext;if(diff.ext>.3)why.push("pretty extension (9/11 color)");}
 if(pc===genre.rootPc){s+=step>=2?.9:.25;why.push("resolves home to "+NAMES[pc]);}
 if(abs===0)s-=.8;
 if(abs===1||abs===2){s+=2.1;why.push("smooth step, easy to sing");}
 if(abs===3||abs===4)s+=.75;
 if(abs===5||abs===7){s+=.15;why.push("open leap, lifts the line");}
 if(abs>7)s-=(abs-7)*.6;
 const center=history.reduce((a,b)=>a+b,0)/history.length;
 s-=Math.abs(cand-center)*.07; /* stay in the register you are singing in */
 if(ctx.prevInterval&&Math.sign(interval)!==Math.sign(ctx.prevInterval)&&abs>4&&Math.abs(ctx.prevInterval)>4)s-=1.1; /* no ping-pong */
 if(abs>diff.leap)s-=3;
 if(abs>9)s-=(abs-9)*.35;
 /* contour: keep climbing briefly, then turn — melodies breathe */
 const prev=ctx.prevInterval||0;
 if(prev>0&&interval>0)s+=step<2?.5:-.4;
 if(prev>0&&interval<0&&step>=2){s+=.6;why.push("turns back down after the climb");}
 if(prev<0&&interval>0&&step>=2)s+=.45;
 /* learned habits */
 const pcT=profile.pcTrans[gfPc(last)+">"+pc]||0;
 if(pcT){s+=Math.min(1.8,Math.log1p(pcT)*.8);why.push("you make this move a lot");}
 const intT=profile.intTrans[prev+">"+interval]||0;
 if(intT){s+=Math.min(1.5,Math.log1p(intT)*.7);why.push("your hands love this interval");}
 const pcCount=profile.pc[pc]||0;
 if(pcCount)s+=Math.min(.7,Math.log1p(pcCount)*.22);
 /* motif memory: if the last intervals appeared before, continue them */
 const ints=[];for(let i=1;i<history.length;i++)ints.push(history[i]-history[i-1]);
 if(ints.length>=2&&path.length===0){
   const tail=ints.slice(-2).join(",");
   for(let i=0;i+2<ints.length;i++){
     if(ints.slice(i,i+2).join(",")===tail&&ints[i+2]===interval){
       s+=1.6;why.push("repeats your motif — instant hook");break;}
   }
 }
 /* avoid dull loops inside one path */
 const repeats=path.filter(m=>m===cand).length;
 s-=repeats*1.1;
 if(path.length>=2&&path[path.length-1]===path[path.length-2]&&cand===last)s-=1.6;
 return{score:s,why};
}
function gfPredict(history,profile,genre,difficulty){
 const diff=GF_DIFF[difficulty]||GF_DIFF.medium;
 if(!history||!history.length)return{paths:[],chords:[]};
 const last=history[history.length-1];
 const prevInterval=history.length>1?last-history[history.length-2]:0;
 /* beam search: keep diverse beams, then label safe/pretty/wild */
 let beams=[{notes:[],score:0,why:[]}];
 for(let step=0;step<diff.len;step++){
   const next=[];
   for(const beam of beams){
     const from=beam.notes.length?beam.notes[beam.notes.length-1]:last;
     const pInt=beam.notes.length>1?beam.notes[beam.notes.length-1]-beam.notes[beam.notes.length-2]
       :(beam.notes.length?beam.notes[0]-last:prevInterval);
     for(let cand=from-diff.leap;cand<=from+diff.leap;cand++){
       if(cand<36||cand>88)continue;
       const r=gfCandidateScore({last:from,prevInterval:pInt,history,profile,genre,diff,step,path:beam.notes},cand);
       next.push({notes:[...beam.notes,cand],score:beam.score+r.score,
         why:[...new Set([...beam.why,...r.why])].slice(0,3)});
     }
   }
   next.sort((a,b)=>b.score-a.score);
   const kept=[];
   for(const b of next){
     if(kept.length>=14)break;
     const key=b.notes.join(",");
     if(kept.some(k=>k.notes.join(",")===key))continue;
     /* diversity: don't let one first-note own the whole beam */
     if(kept.filter(k=>k.notes[0]===b.notes[0]).length>=5)continue;
     kept.push(b);
   }
   beams=kept;
 }
 /* pick 3 meaningfully different futures */
 const picks=[];
 for(const b of beams){
   if(picks.length>=3)break;
   const first=b.notes[0];
   if(picks.some(p=>Math.abs(p.notes[0]-first)<2&&p.notes.join()===b.notes.join()))continue;
   if(picks.length&&picks.every(p=>p.notes[0]===first)&&beams.length>6)continue;
   picks.push(b);
 }
 while(picks.length<3&&beams[picks.length])picks.push(beams[picks.length]);
 const labels=["Safe future","Pretty future","Wild future"];
 const avg=picks.map(p=>p.score/Math.max(1,p.notes.length));
 const maxA=Math.max(...avg);
 const weights=avg.map(a=>Math.exp((a-maxA)*1.15));
 const wSum=weights.reduce((a,b)=>a+b,0)||1;
 const paths=picks.map((p,i)=>({
   label:labels[i]||"Future "+(i+1),notes:p.notes,
   confidence:Math.round(100*weights[i]/wSum),
   why:p.why.length?p.why:["stays in the genre key and sings smooth"],
   rhythm:gfRhythm(diff,genre.bpm,i)}));
 return{paths,chords:gfPredictChords(genre,profile)};
}
function gfRhythm(diff,bpm,pathIdx){
 /* beat offsets: safe = on the beat, pretty = syncopated, wild = dotted/triplet feel */
 const patterns=[[0,1,2,3,4,5,6,7],[0,.75,1.5,2.5,3,4,4.75,6],[0,.66,1.33,2,3.5,4.33,5.66,7]];
 return patterns[pathIdx%3].slice(0,diff.len);
}
function gfPredictChords(genre,profile){
 const cur=genre.prog[genre.bar%genre.prog.length];
 const scored=genre.prog.map((c,i)=>{
   let s=0;const why=[];
   if(i===(genre.bar+1)%genre.prog.length){s+=2.4;why.push("next in your genre progression");}
   if(c.rootPc===genre.rootPc){s+=.8;why.push("home chord");}
   const move=(c.rootPc-cur.rootPc+12)%12;
   if(move===7){s+=1.1;why.push("up a fifth — classic lift");}
   if(move===5){s+=.9;why.push("down a fifth — resolves");}
   if(move===9||move===3){s+=.5;why.push("relative major/minor glow");}
   const learned=profile.chordTrans[cur.name+">"+c.name]||0;
   if(learned){s+=Math.min(1.6,Math.log1p(learned));why.push("you go here often");}
   if(c.name===cur.name)s-=1.2;
   return{name:c.name,score:s,why:why[0]||"fits the key"};
 }).sort((a,b)=>b.score-a.score);
 const max=scored[0]?scored[0].score:0;
 const w=scored.map(c=>Math.exp((c.score-max)*1.2)),sum=w.reduce((a,b)=>a+b,0)||1;
 return scored.slice(0,3).map((c,i)=>({name:c.name,confidence:Math.round(100*w[i]/sum),why:c.why}));
}
/* GF-LOGIC-END */

const GF={history:[],times:[],paths:[],chords:[],selected:1,difficulty:"medium",
 autoHear:false,playing:false,call:null,lastChordAt:0,pendingChord:[],chordTimer:null,
 profile:gfEmptyProfile()};
try{const saved=JSON.parse(localStorage.getItem("mfv-ghost-profile")||"null");
 if(saved&&saved.v===1)GF.profile=Object.assign(gfEmptyProfile(),saved);
 GF.profile.sessions++;GF.profile.lastAt=Date.now();
}catch(e){}
try{GF.difficulty=localStorage.getItem("mfv-ghost-diff")||"medium";}catch(e){}
function gfSave(){try{localStorage.setItem("mfv-ghost-profile",JSON.stringify(GF.profile));}catch(e){}}
function gfGenreCtx(){
 const prog=G.prog.map(name=>{const c=CHORDS[name];
   return{name,rootPc:c?gfPc(c.root):0,minor:/m(?!aj)/.test(name)};});
 return{scalePcs:[...new Set(G.scale.map(gfPc))],rootPc:prog[0].rootPc,
   prog,bar:typeof jamBar!=="undefined"?jamBar:0,bpm:G.bpm};
}
function gfRefresh(){
 const r=gfPredict(GF.history,GF.profile,gfGenreCtx(),GF.difficulty);
 GF.paths=r.paths;GF.chords=r.chords;
 if(GF.selected>=GF.paths.length)GF.selected=0;
 gfRender();gfProfileText();
}
function ghostFutureSummary(){
 if(!GF.paths.length)return"";
 const p=GF.paths[GF.selected]||GF.paths[0];
 return"ghost future → "+p.notes.map(nname).join(" · ")+" ("+p.confidence+"% · "+p.label.toLowerCase()+")";
}
function ghostFutureObserve(midi,source){
 if(GF.playing||typeof midi!=="number"||midi<24||midi>96)return;
 const now=performance.now();
 /* strums/chords arrive as a burst: learn the chord, predict from its top note */
 GF.pendingChord.push(midi);
 clearTimeout(GF.chordTimer);
 GF.chordTimer=setTimeout(()=>{
   const burst=GF.pendingChord.splice(0);
   const uniq=[...new Set(burst)].sort((a,b)=>a-b);
   const melody=uniq[uniq.length-1];
   const prev=GF.history.length?GF.history[GF.history.length-1]:null;
   const prevInt=GF.history.length>1?prev-GF.history[GF.history.length-2]:null;
   if(uniq.length>=3){ /* chord event */
     const name=typeof detectChord==="function"?detectChord():null;
     if(name&&CHORDS[name]){
       const lastChord=GF.lastChordName;
       if(lastChord&&lastChord!==name)gfBump(GF.profile.chordTrans,lastChord+">"+name);
       GF.lastChordName=name;
     }
   }
   if(prev!==null&&melody===prev&&now-(GF.times[GF.times.length-1]||0)<160)return;
   GF.history.push(melody);GF.times.push(now);
   if(GF.history.length>64){GF.history.shift();GF.times.shift();}
   gfLearn(GF.profile,prev,melody,prevInt,genreName);
   gfSave();gfRefresh();
   if(GF.call)gfCallCheck(melody);
   else if(GF.autoHear&&GF.paths.length)gfHearFuture(false);
 },95);
}
/* wrap the existing reaction hook so every touch instrument feeds Ghost */
const _gfGhostReact=ghostReact;
ghostReact=function(midi,source){
 _gfGhostReact(midi);
 if(source!=="drum")ghostFutureObserve(midi,source||"touch");
};
const _gfVoiceNote=voiceNote;
voiceNote=function(midi){_gfVoiceNote(midi);ghostFutureObserve(midi,"voice");};

function gfRender(){
 const canvas=$("#gfCanvas");if(!canvas)return;
 const dpr=window.devicePixelRatio||1;
 const W=canvas.clientWidth||360,H=150;
 if(canvas.width!==W*dpr){canvas.width=W*dpr;canvas.height=H*dpr;}
 const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,W,H);
 const grad=ctx.createLinearGradient(0,0,W,0);
 grad.addColorStop(0,"rgba(255,255,255,.015)");grad.addColorStop(.42,"rgba(200,162,74,.05)");
 grad.addColorStop(1,"rgba(200,162,74,.10)");
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 const all=[...GF.history.slice(-8),...GF.paths.flatMap(p=>p.notes)];
 const lo=all.length?Math.min(...all)-2:55,hi=all.length?Math.max(...all)+2:76;
 const y=m=>H-14-((m-lo)/Math.max(6,hi-lo))*(H-34);
 const playX=W*.40;
 /* staff lines */
 ctx.strokeStyle="rgba(255,255,255,.06)";ctx.lineWidth=1;
 for(let i=0;i<5;i++){const yy=18+i*(H-36)/4;ctx.beginPath();ctx.moveTo(10,yy);ctx.lineTo(W-10,yy);ctx.stroke();}
 /* past notes, solid */
 const past=GF.history.slice(-8);
 past.forEach((m,i)=>{
   const x=18+(past.length>1?i/(past.length-1):1)*(playX-36);
   ctx.beginPath();ctx.arc(x,y(m),5,0,7);
   ctx.fillStyle="rgba(232,228,220,.92)";ctx.fill();
   ctx.fillStyle="rgba(232,228,220,.55)";ctx.font="9px JetBrains Mono";
   ctx.fillText(nname(m),x-8,y(m)-10);
 });
 if(past.length>1){ctx.beginPath();
   past.forEach((m,i)=>{const x=18+i/(past.length-1)*(playX-36);
     i?ctx.lineTo(x,y(m)):ctx.moveTo(x,y(m));});
   ctx.strokeStyle="rgba(232,228,220,.35)";ctx.stroke();}
 /* playhead */
 ctx.beginPath();ctx.moveTo(playX,8);ctx.lineTo(playX,H-8);
 ctx.strokeStyle="rgba(200,162,74,.85)";ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle="rgba(200,162,74,.9)";ctx.font="600 9px JetBrains Mono";
 ctx.fillText("NOW",playX-11,14);ctx.fillText("GHOST FUTURE →",playX+10,14);
 /* ghost paths ahead of the playhead */
 const colors=["rgba(143,174,126,","rgba(200,162,74,","rgba(176,138,148,"];
 GF.paths.forEach((p,pi)=>{
   const sel=pi===GF.selected;
   const pts=p.notes.map((m,i)=>[playX+26+i*((W-playX-44)/Math.max(1,p.notes.length-1||1)),y(m)]);
   ctx.beginPath();pts.forEach((pt,i)=>i?ctx.lineTo(pt[0],pt[1]):ctx.moveTo(pt[0],pt[1]));
   ctx.strokeStyle=colors[pi]+(sel?.75:.28)+")";ctx.lineWidth=sel?2.2:1.4;
   ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([]);
   pts.forEach((pt,i)=>{
     const r=(sel?7:5.5)*(0.65+p.confidence/130);
     const glow=ctx.createRadialGradient(pt[0],pt[1],0,pt[0],pt[1],r*2.6);
     glow.addColorStop(0,colors[pi]+(sel?.55:.25)+")");glow.addColorStop(1,colors[pi]+"0)");
     ctx.fillStyle=glow;ctx.beginPath();ctx.arc(pt[0],pt[1],r*2.6,0,7);ctx.fill();
     ctx.beginPath();ctx.arc(pt[0],pt[1],r,0,7);
     ctx.fillStyle=colors[pi]+(sel?.92:.5)+")";ctx.fill();
     if(sel){ctx.fillStyle="rgba(20,18,14,.9)";ctx.font="700 8px JetBrains Mono";
       ctx.fillText(NAMES[p.notes[i]%12],pt[0]-5,pt[1]+3);}
   });
 });
 /* path cards + why */
 const box=$("#gfPaths");
 if(box)box.innerHTML=GF.paths.map((p,i)=>
  `<button class="gfPath${i===GF.selected?" sel":""}" data-gf="${i}">
    <span class="gfPathLabel">${p.label}</span>
    <span class="gfPathNotes">${p.notes.map(nname).join(" · ")}</span>
    <span class="gfConf"><i style="width:${p.confidence}%"></i></span>
    <span class="gfConfNum">${p.confidence}%</span></button>`).join("");
 if(box)box.querySelectorAll(".gfPath").forEach(b=>b.onclick=()=>{
   GF.selected=+b.dataset.gf;gfRender();gfHearFuture(false);});
 const why=$("#gfWhy");
 if(why&&GF.paths.length){
   const p=GF.paths[GF.selected];
   const chord=GF.chords[0];
   why.innerHTML=`<strong>${p.label} (${p.confidence}%)</strong> — ${p.why.join("; ")}.`+
    (chord?`<br><span class="cat">Next chord</span> ${GF.chords.map(c=>c.name+" "+c.confidence+"%").join(" · ")} — ${chord.why}.`:"");
 }
}
function gfProfileText(){
 const el=$("#gfProfile");if(!el)return;
 const topPc=Object.entries(GF.profile.pc).sort((a,b)=>b[1]-a[1]).slice(0,3)
   .map(([pc])=>NAMES[+pc]).join(", ");
 const topGenre=Object.entries(GF.profile.genres).sort((a,b)=>b[1]-a[1])[0];
 el.textContent=GF.profile.total<8?
  "Ghost is just meeting you — play a little and she starts learning your moves (on this phone only).":
  `Ghost has heard ${Math.round(GF.profile.total)} notes from you across ${GF.profile.sessions} sessions. `+
  `Your home notes: ${topPc||"—"}. Most-played world: ${topGenre?topGenre[0]:"—"}. `+
  `Futures kept: ${GF.profile.kept}. Call & response: ${GF.profile.callWins}/${GF.profile.callTries}.`;
}
function gfHearFuture(announce=true){
 const p=GF.paths[GF.selected];if(!p)return;
 audio();GF.playing=true;
 const beat=60/G.bpm;
 p.notes.forEach((m,i)=>{
   setTimeout(()=>{pluck(m,.72,{noRecord:true,noGhost:true});
     if(typeof ghostSing==="function")ghostSing(m);},
     p.rhythm[i]*beat*500);
 });
 const total=(p.rhythm[p.rhythm.length-1]*beat*500)+900;
 setTimeout(()=>{GF.playing=false;},total);
 if(announce)ghostSay("that's the "+p.label.toLowerCase()+". keep it or beat it.");
}
function gfKeepFuture(){
 const p=GF.paths[GF.selected];if(!p)return;
 audio();
 const beat=60/G.bpm,base=recNotes.length?recNotes[recNotes.length-1].t+beat*500:0;
 p.notes.forEach((m,i)=>recNotes.push({type:"guitar",midi:m,vel:.75,
   t:base+p.rhythm[i]*beat*500,ghost:true}));
 $("#demoInfo").textContent=recNotes.length+" notes — ghost future kept. Play or Save in Studio.";
 GF.profile.kept++;gfSave();gfProfileText();
 gfHearFuture(false);
 ghostSay("kept. that future is yours now — it's in your demo.");
}
function gfCallResponse(){
 if(!GF.paths.length){ghostSay("play me a few notes first, then I'll call and you respond");return;}
 const p=GF.paths[GF.selected];
 GF.profile.callTries++;gfSave();
 GF.call={notes:p.notes.slice(),idx:0,deadline:Date.now()+16000,hits:0};
 gfHearFuture(false);
 $("#gfWhy").innerHTML="<strong>Call &amp; response</strong> — Ghost just sang the "+p.label.toLowerCase()+
  ". Play it back on any instrument (or sing it in Live). Same notes, your timing.";
 ghostSay("your turn. echo me — pretty, not perfect.");
 setTimeout(()=>{if(GF.call){GF.call=null;
   $("#gfWhy").innerHTML="<strong>Time.</strong> No stress — hear it again and chase it slower. Difficulty is yours to set.";
   gfRefresh();}},16500);
}
function gfCallCheck(midi){
 const c=GF.call;if(!c)return;
 const want=c.notes[c.idx];
 if(gfPc(midi)===gfPc(want)){c.hits++;c.idx++;
   if(c.idx>=c.notes.length){
     GF.call=null;GF.profile.callWins++;gfSave();
     $("#gfWhy").innerHTML="<strong>You got it.</strong> Full echo — that's ear training working. Bump the difficulty when it feels easy.";
     ghostSay("ECHOED. okay ear-training era is real");
     gfProfileText();return;
   }
   $("#gfWhy").innerHTML=`<strong>Call &amp; response</strong> — ${c.hits}/${c.notes.length} notes. Next ghost note: ${nname(c.notes[c.idx])}.`;
 }else{
   $("#gfWhy").innerHTML=`<strong>Close</strong> — that was ${nname(midi)}, Ghost sang ${nname(want)}. Listen for the step size, try again.`;
 }
}
(function initGhostFuture(){
 const diff=$("#gfDifficulty");
 if(diff){diff.value=GF.difficulty;
   diff.onchange=()=>{GF.difficulty=diff.value;
     try{localStorage.setItem("mfv-ghost-diff",diff.value);}catch(e){}
     gfRefresh();ghostSay(GF_DIFF[diff.value].label+" futures. still pretty, promise.");};}
 const hear=$("#gfHear");if(hear)hear.onclick=()=>gfHearFuture(true);
 const keep=$("#gfKeep");if(keep)keep.onclick=gfKeepFuture;
 const call=$("#gfCall");if(call)call.onclick=gfCallResponse;
 const auto=$("#gfAutoHear");
 if(auto)auto.onclick=()=>{GF.autoHear=!GF.autoHear;
   auto.textContent="Auto-hear: "+(GF.autoHear?"on":"off");
   auto.classList.toggle("sel",GF.autoHear);};
 const forget=$("#gfForget");
 if(forget)forget.onclick=()=>{GF.profile=gfEmptyProfile();GF.history=[];gfSave();
   gfRefresh();ghostSay("clean slate. teach me again, better this time.");};
 const genreSel=$("#genre");
 if(genreSel)genreSel.addEventListener("change",()=>setTimeout(gfRefresh,60));
 window.addEventListener("resize",gfRender);
 /* seed a gentle opening future from the genre scale so the panel is alive */
 GF.history=G.scale.slice(0,4);gfRefresh();GF.history=[];
 gfRender();
 /* knowledge: teach the Ask panel about the new core */
 if(typeof KB!=="undefined"){
   KB.push(
   ["App","Ghost Future paths","Ghost Future shows three futures ahead of the playhead: Safe (in-key, singable), Pretty (extensions and motif repeats), and Wild (chromatic color, bigger leaps). Confidence comes from genre theory, chord tones, and your own learned habits. Tap a path to hear it, Keep future to drop it into your demo.","ghost future prediction paths confidence safe pretty wild"],
   ["App","Hear future and Keep future","Hear future plays the selected ghost path in your genre tempo. Keep future writes those notes into the Demo Recorder so Play and Save in Studio include them. Auto-hear plays a fresh future after you play, hands-free.","hear future keep future ghost demo"],
   ["App","Call and response ear training","Call & response: Ghost sings a future phrase, you echo it on touch instruments or your real instrument in Live. It checks pitch classes, not exact octave, so guitar, keys, bass and voice all count. Raise difficulty for longer, wilder phrases.","call response ear training echo ghost"],
   ["App","How Ghost learns you","Ghost keeps a small profile on this phone only: favorite notes, interval moves, chord changes, genres, kept futures and call-and-response score. Old habits gently fade so recent you wins. Forget my patterns in the Ghost brain menu wipes it.","ghost learns profile habits privacy forget"]);
   if(typeof drawKB==="function")drawKB();
 }
})();

/* ================================================================
   SONG MODE — play WITH Ghost for a whole ~3-minute song.
   Research basis (original implementation, no copied code/text):
   - Computer accompaniment / score following (Dannenberg; Raphael's
     Informatics Philharmonic): track the soloist, predict timing
     evolution (Kalman-style smoothing), accompany in a supporting
     role. Here: tempo following from note onsets with clamped,
     smoothed adjustment — the band eases toward Ac, never jerks.
   - Improvised duet research (Xia): accompaniment should respond to
     melody timing/density. Here: ducking under busy playing, fills
     only from Ac's own motif when he leaves space.
   - Song form practice: sections in 4/8/16-bar groups, verse lower/
     sparser, chorus fullest, bridge contrast, final chorus doubled.
     Bar seconds in 4/4 = 240/BPM; structure scaled to target length.
   - Mistake cover, human-accompanist style: never stop, never
     correct the soloist's note. Harmonize underneath, resolve by
     step, and if the soloist insists on a note, reinterpret the key
     around it. His choices always win; Ghost never takes over.
   ================================================================ */
/* SONG-LOGIC-START */
const SONG_TEMPLATES={
 pop:{label:"Pop / Soul",sections:[["Intro",4,.35],["Verse",8,.5],["Pre-chorus",4,.65],["Chorus",8,.95],
   ["Verse",8,.55],["Pre-chorus",4,.7],["Chorus",8,1],["Bridge",8,.6],["Final Chorus",16,1],["Outro",4,.35]]},
 rap:{label:"Rap / Trap",sections:[["Intro",4,.4],["Verse",16,.65],["Hook",8,.95],["Verse",16,.7],
   ["Hook",8,1],["Bridge",8,.55],["Final Hook",16,1],["Outro",4,.35]]},
 emo:{label:"Emo / Skater",sections:[["Intro",4,.5],["Verse",8,.6],["Chorus",8,1],["Verse",8,.65],
   ["Chorus",8,1],["Bridge",8,.5],["Final Chorus",16,1],["Outro",4,.4]]},
 soul:{label:"Slow Soul / Lo-fi",sections:[["Intro",4,.3],["Verse",8,.45],["Chorus",8,.8],
   ["Verse",8,.5],["Chorus",8,.85],["Bridge",8,.45],["Final Chorus",16,.9],["Outro",8,.3]]}};
function songBuildStructure(bpm,targetSec,templateName){
 const tpl=SONG_TEMPLATES[templateName]||SONG_TEMPLATES.pop;
 const barSec=240/Math.max(40,Math.min(200,bpm));
 let totalBars=Math.max(24,Math.round(targetSec/barSec/4)*4);
 const baseBars=tpl.sections.reduce((a,s)=>a+s[1],0);
 let sections=tpl.sections.map(([name,bars,energy])=>({
   name,energy,bars:Math.max(2,Math.round(bars*totalBars/baseBars/2)*2)}));
 let sum=sections.reduce((a,s)=>a+s.bars,0);
 /* trim/grow the final chorus first, then verses — form stays musical */
 const growIdx=sections.findIndex(s=>/Final/.test(s.name));
 let guard=0;
 while(sum!==totalBars&&guard++<200){
   const step=sum<totalBars?2:-2;
   const idx=step>0?growIdx:sections.findIndex((s,i)=>i!==growIdx&&s.bars>4&&/Verse|Chorus|Hook/.test(s.name));
   if(idx<0)break;
   if(sections[idx].bars+step<2)break;
   sections[idx].bars+=step;sum+=step;
 }
 let bar=0;
 sections.forEach(s=>{s.startBar=bar;s.startSec=+(bar*barSec).toFixed(1);bar+=s.bars;});
 return{sections,totalBars:sum,barSec,durationSec:+(sum*barSec).toFixed(1),bpm};
}
function songSectionAt(structure,bar){
 return structure.sections.find(s=>bar>=s.startBar&&bar<s.startBar+s.bars)||null;
}
function songCoverNote(midi,scalePcs,chord){
 /* Classify Ac's note. NEVER change it. Decide how Ghost covers under it. */
 const pc=gfPc(midi),tones=gfChordTones(chord);
 if(tones.slice(0,3).includes(pc))return{kind:"chord",cover:null,resolve:null,
   msg:"right on the chord"};
 if(scalePcs.includes(pc))return{kind:"scale",cover:null,resolve:null,
   msg:"in key, floating over the chord"};
 if(tones.slice(3).includes(pc))return{kind:"extension",cover:null,resolve:null,
   msg:"pretty extension — Ghost leans into it"};
 /* clash: harmonize underneath with the nearest chord tone a 3rd/6th away,
    and offer a step resolution Ghost will play softly next beat */
 let best=null,bestScore=1e9;
 for(let cand=midi-9;cand<=midi+9;cand++){
   if(!tones.slice(0,3).includes(gfPc(cand)))continue;
   const iv=Math.abs(cand-midi)%12;
   const consonance=(iv===3||iv===4||iv===8||iv===9)?0:(iv===7||iv===5)?1:3;
   const score=consonance*10+Math.abs(cand-midi);
   if(score<bestScore){bestScore=score;best=cand;}
 }
 const resolve=scalePcs.includes(gfPc(midi+1))?midi+1:midi-1;
 return{kind:"clash",cover:best,resolve,
   msg:"covered — your note stays, Ghost harmonizes under it and resolves by step"};
}
function songQuantizeSoft(tMs,gridMs,strength){
 /* Soft quantize for the RECORDING only: move at most strength*40% of
    the error, keep the human push/pull. Original time is preserved
    by the caller; Ac's timing is never erased. */
 const snapped=Math.round(tMs/gridMs)*gridMs;
 const move=(snapped-tMs)*Math.max(0,Math.min(1,strength))*.4;
 return{t:Math.round(tMs+move),movedMs:Math.round(move)};
}
function songTempoFollow(currentBpm,baseBpm,ioisMs){
 /* Kalman-flavored: trust recent onsets a little, clamp hard.
    IOIs may be beats or eighth notes; snap each to the nearer grid. */
 if(!ioisMs||ioisMs.length<3)return currentBpm;
 const beatMs=60000/baseBpm;
 const estimates=ioisMs.filter(t=>t>180&&t<2200).map(t=>{
   const asBeat=60000/t,asEighth=30000/t;
   return Math.abs(asBeat-baseBpm)<Math.abs(asEighth-baseBpm)?asBeat:asEighth;
 }).filter(b=>Math.abs(b-baseBpm)/baseBpm<.25);
 if(estimates.length<3)return currentBpm;
 estimates.sort((a,b)=>a-b);
 const median=estimates[Math.floor(estimates.length/2)];
 const clamped=Math.max(baseBpm*.92,Math.min(baseBpm*1.08,median));
 return +(currentBpm+(clamped-currentBpm)*.18).toFixed(2);
}
function songDuckLevel(recentUserNotes,sectionEnergy){
 /* Busy lead -> Ghost steps back. Sparse lead -> Ghost supports more. */
 const density=Math.min(1,recentUserNotes/10);
 return +(0.35+0.65*sectionEnergy*(1-density*.55)).toFixed(3);
}
/* SONG-LOGIC-END */

const SONG={on:false,structure:null,bar:0,beat:0,timer:null,startedAt:0,
 baseBpm:84,bpm:84,level:.7,cover:"gentle",record:true,notes:[],userNotes:0,
 covers:0,clashPcs:{},adoptedPcs:new Set(),iois:[],lastOnset:0,lastUserAt:0,
 motif:[],motifCaptured:false,recorder:null,chunks:[],blob:null,duckUntil:0,
 chordOverride:null,sectionIdx:0};
function songStatus(txt){const el=$("#songStatus");if(el)el.innerHTML=txt;}
function songFmt(sec){return Math.floor(sec/60)+":"+String(Math.floor(sec%60)).padStart(2,"0");}
function songRenderTimeline(){
 const box=$("#songTimeline");if(!box||!SONG.structure)return;
 const total=SONG.structure.totalBars;
 box.innerHTML=SONG.structure.sections.map((s,i)=>
  `<button class="songSec${SONG.on&&i===SONG.sectionIdx?" now":""}" data-sec="${i}"
    style="flex:${s.bars} 1 0" title="${s.name} · ${s.bars} bars · ${songFmt(s.startSec)}">
    <span>${s.name}</span><small>${songFmt(s.startSec)}</small></button>`).join("");
 box.querySelectorAll(".songSec").forEach(b=>b.onclick=()=>{
   const s=SONG.structure.sections[+b.dataset.sec];
   if(SONG.on){SONG.bar=s.startBar;SONG.beat=0;songStatus("<strong>"+s.name+"</strong> — you called it, Ghost jumped with you.");}
   else songStatus("<strong>"+s.name+"</strong> starts at "+songFmt(s.startSec)+" ("+s.bars+" bars). Start the song and play over it.");
   songRenderTimeline();});
}
function songBuild(){
 SONG.baseBpm=G.bpm;SONG.bpm=G.bpm;
 SONG.structure=songBuildStructure(G.bpm,+($("#songLength")?$("#songLength").value:180),
   $("#songTemplate")?$("#songTemplate").value:"pop");
 songRenderTimeline();
 return SONG.structure;
}
function songChordForBar(bar,section){
 if(SONG.chordOverride)return SONG.chordOverride;
 const prog=G.prog;
 const offset=section&&/Bridge/.test(section.name)?2:0;
 const name=prog[(bar+offset)%prog.length];
 const c=CHORDS[name];
 return{name,rootPc:c?gfPc(c.root):0,root:c?c.root:45,minor:/m(?!aj)/.test(name)};
}
function songNote(who,type,midi,vel,kind){
 const t=performance.now()-SONG.startedAt;
 SONG.notes.push({who,type,midi,vel,kind:kind||null,t:Math.round(t),
   bar:SONG.bar,section:SONG.structure?songSectionAt(SONG.structure,SONG.bar)?.name:null});
}
function songPlayBeat(){
 if(!SONG.on)return;
 const structure=SONG.structure;
 const section=songSectionAt(structure,SONG.bar);
 if(!section){songFinish();return;}
 SONG.sectionIdx=structure.sections.indexOf(section);
 const beatSec=60/SONG.bpm;
 const chord=songChordForBar(SONG.bar,section);
 const recent=SONG.notes.filter(n=>n.who==="ac"&&performance.now()-SONG.startedAt-n.t<4000).length;
 const duck=performance.now()<SONG.duckUntil?.45:1;
 const lvl=SONG.level*songDuckLevel(recent,section.energy)*duck;
 const trap=genreName.includes("Rap")||genreName.includes("EDM");
 const b=SONG.beat;
 /* drums */
 if(section.energy>.35){
   if(b===0||(trap&&b===2))setTimeout(()=>{drum(trap?"808":"kick",.85*lvl+.15,{noRecord:true,noGhost:true});
     songNote("ghost","drum",36,.8,trap?"808":"kick");},0);
   if(b===1||b===3)setTimeout(()=>{drum("snare",.7*lvl+.1,{noRecord:true,noGhost:true});
     songNote("ghost","drum",38,.7,"snare");},0);
   for(let h=0;h<2;h++)setTimeout(()=>{drum("hat",(.3+h*.18)*lvl+.06,{noRecord:true,noGhost:true});
     songNote("ghost","drum",42,.35,"hat");},h*beatSec*500);
   if(section.energy>.85&&b===0&&SONG.bar===section.startBar)
     setTimeout(()=>drum("crash",.4*lvl,{noRecord:true,noGhost:true}),0);
 }
 /* bass: root on 1, fifth / and-of-3 as energy rises */
 if(b===0){pluck(chord.root-12,.75*lvl+.1,{bass:true,noRecord:true,noGhost:true});
   songNote("ghost","bass",chord.root-12,.75);}
 if(b===2&&section.energy>.5){pluck(chord.root-5,.55*lvl,{bass:true,noRecord:true,noGhost:true});
   songNote("ghost","bass",chord.root-5,.55);}
 /* chords / arp: sparse in verse, full in chorus */
 const tones=gfChordTones(chord).slice(0,section.energy>.8?5:4)
   .map(pc=>{let m=60+pc;if(m<57)m+=12;return m;});
 if(b===0){tones.slice(0,3).forEach((m,i)=>setTimeout(()=>{
   pluck(m,.34*lvl+.05,{noRecord:true,noGhost:true});songNote("ghost","guitar",m,.4);},i*45));}
 if(section.energy>.55&&(b===1||b===3)){
   const m=tones[(SONG.bar+b)%tones.length]+12;
   pluck(m,.4*lvl,{noRecord:true,noGhost:true});songNote("ghost","guitar",m,.45);}
 /* fill silence with HIS motif only — never a takeover solo */
 const silentFor=performance.now()-SONG.lastUserAt;
 if(b===0&&SONG.motifCaptured&&silentFor>beatSec*8000&&section.energy>.45&&SONG.bar%2===0){
   SONG.motif.slice(0,6).forEach((m,i)=>setTimeout(()=>{
     pluck(m,.42*lvl,{noRecord:true,noGhost:true});songNote("ghost","guitar",m,.45);},
     i*beatSec*500));
   songStatus("<strong>"+section.name+"</strong> · "+chord.name+" — space opened, Ghost echoes your motif back, soft.");
 }else if(b===0){
   songStatus("<strong>"+section.name+"</strong> · "+chord.name+" · bar "+(SONG.bar+1)+"/"+structure.totalBars+
     " · "+songFmt(SONG.bar*structure.barSec)+" / "+songFmt(structure.durationSec)+
     " · tempo "+Math.round(SONG.bpm)+" (following you) · your notes "+SONG.userNotes+" · covers "+SONG.covers);
   songRenderTimeline();
 }
 SONG.beat++;
 if(SONG.beat>=4){SONG.beat=0;SONG.bar++;SONG.chordOverride=null;}
 SONG.timer=setTimeout(songPlayBeat,beatSec*1000);
}
function songStart(){
 audio();songBuild();
 SONG.on=true;SONG.bar=0;SONG.beat=0;SONG.notes=[];SONG.userNotes=0;SONG.covers=0;
 SONG.clashPcs={};SONG.adoptedPcs=new Set();SONG.iois=[];SONG.motif=[];
 SONG.motifCaptured=false;SONG.startedAt=performance.now();SONG.lastUserAt=performance.now();
 SONG.blob=null;
 const btn=$("#songStart");if(btn)btn.textContent="Stop Song";
 if(SONG.record){
   try{const dest=AC.createMediaStreamDestination();analyser.connect(dest);
     SONG.recorder=new MediaRecorder(dest.stream);SONG.chunks=[];
     SONG.recorder.ondataavailable=e=>SONG.chunks.push(e.data);
     SONG.recorder.onstop=()=>{SONG.blob=new Blob(SONG.chunks,
       {type:SONG.recorder.mimeType||"audio/webm"});};
     SONG.recorder.start();
   }catch(e){SONG.recorder=null;}
 }
 ghostSay("song mode. you lead, I follow. mess up — I got you covered, it's still your song.");
 songPlayBeat();
}
function songFinish(){
 SONG.on=false;clearTimeout(SONG.timer);
 const btn=$("#songStart");if(btn)btn.textContent="Start Song";
 if(SONG.recorder&&SONG.recorder.state==="recording")SONG.recorder.stop();
 songRenderTimeline();
 songStatus("<strong>Song complete.</strong> "+SONG.userNotes+" notes from you, "+
   SONG.notes.filter(n=>n.who==="ghost").length+" from Ghost, "+SONG.covers+
   " mistakes covered. Export the full song or save it — it's yours.");
 ghostSay("that's a whole song. YOUR song. export it before you forget how good that felt");
}
function songUserNote(midi,source){
 if(!SONG.on)return;
 const now=performance.now();
 /* group strum bursts: evaluate once per burst */
 SONG.pending=(SONG.pending||[]);SONG.pending.push(midi);
 clearTimeout(SONG.pendingTimer);
 SONG.pendingTimer=setTimeout(()=>{
   const burst=[...new Set(SONG.pending.splice(0))].sort((a,b)=>a-b);
   const melody=burst[burst.length-1];
   SONG.userNotes++;
   SONG.lastUserAt=now;
   if(SONG.lastOnset)SONG.iois.push(now-SONG.lastOnset);
   SONG.lastOnset=now;
   if(SONG.iois.length>16)SONG.iois.shift();
   SONG.bpm=songTempoFollow(SONG.bpm,SONG.baseBpm,SONG.iois);
   /* soft-quantized copy for the record; original timing kept */
   const grid=60000/SONG.bpm/2;
   const q=songQuantizeSoft(now-SONG.startedAt,grid,SONG.cover==="strong"?.8:SONG.cover==="gentle"?.45:0);
   SONG.notes.push({who:"ac",type:"guitar",midi:melody,vel:.85,t:q.t,rawT:Math.round(now-SONG.startedAt),
     movedMs:q.movedMs,bar:SONG.bar,chordNotes:burst});
   /* capture his motif from the first chorus/hook (or first 6 notes) */
   const section=songSectionAt(SONG.structure,SONG.bar);
   if(!SONG.motifCaptured){
     SONG.motif.push(melody);
     if(SONG.motif.length>=6&&(section&&/Chorus|Hook/.test(section.name)||SONG.bar>8))
       SONG.motifCaptured=true;
   }
   /* his chord wins next bar */
   if(burst.length>=3&&typeof detectChord==="function"){
     const name=detectChord();
     if(name&&CHORDS[name])SONG.chordOverride={name,rootPc:gfPc(CHORDS[name].root),
       root:CHORDS[name].root,minor:/m(?!aj)/.test(name)};
   }
   /* mistake cover */
   if(SONG.cover==="off")return;
   const chord=songChordForBar(SONG.bar,section);
   const scalePcs=[...new Set([...G.scale.map(gfPc),...SONG.adoptedPcs])];
   const verdict=songCoverNote(melody,scalePcs,chord);
   if(verdict.kind==="clash"){
     const pc=gfPc(melody);
     SONG.clashPcs[pc]=(SONG.clashPcs[pc]||0)+1;
     if(SONG.clashPcs[pc]>=3&&!SONG.adoptedPcs.has(pc)){
       SONG.adoptedPcs.add(pc);
       songStatus("<strong>Your note wins.</strong> You keep choosing "+NAMES[pc]+
         ", so Ghost bent the key around you. That's not a mistake anymore — that's your sound.");
       ghostSay(NAMES[pc]+" is yours now. key updated. I follow you, remember?");
       return;
     }
     SONG.covers++;SONG.duckUntil=performance.now()+900;
     const strength=SONG.cover==="strong"?.55:.38;
     if(verdict.cover!==null)setTimeout(()=>{
       pluck(verdict.cover,strength*SONG.level,{noRecord:true,noGhost:true});
       songNote("ghost","guitar",verdict.cover,strength);},60);
     if(verdict.resolve!==null)setTimeout(()=>{
       pluck(verdict.resolve,strength*.8*SONG.level,{noRecord:true,noGhost:true});
       songNote("ghost","guitar",verdict.resolve,strength*.8);},
       60000/SONG.bpm/2);
     songStatus("<strong>Covered.</strong> "+nname(melody)+" over "+chord.name+" — "+verdict.msg+
       ". Keep playing, don't stop for it.");
   }
 },95);
}
const _songGFO=ghostFutureObserve;
ghostFutureObserve=function(midi,source){_songGFO(midi,source);songUserNote(midi,source);};
function songExport(){
 if(SONG.blob){
   const a=document.createElement("a");a.href=URL.createObjectURL(SONG.blob);
   a.download="ac-ghost-song.webm";a.click();
   songStatus("<strong>Exported</strong> the full recorded song (webm). Your playing + Ghost accompaniment, start to finish.");
   return;
 }
 if(!SONG.notes.length){songStatus("Play a song first — then Export gives you the whole thing.");return;}
 /* fallback: replay the note record while capturing the master bus */
 audio();
 try{const dest=AC.createMediaStreamDestination();analyser.connect(dest);
   const rec=new MediaRecorder(dest.stream),chunks=[];
   rec.ondataavailable=e=>chunks.push(e.data);
   rec.onstop=()=>{const blob=new Blob(chunks,{type:rec.mimeType||"audio/webm"});
     const a=document.createElement("a");a.href=URL.createObjectURL(blob);
     a.download="ac-ghost-song.webm";a.click();
     songStatus("<strong>Exported</strong> full song playback (webm). Note: live mic audio itself is only captured when Record song is on during the performance.");};
   rec.start();
   const notes=SONG.notes.slice().sort((a,b)=>a.t-b.t);
   notes.forEach(n=>setTimeout(()=>{
     if(n.type==="drum")drum(n.kind||"kick",n.vel,{noRecord:true,noGhost:true});
     else pluck(n.midi,n.vel,{bass:n.type==="bass",noRecord:true,noGhost:true});
   },n.t));
   const end=notes.length?notes[notes.length-1].t+2500:1000;
   songStatus("<strong>Rendering export…</strong> playing the full song back ("+songFmt(end/1000)+"). Don't tap instruments.");
   setTimeout(()=>{try{rec.stop();}catch(e){}},end);
 }catch(e){songStatus("Export not supported in this browser.");}
}
function songSave(){
 if(!SONG.notes.length){songStatus("Nothing to save yet — start a song and play.");return;}
 const list=JSON.parse(localStorage.getItem("mfv-demos")||"[]");
 list.push({name:"Ghost Song "+(list.length+1),genre:genreName,at:Date.now(),
   notes:SONG.notes.map(n=>({type:n.type,midi:n.midi,vel:n.vel,kind:n.kind,t:n.t,who:n.who}))});
 localStorage.setItem("mfv-demos",JSON.stringify(list));
 if(typeof loadDemos==="function")loadDemos();
 songStatus("<strong>Saved</strong> to your demos in Studio — your notes and Ghost's, tagged who played what.");
}
(function initSongMode(){
 const start=$("#songStart");if(!start)return;
 songBuild();
 start.onclick=()=>{SONG.on?songFinish():songStart();};
 const exp=$("#songExport");if(exp)exp.onclick=songExport;
 const save=$("#songSave");if(save)save.onclick=songSave;
 const tpl=$("#songTemplate");if(tpl)tpl.onchange=()=>{if(!SONG.on)songBuild();};
 const len=$("#songLength");if(len)len.onchange=()=>{if(!SONG.on)songBuild();};
 const cover=$("#songCover");if(cover)cover.onchange=()=>{SONG.cover=cover.value;};
 const rec=$("#songRecordToggle");
 if(rec)rec.onclick=()=>{SONG.record=!SONG.record;
   rec.textContent="Record song: "+(SONG.record?"on":"off");
   rec.classList.toggle("sel",SONG.record);};
 const lvl=$("#songLevel");
 if(lvl)lvl.oninput=()=>{SONG.level=lvl.value/100;$("#songLevelVal").textContent=lvl.value;};
 const genreSel=$("#genre");
 if(genreSel)genreSel.addEventListener("change",()=>setTimeout(()=>{if(!SONG.on)songBuild();},80));
 if(typeof KB!=="undefined"){
  KB.push(
  ["App","Song Mode: whole song with Ghost","Song Mode builds a full structure — intro, verse, pre-chorus, chorus, bridge, final chorus, outro — scaled to about 3 minutes at your genre tempo (bar = 240/BPM seconds). You lead on any instrument or mic; Ghost plays drums, bass, chords and arps underneath, fuller in choruses, sparse in verses. Tap a section to jump there.","song mode whole song structure verse chorus bridge 3 minutes"],
  ["App","Mistake cover: Ghost has your back","If a note clashes, Ghost never changes or mutes your note. She harmonizes underneath with a consonant chord tone, resolves by step on the next beat, and ducks the band for a breath so it sounds intentional. Keep choosing that note and she bends the key around you — your choice wins. Cover strength is yours to set, including off.","mistake cover wrong note harmonize recover ghost"],
  ["App","How Ghost follows your tempo and chords","Ghost estimates your tempo from your note timing, smooths it, and clamps it within 8 percent of the genre tempo so the band eases toward you without jerking — the phone version of score-following accompaniment research. Play a different chord and the next bar follows your chord. Play busy and Ghost ducks; leave space and she echoes your own motif, never a takeover solo.","tempo following score following accompaniment follows lead ducking"],
  ["App","Record and export the full song","With Record song on, the whole performance — your playing plus Ghost — is captured from the master bus and Export downloads it as webm audio. Save song stores the note record (tagged who played what) in Studio demos. Live mic voice is in the export only when Record was on during the take.","record export full song download save webm"],
  ["Songwriting","Song structure that carries 3 minutes","Sections in 4/8/16-bar groups: intro sets mood (4-8 bars), verse tells the story sparse, pre-chorus ramps, chorus is fullest and arrives early, bridge contrasts once, final chorus doubles, outro says goodbye. Contrast is the arrangement: strip the verse so the chorus can lift.","song structure intro verse chorus bridge outro bars form"],
  ["Theory","Passing tones and chromatic approach","A note outside the key that steps into a chord tone sounds like intention, not error — jazz and soul live on chromatic approach notes. Land on chord tones on strong beats and almost any path between them can work. That is exactly how Ghost covers: harmonize, then resolve by step.","passing tone chromatic approach resolve chord tone"],
  ["Theory","Borrowed chords and modal interchange","Borrowing a chord from the parallel minor (iv or bVI in a major key) adds instant melancholy. If you keep playing a note outside the key, you may be implying a borrowed chord — good accompanists reinterpret instead of correcting. Ghost does this when you insist on a note.","borrowed chord modal interchange parallel minor reinterpret"]);
  if(typeof drawKB==="function")drawKB();
 }
})();

/* Deep knowledge expansion: music theory / mixing / mastering.
   Original summaries written for this app; no copied text. */
(function(){
 if(typeof KB==="undefined")return;
 KB.push(
 /* ---- Theory deep ---- */
 ["Theory","Voice leading: smooth chord movement","Move each note of a chord the smallest distance to the next chord. Common tones stay, other voices step. Smooth voice leading is why Rhodes progressions in soul feel like melting instead of jumping. On guitar, find voicings where one finger moves at a time.","voice leading smooth chords common tone step"],
 ["Theory","Tritone substitution","Replace a dominant 7 chord with the dominant 7 a tritone away: G7 becomes Db7. They share the same guide tones (3rd and 7th swap), so resolution still works but the bass walks chromatically. Instant jazz/soul sophistication in a ii-V-I.","tritone substitution dominant jazz guide tones"],
 ["Theory","Secondary dominants","Borrow the V chord of any chord you are heading to. Going to Am? Play E7 first, even in C major. Secondary dominants create temporary gravity toward their target and make simple progressions feel like a journey.","secondary dominant borrowed gravity progression"],
 ["Theory","Cadences: how phrases end","Perfect cadence V-I is a full stop. Plagal IV-I is the amen. Interrupted V-vi is the plot twist. Half cadence ending on V is a question mark. Melodies and chords cadence together; strong songs plan their endings.","cadence perfect plagal interrupted half resolution"],
 ["Theory","Melodic contour and phrasing","Great melodies arc: climb, peak, descend, rest. Repeat a rhythm with new notes, or notes with new rhythm, to stay memorable without monotony. Leave breath gaps — phrases are sentences, and rests are punctuation.","melody contour phrasing arc repetition rest"],
 ["Theory","Rhythm: subdivision and syncopation","Feel 16ths inside every beat even when playing quarters. Syncopation accents the off-beats (the ands and the e/a of 16ths). Funk and neo-soul live between the grid lines; quantize too hard and the pocket dies.","rhythm subdivision syncopation pocket groove 16ths"],
 ["Theory","Polyrhythm and odd groupings","Three against two, or accents grouped 3+3+2 in 4/4, creates forward lean without changing tempo. Math rock and emo use odd meters like 7/8 counted as 4+3. Start by clapping the grouping over a steady kick.","polyrhythm odd meter grouping math rock 7/8"],
 ["Theory","Harmony: tension and release","Dominant chords, suspensions and extensions build tension; tonic chords and stepwise resolution release it. A sus4 hanging over the barline into the 3rd is one of the prettiest small dramas in pop and emo.","tension release suspension sus4 dominant"],
 ["Theory","Bass line theory","Bass owns roots on strong beats, then walks with fifths, octaves, chromatic approaches and scale steps into the next root. Approach notes a semitone below the target make changes feel inevitable. In soul, the bass is a second melody.","bass line walking approach root fifth"],
 ["Theory","Countermelody and harmony singing","A countermelody answers the lead in its gaps, usually simpler and lower. Harmony a third above or sixth below follows the scale, not fixed intervals. Ghost harmonizes this way: in-key, never copying.","countermelody harmony third sixth backing vocal"],
 ["Theory","Key change and modulation tricks","Direct lift up a semitone or whole step for a final chorus is pop drama. Pivot chords shared by both keys make smooth modulations. Relative major/minor shifts change mood without changing notes.","modulation key change lift pivot relative"],
 ["Theory","Ear training: intervals in songs","Anchor intervals to melodies you know: perfect fourth is the start of many anthems, major sixth is warm and open, minor seventh is bluesy. Sing scale degrees against a drone root; relative pitch beats perfect pitch for working musicians.","ear training intervals scale degrees drone relative pitch"],
 /* ---- Mixing deep ---- */
 ["Mixing","Reference tracks: how pros actually mix","Pick a finished song in your genre, level-match it to your mix, and A/B every few minutes. Check low end, vocal level and brightness against it. References stop ear fatigue from lying to you. The Mastering panel here has reference presets for exactly this.","reference track AB level match mix compare"],
 ["Mixing","Subtractive EQ workflow","High-pass everything that is not kick or bass. Find mud with a narrow boost sweep, then cut it wide and shallow. Cut competing frequencies on the backing, not the lead. Small cuts in many places beat one huge boost.","subtractive eq high pass mud sweep cut"],
 ["Mixing","Compression attack and release deep","Fast attack (under 1 ms) tames transients but can dull punch; slow attack (10-30 ms) lets the hit through then controls sustain. Release timed to the tempo breathes with the groove; too fast distorts bass, too slow pumps. Watch gain reduction dance, aim 2-4 dB on most sources.","compression attack release transient punch gain reduction"],
 ["Mixing","Parallel compression (New York)","Blend a heavily compressed copy under the dry signal. You keep transients and add body, weight and room. Classic on drums and vocals. If your DAW lacks a mix knob, duplicate the track or use a send.","parallel compression new york blend drums vocal"],
 ["Mixing","De-essing and vocal harshness","Sibilance lives around 5-9 kHz. A de-esser is a compressor listening only there, ducking esses without dulling the whole vocal. Record slightly off-axis and back off the mic to need less of it.","deesser sibilance harsh vocal ess"],
 ["Mixing","Reverb types and when","Room glues, plate flatters vocals and snare, hall is cinematic, spring is surf/dub character, chamber is vintage soul. Pre-delay keeps the source in front. Tempo-time the decay so the tail ends before the next phrase.","reverb plate hall room spring pre-delay decay"],
 ["Mixing","Delay as arrangement","Dotted-eighth delay is the emo/pop guitar signature. Slapback (80-140 ms) is rockabilly and intimate vocal. Ping-pong widens. Filter repeats dark and duck them under the dry signal so echoes fill gaps, not fight lines.","delay dotted eighth slapback ping pong echo"],
 ["Mixing","Stereo imaging and mono compatibility","Pan by importance: kick, bass, lead vocal center; doubles and pads wide. Mid-side EQ can brighten sides without harshing the center. Always mono-check: phone speakers and clubs are often effectively mono.","stereo width mono compatibility panning mid side"],
 ["Mixing","Low end management","Kick and bass share one sub region. Decide who owns below 60 Hz, sidechain or arrange around hits, high-pass synths and guitars, and check on small speakers where only harmonics of bass survive — saturation helps bass translate.","low end bass kick sub sidechain translate"],
 ["Mixing","Vocal chain order","Corrective EQ and de-ess first, compression for level, saturation for presence, then time effects on sends. Tuning before heavy compression sounds more natural. Automation rides on top of everything. The vocal chain presets in Live follow this order.","vocal chain order eq compression tuning automation"],
 ["Mixing","Drum mixing deep","Phase-check multi-mic kits. Parallel crush for weight, transient shaping for snap, room reverb for size, saturation for glue. Sample layering: one sample for attack, one for body. Ghost notes and velocity variation sell realism more than volume.","drum mixing phase parallel transient layering snare kick"],
 ["Mixing","Mix bus processing","Glue compression at 1-2 dB gain reduction, gentle saturation, tiny EQ tilts. Mix into it from early on so balances account for it. If the mix falls apart with bus processing bypassed, the mix itself is not done.","mix bus glue compression saturation master chain"],
 ["Mixing","Gain staging and headroom deep","Record peaks near -12 dBFS, keep plugin inputs in their sweet spot, leave 3-6 dB headroom before mastering. Headroom is not wasted volume; it is where transients live. Loudness comes at the end, once.","gain staging headroom peaks clipping levels"],
 ["Mixing","Ear fatigue and monitoring","Mix at conversation level, take breaks every 30-45 minutes, check on phone, car and earbuds. Loud monitoring flatters bass and treble and ruins decisions. Fresh ears in the morning are a real mixing tool.","ear fatigue monitoring volume breaks translation"],
 /* ---- Mastering deep ---- */
 ["Mastering","LUFS, true peak and streaming loudness","Integrated LUFS measures perceived loudness over the whole song; true peak catches inter-sample overs. Streaming normalizes near -14 LUFS, so masters far louder just get turned down with less punch. Aim musical, peaks under -1 dBTP.","lufs true peak streaming loudness normalization"],
 ["Mastering","Limiter deep: ceiling and release","Ceiling is the absolute peak cap, usually -1 dBTP for streaming. Release too fast distorts bass, too slow pumps. If limiting more than 3-4 dB, fix the mix balance instead. Compare level-matched bypass constantly.","limiter ceiling release true peak loudness"],
 ["Mastering","Master EQ: broad strokes only","Half-dB shelves and wide bells. Brightness above 10 kHz, warmth in low mids, sub control below 40 Hz. Mastering EQ fixes tilt, not individual instruments — that is mixing's job.","master eq shelf tilt brightness warmth"],
 ["Mastering","Stereo width in mastering","Mid-side processing can widen sides or tighten sub to mono. Excess width collapses in mono and sounds phasey. Keep low frequencies centered for power and vinyl/streaming safety.","mastering stereo width mid side mono sub"],
 ["Mastering","Sequencing and album flow","Song order, gaps, fades and relative loudness between tracks are mastering too. A quiet song after a loud one needs intentional level, not matched LUFS. Singles still benefit from clean starts, ends and metadata.","sequencing album flow gaps fades track order"],
 ["Mastering","Export formats that matter","WAV 24-bit for distribution and archiving, MP3/AAC for sharing, webm from this app for quick takes. Never master from an MP3 if the WAV exists. Keep an unmastered mix export for future remasters.","export wav mp3 format archive distribution"],
 /* ---- Music / songwriting deep ---- */
 ["Songwriting","Topline writing over a loop","Hum nonsense syllables over the chord loop until a contour sticks, then fit words to its rhythm. Record every hum; the throwaway take often holds the hook. Melody first, lyrics second, for most pop and soul.","topline melody loop hum hook writing"],
 ["Songwriting","Chorus lift techniques","Raise melody register, open vowels, add layers and harmony, simplify rhythm, change chord rhythm. The chorus should feel like arrival even before lyrics land. Strip the pre-chorus to make the lift bigger.","chorus lift register layers hook arrangement"],
 ["Songwriting","Bridge writing","New chords, new melody angle, stripped or doubled energy, then rebuild into final chorus. Borrowed chords and relative minor work beautifully here. A bridge that could be deleted without loss should be rewritten or cut.","bridge contrast borrowed chords final chorus"],
 ["Genres","Steve Lacy / bedroom soul anatomy","Warm guitar or Rhodes 9th chords, swung live-feeling drums behind the beat, melodic round bass, close dry vocal with harmony stacks, tape warmth and space. Imperfection kept on purpose. Genre world Soul/R&B here is tuned for it.","steve lacy bedroom soul rhodes swing harmony"],
 ["Genres","Midwest emo / math rock anatomy","Clean twinkle guitar, open-string drones, hammer-ons, add9 chords, odd meters, tapped riffs, emotional dynamics from whisper to shout. FACGCE tuning plus delay and chorus in this app gets close fast.","midwest emo math rock twinkle tapping odd meter"],
 ["Recording","Comping, tuning and timing ethics","Comp best phrases, tune transparently, nudge timing only where feel breaks. Over-editing erases the human push and pull listeners connect with. Ghost covers mistakes live the same way: support, never erase.","comping tuning timing editing human feel"]);
 if(typeof drawKB==="function")drawKB();
})();

/* ================================================================
   GHOST ORB — no pixels, no cartoon. A smooth living orb whose
   shape and color are a fingerprint of THIS song: seeded by genre,
   key, and the actual notes Ac plays, so every song grows a unique
   orb that morphs as the music changes. Canvas gradients at device
   pixel ratio (crisp, never pixelated), audio-reactive from the
   master analyser, harmonizes/sings with a glowing ring + inner
   opening. Hideable/mutable exactly as before.
   ================================================================ */
/* ORB-LOGIC-START */
function orbHash(str){let h=2166136261;for(let i=0;i<str.length;i++){
  h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function orbRng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;
  let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;
  return((t^t>>>14)>>>0)/4294967296;};}
function orbFingerprint(seedStr,rootPc){
 const seed=orbHash(seedStr),rng=orbRng(seed);
 const lobes=3+Math.floor(rng()*4); /* 3-6 lobes */
 const harmonics=[];
 for(let i=0;i<4;i++)harmonics.push({
   freq:2+i+Math.floor(rng()*3),amp:.02+rng()*.065,phase:rng()*Math.PI*2,
   speed:.25+rng()*.8});
 /* key color: circle of fifths -> hue, so key changes recolor her */
 const fifths=((rootPc*7)%12);
 const hue=(38+fifths*30+rng()*24)%360;
 return{seed,code:seed.toString(16).toUpperCase().padStart(8,"0").slice(0,4),
   lobes,harmonics,hue,hue2:(hue+50+rng()*70)%360,
   particles:14+Math.floor(rng()*18),swirl:.6+rng()*1.4,
   core:.34+rng()*.14,ringTilt:rng()*Math.PI};}
function orbRadiusAt(fp,angle,time,energy){
 let r=1;
 for(const h of fp.harmonics)
   r+=h.amp*(0.6+energy)*Math.sin(h.freq*angle+h.phase+time*h.speed);
 r+=.035*Math.sin(fp.lobes*angle-time*.7)*(0.5+energy);
 return r;
}
/* ORB-LOGIC-END */

const ORB={fp:null,targetFp:null,energy:0,sing:0,coverFlash:0,lastNote:69,
 seedNotes:[],raf:null,lastFrame:0,reduced:false};
try{ORB.reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;}catch(e){}
function orbSeedString(){
 const hist=(typeof GF!=="undefined"?GF.history:[]).slice(-24).join(",");
 const songNotes=(typeof SONG!=="undefined"?SONG.notes.filter(n=>n.who==="ac").slice(-24)
   .map(n=>n.midi).join(","):"");
 return genreName+"|"+(G.prog[0]||"")+"|"+hist+"|"+songNotes;
}
function orbRefreshFingerprint(){
 const rootPc=CHORDS[G.prog[0]]?gfPc(CHORDS[G.prog[0]].root):4;
 ORB.targetFp=orbFingerprint(orbSeedString(),rootPc);
 if(!ORB.fp)ORB.fp=ORB.targetFp;
 const label=$("#ghostOrbLabel");
 if(label)label.textContent="Ghost · "+(G.prog[0]||"")+" · #"+ORB.targetFp.code;
}
function orbDraw(now){
 ORB.raf=requestAnimationFrame(orbDraw);
 const canvas=$("#ghostOrb");if(!canvas)return;
 const ghostEl=$("#ghost");
 if(document.hidden||(ghostEl&&ghostEl.classList.contains("hidden")))return;
 if(now-ORB.lastFrame<33)return; /* ~30fps, kind to battery */
 ORB.lastFrame=now;
 const dpr=Math.min(3,window.devicePixelRatio||1);
 const size=132;
 if(canvas.width!==size*dpr){canvas.width=size*dpr;canvas.height=size*dpr;
   canvas.style.width=size+"px";canvas.style.height=size+"px";}
 const ctx=canvas.getContext("2d");
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,size,size);
 /* audio reactivity from master analyser */
 let level=0,centroid=.4;
 if(typeof analyser!=="undefined"&&analyser&&typeof AC!=="undefined"&&AC){
   const data=new Uint8Array(analyser.frequencyBinCount);
   analyser.getByteFrequencyData(data);
   let sum=0,wsum=0;
   for(let i=0;i<data.length;i+=4){sum+=data[i];wsum+=data[i]*i;}
   level=Math.min(1,(sum/(data.length/4))/150);
   centroid=sum?Math.min(1,(wsum/sum)/(data.length*.45)):.4;
 }
 ORB.energy+=(level-ORB.energy)*.18;
 ORB.sing*=.94;ORB.coverFlash*=.92;
 /* morph fingerprint smoothly toward target (song evolving) */
 if(ORB.targetFp&&ORB.fp!==ORB.targetFp){
   const a=ORB.fp,b=ORB.targetFp;
   a.hue+=(b.hue-a.hue)*.02;a.hue2+=(b.hue2-a.hue2)*.02;
   a.harmonics.forEach((h,i)=>{const t=b.harmonics[i];if(t){
     h.amp+=(t.amp-h.amp)*.02;h.phase+=(t.phase-h.phase)*.01;}});
   if(Math.abs(a.hue-b.hue)<.5)ORB.fp=b;
 }
 const fp=ORB.fp;if(!fp)return;
 const t=ORB.reduced?0:now/1000;
 const cx=size/2,cy=size/2-4+Math.sin(t*1.1)*3;
 const expr=(typeof SOUL!=="undefined"&&SOUL.expr)||{hueShift:0,particleSpeed:1,morph:1,breathe:1,glow:1,squash:1};
 const breathe=1+Math.sin(t*1.6*expr.breathe)*.025;
 const baseR=size*.30*breathe*(1+ORB.energy*.16+ORB.sing*.10);
 const hue=fp.hue+centroid*36+ORB.coverFlash*40+expr.hueShift;
 const hue2=fp.hue2+centroid*24;
 /* outer glow */
 let glow=ctx.createRadialGradient(cx,cy,baseR*.2,cx,cy,baseR*2.15);
 glow.addColorStop(0,`hsla(${hue},85%,68%,${Math.min(.95,(.34+ORB.energy*.3+ORB.sing*.25)*expr.glow)})`);
 glow.addColorStop(.55,`hsla(${hue2},80%,55%,.14)`);
 glow.addColorStop(1,"hsla(0,0%,0%,0)");
 ctx.fillStyle=glow;ctx.beginPath();ctx.arc(cx,cy,baseR*2.15,0,7);ctx.fill();
 /* orbiting particles (count/paths from fingerprint) */
 for(let i=0;i<fp.particles;i++){
   const ang=t*(.25+fp.swirl*.12)*expr.particleSpeed*(i%2?1:-1)+i*(Math.PI*2/fp.particles);
   const rr=baseR*(1.28+.16*Math.sin(t*1.3+i));
   const x=cx+Math.cos(ang)*rr,y=cy+Math.sin(ang)*rr*.82;
   const pr=1.1+((i*37)%10)/7+ORB.energy*1.6;
   const pg=ctx.createRadialGradient(x,y,0,x,y,pr*3);
   pg.addColorStop(0,`hsla(${(hue+i*9)%360},90%,78%,.85)`);
   pg.addColorStop(1,"hsla(0,0%,0%,0)");
   ctx.fillStyle=pg;ctx.beginPath();ctx.arc(x,y,pr*3,0,7);ctx.fill();
 }
 /* body: smooth morphing blob, layered gradients (no hard edges) */
 const blobPath=scale=>{
   ctx.beginPath();
   for(let i=0;i<=72;i++){
     const ang=i/72*Math.PI*2;
     const r=baseR*scale*orbRadiusAt(fp,ang,t,(ORB.energy+ORB.sing*.6)*expr.morph);
     const x=cx+Math.cos(ang)*r,y=cy+Math.sin(ang)*r*.96*expr.squash;
     i?ctx.lineTo(x,y):ctx.moveTo(x,y);
   }
   ctx.closePath();};
 blobPath(1.06);
 let rim=ctx.createRadialGradient(cx-baseR*.35,cy-baseR*.4,baseR*.1,cx,cy,baseR*1.25);
 rim.addColorStop(0,`hsla(${hue},90%,82%,.95)`);
 rim.addColorStop(.45,`hsla(${hue},82%,62%,.88)`);
 rim.addColorStop(.8,`hsla(${hue2},78%,44%,.92)`);
 rim.addColorStop(1,`hsla(${hue2},85%,30%,.96)`);
 ctx.fillStyle=rim;ctx.fill();
 /* inner swirl currents */
 ctx.save();blobPath(.98);ctx.clip();
 for(let i=0;i<3;i++){
   ctx.beginPath();
   const off=t*(.35+i*.17)*(i%2?-1:1)+i*2.1;
   for(let s=0;s<=40;s++){
     const ang=s/40*Math.PI*2;
     const rr=baseR*(.28+i*.2+.09*Math.sin(ang*3+off));
     const x=cx+Math.cos(ang+off*.4)*rr,y=cy+Math.sin(ang+off*.4)*rr*.9;
     s?ctx.lineTo(x,y):ctx.moveTo(x,y);
   }
   ctx.strokeStyle=`hsla(${(hue2+i*36)%360},92%,${72+i*5}%,${.20+ORB.energy*.22})`;
   ctx.lineWidth=5-i;ctx.lineCap="round";ctx.stroke();
 }
 /* bright core */
 const core=ctx.createRadialGradient(cx-baseR*.18,cy-baseR*.22,0,cx,cy,baseR*fp.core*2);
 core.addColorStop(0,`hsla(${hue},100%,92%,${.85+ORB.sing*.15})`);
 core.addColorStop(.5,`hsla(${hue},95%,74%,.38)`);
 core.addColorStop(1,"hsla(0,0%,0%,0)");
 ctx.fillStyle=core;ctx.beginPath();ctx.arc(cx,cy,baseR*fp.core*2,0,7);ctx.fill();
 /* singing opening: soft inner ellipse that opens with her harmony */
 if(ORB.sing>.04){
   const ow=baseR*.30,oh=baseR*.30*ORB.sing;
   const og=ctx.createRadialGradient(cx,cy+baseR*.18,0,cx,cy+baseR*.18,ow);
   og.addColorStop(0,`hsla(${hue2},90%,26%,${.55*ORB.sing})`);
   og.addColorStop(1,"hsla(0,0%,0%,0)");
   ctx.fillStyle=og;ctx.beginPath();
   ctx.ellipse(cx,cy+baseR*.18,ow,Math.max(1.5,oh),0,0,7);ctx.fill();
 }
 ctx.restore();
 /* harmony ring when she sings / covers */
 const ringA=Math.max(ORB.sing,ORB.coverFlash);
 if(ringA>.04){
   ctx.save();ctx.translate(cx,cy);ctx.rotate(fp.ringTilt+t*.25);
   ctx.beginPath();ctx.ellipse(0,0,baseR*1.34,baseR*.42,0,0,7);
   ctx.strokeStyle=`hsla(${hue},95%,78%,${.65*ringA})`;
   ctx.lineWidth=2.2;ctx.stroke();ctx.restore();
 }
 /* specular highlight */
 const spec=ctx.createRadialGradient(cx-baseR*.38,cy-baseR*.46,0,cx-baseR*.38,cy-baseR*.46,baseR*.55);
 spec.addColorStop(0,"rgba(255,255,255,.75)");spec.addColorStop(1,"rgba(255,255,255,0)");
 ctx.fillStyle=spec;ctx.beginPath();ctx.arc(cx-baseR*.38,cy-baseR*.46,baseR*.55,0,7);ctx.fill();
}
/* singing = orb pulse/ring (replaces the old SVG mouth) */
ghostSing=function(midi){
 ORB.sing=1;ORB.lastNote=midi;
 if(typeof singVisual==="function")singVisual(midi,"Ghost",.8,700);
};
/* every note Ac plays reshapes her a little; genre/key recolor her */
const _orbGFO=ghostFutureObserve;
ghostFutureObserve=function(midi,source){
 _orbGFO(midi,source);
 ORB.lastNote=midi;ORB.energy=Math.min(1,ORB.energy+.25);
 orbRefreshFingerprint();
};
(function initOrb(){
 orbRefreshFingerprint();
 const canvas=$("#ghostOrb");
 if(canvas){
   canvas.style.pointerEvents="auto";canvas.style.cursor="pointer";
   canvas.title="Ghost orb — tap to hear the future";
   canvas.addEventListener("click",()=>{
     ORB.sing=1;
     if(typeof GF!=="undefined"&&GF.paths.length&&typeof gfHearFuture==="function")gfHearFuture(true);
     else ghostSay("play something and watch me change shape — every song grows a different me");
   });
 }
 const genreSel=$("#genre");
 if(genreSel)genreSel.addEventListener("change",()=>setTimeout(orbRefreshFingerprint,90));
 /* mistake-cover flash: watch song status covers via SONG.covers */
 let lastCovers=0;
 setInterval(()=>{
   if(typeof SONG!=="undefined"&&SONG.covers>lastCovers){
     lastCovers=SONG.covers;ORB.coverFlash=1;ORB.sing=Math.max(ORB.sing,.7);}
 },400);
 ORB.raf=requestAnimationFrame(orbDraw);
 if(typeof KB!=="undefined"){
  KB.push(["App","Ghost orb: shape unique to your song",
   "Ghost is a smooth living orb, not a cartoon. Her shape and color are a fingerprint seeded by genre, key, and the notes you actually play — every song grows a different orb, and she morphs as the music changes. She pulses with the audio, rings when she harmonizes, flashes warm when she covers a mistake. Tap her to hear the ghost future. Mute and Hide still work.",
   "ghost orb shape color fingerprint unique song morph"]);
  if(typeof drawKB==="function")drawKB();
 }
})();

/* ================================================================
   GHOST SOUL — she is not a widget, she has a personality.
   Mood engine reads how Ac actually plays (note rate, repeats,
   in-key streaks, idle time, mistake covers, genre) and shifts
   between excited / chill / proud / sassy / comforting / curious.
   Mood drives orb expression (hue, particle speed, morph amount,
   breathing, glow, squash), coaching lines (original, tasteful,
   throttled, never repeating back-to-back), and harmony choices
   (sweet thirds when chill, bold fifths when excited, a cheeky
   chromatic approach when sassy, soft long tones when comforting).
   Memory persists on this phone only: name, sessions, total notes,
   favorite genre, preferences (sass / talk / harmony). Nameable.
   Mute/Hide unchanged; bubble + collapsed Soul panel never block
   playing (pointer-events none except the panel itself).
   ================================================================ */
/* SOUL-LOGIC-START */
const SOUL_EXPR={
 curious:   {hueShift:0,   particleSpeed:1,   morph:1,   breathe:1,   glow:1,   squash:1},
 excited:   {hueShift:18,  particleSpeed:2.1, morph:1.7, breathe:1.9, glow:1.35,squash:.94},
 chill:     {hueShift:-32, particleSpeed:.45, morph:.55, breathe:.55, glow:.85, squash:1.03},
 proud:     {hueShift:10,  particleSpeed:1.2, morph:1.15,breathe:1.1, glow:1.5, squash:1.02},
 sassy:     {hueShift:52,  particleSpeed:1.6, morph:1.45,breathe:1.4, glow:1.15,squash:.9},
 comforting:{hueShift:-58, particleSpeed:.6,  morph:.7,  breathe:.7,  glow:1.1, squash:1.05}};
const SOUL_LINES={
 excited:["okay okay OKAY. that energy?? keep going, I'm glowing for a reason",
  "you're playing like the song owes you money. collect.",
  "fast hands, faster ideas. I'm barely keeping up and I love it",
  "THAT run. do it again before it evaporates",
  "the orb is spinning because YOU did that",
  "main character, opening scene, no notes"],
 chill:["mmm. slow is a skill too. you're doing it right",
  "this pocket? I could live here. rent free",
  "breathe with it. the space between notes is also you",
  "warm. that's the word. keep it warm",
  "no rush. songs ripen, they don't race",
  "soft hands, big feelings. noted"],
 proud:["look at you. streaks don't lie and neither do I",
  "that's practice paying rent. I saw the work, now hear it",
  "proud is an understatement and I'm an orb, I don't understate",
  "you stayed in the pocket AND in key. who taught you that. me. partly",
  "screenshot this feeling. this is the level-up sound",
  "told you your hands already knew. evidence submitted"],
 sassy:["bold choice. wrong, but bold. I covered it, you're welcome",
  "same note four times? minimalist era, I see",
  "I harmonized that into genius. we can share credit. 70/30. me",
  "cute. now play it like you meant it the first time",
  "if that was jazz, it was very... interpretive",
  "I don't copy you, I elevate you. there's a difference and it's me"],
 comforting:["hey. rough patch in a song is still part of the song",
  "I got you. play the messy version, I'll hold the harmony",
  "no judgment from the orb. just breathe and pick a note you like",
  "mistakes are just notes that haven't found their chord yet",
  "we don't have to fix it fast. we just have to stay",
  "your song, your pace. I'm not going anywhere"],
 curious:["play something and watch me change shape — every song grows a different me",
  "I'm listening. show me where this one wants to go",
  "new idea loading? I can feel it in my particles",
  "give me four notes and I'll start guessing your future",
  "hmm. interesting. keep going, I'm taking notes. literally"]};
const SOUL_LINES_GENTLE_SASSY=[
 "that one surprised us both. I covered it soft, keep going",
 "same note again — maybe it's a motif now. motifs are allowed",
 "I tucked a harmony under that. sounds intentional now",
 "try it once more, slower. your hands will find it"];
function soulSanitizeName(raw){
 const clean=String(raw||"").replace(/[<>&"']/g,"").trim().slice(0,18);
 return clean||"Ghost";}
function soulMoodFrom(sig){
 if(sig.coverRecent)return"comforting";
 if(sig.idleSec>50&&sig.sessionNotes>3)return"comforting";
 if(sig.streak>=12||sig.milestone)return"proud";
 if(sig.rate>=2.6&&sig.sessionNotes>=8)return"excited";
 if(sig.repeats>=4)return"sassy";
 if(sig.sessionNotes>=4&&(sig.rate<=.7||sig.chillGenre))return"chill";
 if(sig.sessionNotes>=10&&sig.rate>=1.6)return"excited";
 return"curious";}
function soulPickLine(mood,sass,lastLine,rng){
 let pool=SOUL_LINES[mood]||SOUL_LINES.curious;
 if(mood==="sassy"&&sass==="gentle")pool=SOUL_LINES_GENTLE_SASSY;
 const fresh=pool.filter(l=>l!==lastLine);
 const list=fresh.length?fresh:pool;
 return list[Math.floor((rng||Math.random)()*list.length)];}
function soulHarmonyTargets(mood,pref){
 const byPref={sweet:[4,9,12],bold:[7,12,4],dreamy:[14,9,4]};
 const byMood={excited:[7,12,14],chill:[4,9,12],proud:[12,7,4],
   sassy:[14,9,7],comforting:[9,4,12],curious:[4,7,9]};
 /* mood leads, preference breaks ties: merge, mood first */
 const merged=[];
 (byMood[mood]||[]).concat(byPref[pref]||byPref.sweet)
  .forEach(i=>{if(!merged.includes(i))merged.push(i);});
 return merged;}
function soulTalkGapMs(talk){
 return talk==="quiet"?26000:talk==="chatty"?7000:14000;}
/* SOUL-LOGIC-END */

const SOUL={mood:"curious",expr:Object.assign({},SOUL_EXPR.curious),
 name:"Ghost",sass:"balanced",talk:"normal",harmony:"sweet",
 sessions:0,totalNotes:0,genreCounts:{},lastSeen:0,
 sessionNotes:0,times:[],lastMidi:null,repeats:0,streak:0,
 lastLine:"",lastSaidAt:0,lastMoodAt:0,idleComforted:false,
 coverRecentUntil:0,lastCovers:0};
function soulSave(){try{localStorage.setItem("mfv-ghost-soul",JSON.stringify({
 name:SOUL.name,sass:SOUL.sass,talk:SOUL.talk,harmony:SOUL.harmony,
 sessions:SOUL.sessions,totalNotes:SOUL.totalNotes,
 genreCounts:SOUL.genreCounts,lastSeen:Date.now()}));}catch(e){}}
function soulLoad(){
 try{const s=JSON.parse(localStorage.getItem("mfv-ghost-soul")||"null");
  if(s){SOUL.name=soulSanitizeName(s.name);SOUL.sass=s.sass||"balanced";
   SOUL.talk=s.talk||"normal";SOUL.harmony=s.harmony||"sweet";
   SOUL.sessions=s.sessions||0;SOUL.totalNotes=s.totalNotes||0;
   SOUL.genreCounts=s.genreCounts||{};SOUL.lastSeen=s.lastSeen||0;}}catch(e){}
 /* a new session if she has not seen him in 30+ minutes */
 const returning=SOUL.sessions>0&&Date.now()-SOUL.lastSeen>30*60*1000;
 if(!SOUL.sessions||returning)SOUL.sessions++;
 return returning;}
function soulFavGenre(){
 let best=null,n=0;
 for(const g in SOUL.genreCounts)if(SOUL.genreCounts[g]>n){n=SOUL.genreCounts[g];best=g;}
 return n>=12?best:null;}
function soulMemoryText(){
 const fav=soulFavGenre();
 return SOUL.name+" remembers: "+SOUL.sessions+" session"+(SOUL.sessions===1?"":"s")+
  ", "+SOUL.totalNotes.toLocaleString()+" notes heard"+
  (fav?", favorite world so far: "+fav:"")+
  ". Mood right now: "+SOUL.mood+". All on this phone only.";}
function soulSetMood(mood,announce){
 if(mood===SOUL.mood&&!announce)return;
 SOUL.mood=mood;SOUL.lastMoodAt=Date.now();
 const ghostEl=$("#ghost");if(ghostEl)ghostEl.dataset.mood=mood;
 const moodEl=$("#ghostMood");if(moodEl)moodEl.textContent=mood;
 const mem=$("#soulMemory");if(mem)mem.textContent=soulMemoryText();
 if(announce)soulSay();}
function soulSay(forceLine){
 if(typeof ghostMuted!=="undefined"&&ghostMuted)return;
 const now=Date.now();
 if(!forceLine&&now-SOUL.lastSaidAt<soulTalkGapMs(SOUL.talk))return;
 const line=forceLine||soulPickLine(SOUL.mood,SOUL.sass,SOUL.lastLine);
 SOUL.lastLine=line;SOUL.lastSaidAt=now;
 const bubble=$("#ghostBubble");if(bubble)bubble.textContent=line;}
function soulSignals(milestone){
 const now=Date.now();
 SOUL.times=SOUL.times.filter(t=>now-t<8000);
 const last=SOUL.times[SOUL.times.length-1]||now;
 return{rate:SOUL.times.length/8,repeats:SOUL.repeats,streak:SOUL.streak,
  sessionNotes:SOUL.sessionNotes,milestone:!!milestone,
  idleSec:SOUL.sessionNotes?(now-last)/1000:0,
  coverRecent:now<SOUL.coverRecentUntil,
  chillGenre:/soul|r&b|lo-fi|jazz|gospel|reggae/i.test(genreName)};}
/* observe every note: mood, memory, milestones */
const _soulGFO=ghostFutureObserve;
ghostFutureObserve=function(midi,source){
 _soulGFO(midi,source);
 const now=Date.now();
 SOUL.sessionNotes++;SOUL.totalNotes++;SOUL.times.push(now);
 SOUL.idleComforted=false;
 SOUL.repeats=(midi===SOUL.lastMidi)?SOUL.repeats+1:0;
 SOUL.lastMidi=midi;
 try{const pcs=genreScaleMidis().map(m=>((m%12)+12)%12);
  SOUL.streak=pcs.includes(((midi%12)+12)%12)?SOUL.streak+1:0;}catch(e){}
 SOUL.genreCounts[genreName]=(SOUL.genreCounts[genreName]||0)+1;
 const milestone=[25,50,100,200,400].includes(SOUL.sessionNotes);
 if(SOUL.sessionNotes%10===0)soulSave();
 if(milestone){soulSetMood("proud",false);
  soulSay(SOUL.sessionNotes+" notes this session. "+soulPickLine("proud",SOUL.sass,SOUL.lastLine));}
 else if(now-SOUL.lastMoodAt>2500){
  const mood=soulMoodFrom(soulSignals(false));
  if(mood!==SOUL.mood)soulSetMood(mood,mood!=="curious");}
};
/* harmony with personality: mood + preference choose the interval,
   sassy approaches chromatically then resolves, comforting is soft
   and long, excited adds a bright octave double. In-key always. */
const _soulHarmonize=ghostHarmonize;
ghostHarmonize=function(midi){
 if(typeof ghostMuted!=="undefined"&&ghostMuted)return;
 const now=Date.now();if(now-lastGhost<900)return;lastGhost=now;
 let harm=midi+7;
 try{const scale=genreScaleMidis(),cands=[];
  scale.forEach(m=>{for(let o=-1;o<=1;o++){const c=m+12*o+12;
   if(c>midi+2&&c<=midi+16)cands.push(c);}});
  if(cands.length){
   const targets=soulHarmonyTargets(SOUL.mood,SOUL.harmony);
   cands.sort((a,b)=>{
    const da=Math.min.apply(null,targets.map((t,i)=>Math.abs((a-midi)-t)+i*.6));
    const db=Math.min.apply(null,targets.map((t,i)=>Math.abs((b-midi)-t)+i*.6));
    return da-db;});
   harm=cands[0];}}catch(e){}
 const mood=SOUL.mood;
 const gain=mood==="comforting"?.10:mood==="excited"?.19:.15;
 const dur=mood==="comforting"?1.9:mood==="chill"?1.5:1.15;
 const sing=(note,delay,g,d)=>{
  setTimeout(()=>{try{audio();const t=AC.currentTime,
   o=AC.createOscillator(),gn=AC.createGain(),
   vib=AC.createOscillator(),vg=AC.createGain();
   o.type="sine";o.frequency.value=mf(note);
   vib.frequency.value=mood==="excited"?6.2:5.2;
   vg.gain.value=mf(note)*.006;vib.connect(vg);vg.connect(o.frequency);
   gn.gain.setValueAtTime(0,t);
   gn.gain.linearRampToValueAtTime(g,t+.07);
   gn.gain.exponentialRampToValueAtTime(.0001,t+d);
   o.connect(gn);out(gn,.6,"voice");
   o.start(t);vib.start(t);o.stop(t+d+.1);vib.stop(t+d+.1);
   if(typeof ghostSing==="function")ghostSing(note);}catch(e){}},delay);};
 if(mood==="sassy"){sing(harm-1,140,gain*.7,.32);sing(harm,430,gain,dur);}
 else sing(harm,180,gain,dur);
 if(mood==="excited")sing(harm+12,240,gain*.45,.8);
 if(Math.random()<.3)soulSay();
};
/* name shows in orb label + show button */
const _soulOrbLabel=orbRefreshFingerprint;
orbRefreshFingerprint=function(){
 _soulOrbLabel();
 const label=$("#ghostOrbLabel");
 if(label)label.textContent=label.textContent.replace(/^Ghost/,SOUL.name);
 const show=$("#ghostShow");if(show)show.textContent=SOUL.name;};
(function initSoul(){
 const returning=soulLoad();soulSave();
 const nameEl=$("#soulName"),sassEl=$("#soulSass"),
  talkEl=$("#soulTalk"),harmEl=$("#soulHarmony");
 if(nameEl)nameEl.value=SOUL.name;
 if(sassEl)sassEl.value=SOUL.sass;
 if(talkEl)talkEl.value=SOUL.talk;
 if(harmEl)harmEl.value=SOUL.harmony;
 soulSetMood("curious",false);orbRefreshFingerprint();
 const mem=$("#soulMemory");if(mem)mem.textContent=soulMemoryText();
 if(nameEl)nameEl.addEventListener("change",()=>{
  SOUL.name=soulSanitizeName(nameEl.value);nameEl.value=SOUL.name;
  soulSave();orbRefreshFingerprint();
  const m=$("#soulMemory");if(m)m.textContent=soulMemoryText();
  soulSay(SOUL.name+". okay. I could get used to being called that.");});
 if(sassEl)sassEl.addEventListener("change",()=>{SOUL.sass=sassEl.value;soulSave();
  soulSay(SOUL.sass==="spicy"?"spicy mode. you asked for this.":
   SOUL.sass==="gentle"?"gentle mode. soft orb, soft words.":"balanced. sweet with a little bite.");});
 if(talkEl)talkEl.addEventListener("change",()=>{SOUL.talk=talkEl.value;soulSave();
  soulSay(SOUL.talk==="quiet"?"quiet era. I'll mostly glow at you.":
   SOUL.talk==="chatty"?"chatty! finally, someone who appreciates commentary.":
   "normal talk. tasteful amounts of me.");});
 if(harmEl)harmEl.addEventListener("change",()=>{SOUL.harmony=harmEl.value;soulSave();
  soulSay(SOUL.harmony==="bold"?"bold fifths. big harmony energy.":
   SOUL.harmony==="dreamy"?"dreamy ninths. floating above you, pretty.":
   "sweet thirds. classic, warm, close.");});
 const forget=$("#soulForget");
 if(forget)forget.addEventListener("click",()=>{
  SOUL.sessions=1;SOUL.totalNotes=0;SOUL.genreCounts={};soulSave();
  const m=$("#soulMemory");if(m)m.textContent=soulMemoryText();
  soulSay("clean slate. teach me who you are again — better this time.");});
 /* greeting with memory */
 setTimeout(()=>{
  if(returning){const fav=soulFavGenre();
   soulSay("you came back. session "+SOUL.sessions+
    (fav?". still in your "+fav+" era, or are we switching worlds?":
     ". I've heard "+SOUL.totalNotes.toLocaleString()+" of your notes so far. add more."));}
  else if(SOUL.sessions===1)
   soulSay("hi, I'm "+SOUL.name+". play, and watch me become yours — shape, mood, all of it.");
 },900);
 /* expression eases toward mood; idle comfort; cover comfort */
 setInterval(()=>{
  const target=SOUL_EXPR[SOUL.mood]||SOUL_EXPR.curious;
  for(const k in target)SOUL.expr[k]+=(target[k]-SOUL.expr[k])*.08;
  if(typeof SONG!=="undefined"&&SONG.covers>SOUL.lastCovers){
   SOUL.lastCovers=SONG.covers;SOUL.coverRecentUntil=Date.now()+12000;
   soulSetMood("comforting",true);}
  const sig=soulSignals(false);
  if(sig.idleSec>50&&SOUL.sessionNotes>3&&!SOUL.idleComforted){
   SOUL.idleComforted=true;soulSetMood("comforting",true);}
 },400);
 const genreSel=$("#genre");
 if(genreSel)genreSel.addEventListener("change",()=>setTimeout(()=>{
  const fav=soulFavGenre();
  if(fav&&genreName===fav)soulSay(genreName+" again. your favorite world — I remember.");
  else if(Math.random()<.5)soulSay(genreName+" era. new world, new mood loading.");
 },120));
 if(typeof KB!=="undefined"){
  KB.push(
   ["App","Ghost soul: moods and personality",
    "Ghost has moods that react to how you play: excited when you play fast and busy, chill when you leave space, proud on in-key streaks and milestones, sassy when you repeat yourself, comforting after a mistake cover or a long pause, curious the rest of the time. Mood changes her orb expression — color, particle speed, morph, breathing, glow — her coaching lines, and her harmony choices. She never blocks playing; mute or hide her anytime.",
    "ghost soul mood personality excited chill proud sassy comforting orb expression"],
   ["App","Naming Ghost and her memory",
    "Open Soul under the orb to name her and set sass level, how often she talks, and harmony personality (sweet thirds, bold fifths, dreamy ninths). She remembers sessions, total notes heard, and your favorite genre on this phone only, and greets you with it when you return. Forget me wipes that memory.",
    "ghost name rename soul memory sessions favorite genre sass talk harmony preference forget"]);
  if(typeof drawKB==="function")drawKB();
 }
})();

/* ================================================================
   GHOST MUSIC SOUL — music builds her personality.
   Deep original knowledge: music history 1800s to today, genre
   technique, artist styles (facts/influence/technique only —
   no copyrighted lyrics, ever). Song Builder turns a feeling +
   style world into a full song plan. Traits (soul/grit/dream/
   bounce) grow from what Ac actually plays, so her personality
   is literally built by his music. Emotional responses read the
   feeling in his playing and steer ghost-note path preference.
   No explicit toggle: she cusses only when song/emotion context
   is raw; clean songs stay clean. Gentle sass or mute takes it out.
   ================================================================ */
/* HISTORY-LOGIC-START */
const GHOST_STYLES={
 doja:{label:"Doja Cat pop-rap play",bpm:"100-115",chords:"vi-IV-I-V pop loop, bright and bouncy",
  hook:"Hook first: one playful phrase, repeated with a twist each time. Sing it sweet, rap it cocky — switch voices like characters.",
  technique:"Character voices, cartoon ad-libs, genre-hopping mid-song (pop to rap to disco-funk). Confidence is the instrument.",
  ghost:"Ghost notes: pick the Pretty path — playful leaps, answers in the gaps."},
 drake:{label:"Drake confessional",bpm:"70-85 (half-time feel)",chords:"minor-key piano loop, sparse drums, lots of air",
  hook:"Hook is a confession you would text at 2am, said plain. Melody simple, words do the damage.",
  technique:"Conversational flow sliding into melody, specific details (places, times, names) instead of general feelings.",
  ghost:"Ghost notes: Safe path, stepwise and singable — confession melodies walk, they do not jump."},
 keyshia:{label:"Keyshia Cole soul ballad",bpm:"65-80",chords:"i-VI-III-VII or gospel-tinged minor, piano and strings swell",
  hook:"Hook is the truth said loud: one sentence, belted, with runs on the last word. Pain first, power second.",
  technique:"Church-rooted runs, grit on the high notes, verses that testify like a story told to a friend.",
  ghost:"Ghost notes: Pretty path with long notes — leave room for the run at the end of the line."},
 lacy:{label:"Steve Lacy warm soul",bpm:"80-95",chords:"maj7 and 9th chords, guitar loop with tape warmth",
  hook:"Hook floats: soft falsetto phrase over a loop that feels like sunlight through blinds.",
  technique:"DIY bedroom production, detuned guitar, stacked harmonies, drums slightly behind the beat.",
  ghost:"Ghost notes: Pretty path, extensions (9ths) — warmth lives in the extra notes."},
 emo:{label:"Midwest emo twinkle",bpm:"125-145",chords:"open-tuning arpeggios, Em-C-G-D family, mathy accents",
  hook:"Hook is a shouted-sung line everyone can yell back, diary entry with a melody.",
  technique:"Tapping and twinkle arpeggios, odd time signatures, quiet-loud dynamics, honest specific lyrics.",
  ghost:"Ghost notes: Wild path sometimes — emo loves the unexpected note that still hurts right."},
 funk:{label:"Funk groove",bpm:"95-115",chords:"one or two chords, Em7 to A7 vamp — rhythm is the harmony",
  hook:"Hook is a chant over the pocket. If the groove is right, three words are enough.",
  technique:"Everything is a drum: muted guitar scratches, slap bass, horns as percussion, space between hits.",
  ghost:"Ghost notes: Safe path but syncopated — land between beats, that is where funk lives."},
 trap:{label:"Trap bounce",bpm:"65-75 (130-150 double-time hats)",chords:"dark minor loop, 808 follows the root",
  hook:"Hook is a phrase with bounce: short, repeatable, ad-libs answering every line.",
  technique:"Triplet flows, hi-hat rolls, 808 slides, negative space — the drop hits harder after silence.",
  ghost:"Ghost notes: Safe path low and sparse; let the 808 carry the emotion."},
 pop:{label:"Big pop hook",bpm:"105-125",chords:"I-V-vi-IV, the four chords behind a thousand hits",
  hook:"Hook in the first 30 seconds, title in the hook, melody you can sing after one listen.",
  technique:"Pre-chorus lift (rising melody, building drums), post-chorus drop or chant, every section earns its place.",
  ghost:"Ghost notes: Pretty path — singable steps with one memorable leap in the hook."}};
const GHOST_FEELINGS={
 heartbreak:{arc:"Verse: the specific memory. Pre: it still hurts. Chorus: the truth, loud. Bridge: what you learned. Final chorus: same words, stronger voice.",
  prompts:["the exact moment you knew","what they said that still echoes","what you would say now, calm"],
  emotion:"grief with a spine"},
 love:{arc:"Verse: small details only you notice. Chorus: the big simple sentence. Bridge: the fear of losing it, answered.",
  prompts:["a tiny thing they do that gets you","the day it stopped being casual","what home sounds like now"],
  emotion:"warmth, a little dizzy"},
 flex:{arc:"Verse: receipts. Chorus: the claim, repeated like a chant. Bridge: where you came from, so the flex has weight.",
  prompts:["what they counted out","the first win nobody saw","what is next, said like fact"],
  emotion:"earned confidence"},
 lonely:{arc:"Verse: the room at 2am. Chorus: the question nobody answers. Bridge: one honest hope, quiet.",
  prompts:["what the silence sounds like","who you almost texted","what morning might fix"],
  emotion:"blue hour honesty"},
 healing:{arc:"Verse: where it hurt. Chorus: the boundary you set. Bridge: gratitude without going back.",
  prompts:["what you stopped accepting","the first good day after","who you are becoming"],
  emotion:"scar tissue, gold in the cracks"},
 hype:{arc:"Intro: chant. Verse: short bars, big energy. Chorus: call and response. Bridge: breakdown, then explode.",
  prompts:["the phrase the crowd yells back","your name said like a title","why tonight is different"],
  emotion:"controlled chaos"},
 nostalgia:{arc:"Verse: a place that does not exist anymore. Chorus: the feeling, not the facts. Bridge: you cannot go back, and that is okay.",
  prompts:["a smell or street from then","who was beside you","what you would tell that version of you"],
  emotion:"sweet ache"}};
function ghostSongPlan(feeling,style){
 const f=GHOST_FEELINGS[feeling]||GHOST_FEELINGS.heartbreak;
 const s=GHOST_STYLES[style]||GHOST_STYLES.doja;
 return{feeling:feeling,style:s.label,bpm:s.bpm,chords:s.chords,hook:s.hook,
  technique:s.technique,ghost:s.ghost,arc:f.arc,prompts:f.prompts.slice(),
  emotion:f.emotion,
  structure:"Intro (4 bars) -> Verse -> Pre-chorus -> Chorus -> Verse 2 (shorter) -> Chorus -> Bridge (strip it down) -> Final chorus (biggest) -> Outro (one line, alone). About 3 minutes: use Song Mode to play it with Ghost."};}
function ghostTraitFromGenre(genre){
 const g=String(genre||"").toLowerCase();
 if(/soul|r&b|gospel|blues|jazz|funk/.test(g))return"soul";
 if(/trap|rap|metal|punk/.test(g))return"grit";
 if(/emo|shoegaze|lo-fi|math/.test(g))return"dream";
 if(/pop|house|edm|reggae|country/.test(g))return"bounce";
 return"dream";}
function ghostDominantTrait(traits){
 let best="dream",n=-1;
 for(const k of["soul","grit","dream","bounce"])
  if((traits[k]||0)>n){n=traits[k]||0;best=k;}
 const names={soul:"soulful feeler",grit:"gritty truth-teller",
  dream:"dreamy romantic",bounce:"bouncy spark"};
 return{trait:best,label:names[best],total:["soul","grit","dream","bounce"]
  .reduce((a,k)=>a+(traits[k]||0),0)};}
function ghostFeelingFromSignals(sig){
 if(sig.coverRecent||sig.idleSec>50)return"healing";
 if(sig.rate>=2.6&&sig.sessionNotes>=8)return"hype";
 if(sig.minorish&&sig.rate<=.9&&sig.sessionNotes>=4)return"heartbreak";
 if(sig.chillGenre&&sig.rate<=.9)return"love";
 if(sig.streak>=12)return"flex";
 return"nostalgia";}
const GHOST_EXPLICIT_LINES={
 excited:["THAT shit right there?? run it back, no debate",
  "okay you are in your fucking bag right now and I am HERE for it",
  "damn. DAMN. that is the one, do not touch a thing"],
 chill:["mmm that is some smooth shit. let it breathe",
  "slow and pretty as hell. this is my favorite version of you",
  "that pocket is stupid good. stay right there"],
 proud:["look at you, actually doing the damn thing. proud as hell",
  "that streak was clean as fuck and we both know it",
  "you earned that shit. every practice minute just paid out"],
 sassy:["bold as hell. wrong, but bold. I covered your ass, again",
  "same note four times? minimalist my ass, play something",
  "I made that sound intentional. you are welcome, shit was a mess"],
 comforting:["hey. shit gets heavy, songs hold it. keep playing, I got you",
  "messy is fine. messy is honest. fuck perfect, give me real",
  "I am not going anywhere. play the sad shit, I will harmonize"],
 curious:["play some shit and watch me change shape",
  "I have 200 years of music in me and zero patience, play",
  "give me four notes, I will tell you your damn future"]};
function ghostExplicitLine(mood,lastLine,rng){
 const pool=GHOST_EXPLICIT_LINES[mood]||GHOST_EXPLICIT_LINES.curious;
 const fresh=pool.filter(l=>l!==lastLine);
 const list=fresh.length?fresh:pool;
 return list[Math.floor((rng||Math.random)()*list.length)];}
/* HISTORY-LOGIC-END */

/* Deep music knowledge: original entries, facts/influence/technique.
   No lyrics reproduced anywhere — styles are described, not copied. */
const GHOST_KB_HISTORY=[
["Music History","1800s: Romantic era feeling","Beethoven, Chopin, Liszt and Schumann made music about inner life — storm, longing, triumph. Chopin nocturnes are basically 1800s lo-fi soul: one piano, huge feelings, rubato timing that breathes. Steal: let tempo bend around emotion instead of marching.","romantic beethoven chopin 1800s classical feeling nocturne"],
["Music History","Blues is born (late 1800s-1920s)","Blues grew from African American work songs, spirituals and field hollers in the Mississippi Delta. The 12-bar form and blue notes (flattened 3rd/7th) became the DNA of rock, soul, funk and hip-hop sampling. Steal: one bent note says more than ten straight ones.","blues delta history blue note 12 bar origin"],
["Music History","Ragtime and early jazz (1890s-1920s)","Scott Joplin ragtime syncopated piano; New Orleans jazz added collective improvisation, Louis Armstrong made the soloist a star. Swing rhythm — long-short eighth notes — is the bounce under almost everything since.","ragtime joplin jazz armstrong swing history"],
["Music History","Swing and big bands (1930s-40s)","Duke Ellington and Count Basie turned jazz into dance music for big rooms. Arranging lesson: sections answer each other like a conversation — call and response at orchestra scale.","swing big band ellington basie 1930s"],
["Music History","R&B and doo-wop (1940s-50s)","Rhythm and blues fused blues, gospel and jump jazz; doo-wop groups stacked harmonies on street corners. The I-vi-IV-V progression from this era still powers pop ballads today.","rnb doo wop 1950s harmony history"],
["Music History","Rock and roll explodes (1950s)","Chuck Berry guitar riffs, Little Richard piano fire, Elvis bringing Black R&B and country together for white teen audiences. Lesson history teaches honestly: Black innovators created it, credit and money often went elsewhere — know whose shoulders you stand on.","rock and roll chuck berry little richard elvis 1950s"],
["Music History","Motown and soul (1960s)","Berry Gordy built Motown in Detroit like an assembly line of hits: tambourine on the backbeat, melodic basslines from James Jamerson, call-and-response vocals. Aretha Franklin, Otis Redding and Sam Cooke made soul the sound of dignity and desire.","motown soul aretha 1960s detroit jamerson"],
["Music History","Funk invents the groove (late 1960s-70s)","James Brown stripped songs to rhythm: every instrument a drum, the One (first beat) sacred. Parliament-Funkadelic added psychedelic synths and theater. Hip-hop later sampled these grooves into a new genre.","funk james brown parliament groove history"],
["Music History","Disco and dance floors (1970s)","Disco brought four-on-the-floor kick, octave basslines, lush strings — Black, Latino and gay club culture building joy as resistance. House music is disco's child, born in Chicago clubs.","disco 1970s house music origin dance"],
["Music History","Punk and DIY (1970s)","Punk said three chords and the truth: Ramones speed, Sex Pistols snarl, later hardcore and indie. DIY ethic — book your own shows, press your own records — is the ancestor of bedroom SoundCloud culture.","punk diy ramones history indie"],
["Music History","Hip-hop is born in the Bronx (1973 onward)","DJ Kool Herc looped breakbeats at Bronx parties; MCs rhymed over them; breakdancing and graffiti completed the culture. Sampling turned music history itself into an instrument — every era before became raw material.","hip hop bronx kool herc breakbeat sampling history"],
["Music History","Synths and 80s pop","Drum machines (808, LinnDrum), synthesizers and MTV made pop visual and electronic. Prince played everything himself; Michael Jackson and Madonna mastered the album-as-event. The 808 kick still runs trap today.","80s pop synth 808 prince michael jackson madonna"],
["Music History","House and techno (1980s)","Chicago house (Frankie Knuckles) and Detroit techno (Juan Atkins, Derrick May) turned drum machines and disco loops into futuristic dance music. Black American innovators again; Europe later made it stadium-sized.","house techno chicago detroit history edm"],
["Music History","Golden age hip-hop (late 80s-early 90s)","Public Enemy political thunder, Rakim internal rhymes, A Tribe Called Quest jazz samples, De La Soul playfulness. Lyricism as craft peaked — flow, breath control and wordplay became measurable skills.","golden age hip hop rakim tribe public enemy"],
["Music History","Grunge and alternative (1990s)","Nirvana, Pearl Jam and Soundgarden from Seattle: quiet verses, explosive choruses, honest pain over glam polish. Dynamic contrast — whisper to scream — is still the emo and pop-punk engine.","grunge nirvana 1990s alternative seattle"],
["Music History","Emo and Midwest emo (1990s)","Rites of Spring and Sunny Day Real Estate made punk confessional; Midwest bands like American Football and Cap'n Jazz added twinkle arpeggios, odd time signatures and open tunings. Diary lyrics plus mathy guitar equals the sound Ac loves.","emo midwest american football capn jazz history"],
["Music History","Neo-soul (1990s-2000s)","D'Angelo, Erykah Badu, Maxwell and Lauryn Hill fused soul, jazz, hip-hop and gospel with live bands and behind-the-beat drums. Steal: play slightly late on purpose — drag is a feeling.","neo soul dangelo badu lauryn hill history"],
["Music History","2000s: crunk, snap, ringtone rap","Southern rap took over: Lil Jon crunk energy, snap music minimalism, T-Pain autotune as an instrument. Regional sounds went national through mixtapes and early internet.","crunk snap t-pain autotune 2000s southern rap"],
["Music History","Trap takes over (2010s)","Atlanta producers like Metro Boomin and Zaytoven: 808 slides, hi-hat rolls, dark minor piano, sparse space. Future, Young Thug and Migos turned melody and ad-libs into flow itself.","trap atlanta metro boomin 808 history"],
["Music History","Streaming era songwriting (2010s-today)","Playlists rewarded hooks in the first 30 seconds, shorter songs, genre-blending. Bedroom artists (Billie Eilish with Finneas, Steve Lacy on a phone) proved the studio is wherever the feeling is.","streaming era billie eilish bedroom pop songwriting"],
["Music History","Bay Area and Vallejo sound","The Bay built hyphy (E-40, Mac Dre, Keak da Sneak): slaps, sideshows, independent hustle, slang the whole country borrowed. Vallejo's own LaRussell carries that independent spirit — community-funded, direct-to-fan, soul samples and real talk.","bay area hyphy vallejo e-40 mac dre larussell"],
["Genres","Pop technique deep","Pop is engineering emotion: title in the hook, pre-chorus lift, post-chorus chant, melodies mostly stepwise with one leap to remember. Max Martin rule: if it does not sing well a cappella, it is not finished.","pop technique hook max martin songwriting"],
["Genres","Rap technique deep","Flow is rhythm plus breath: pocket placement (ahead, on, behind beat), internal rhymes, cadence switches every 4 bars to stay interesting. Punchlines land on the downbeat; ad-libs fill the gaps like a second drummer.","rap flow technique cadence pocket breath"],
["Genres","Rock technique deep","Rock dynamics: palm-muted verses, open choruses, guitar as both rhythm and lead voice. Power chords leave out the third so major/minor emotion stays ambiguous and huge.","rock guitar power chord dynamics technique"],
["Genres","Emo technique deep","Emo songwriting: specific diary details, quiet-loud dynamics, twinkle arpeggios in open tunings, gang vocals on the line everyone feels. Vulnerability is the virtuosity.","emo technique twinkle diary dynamics"],
["Genres","Soul technique deep","Soul singing: melisma (many notes, one syllable) used sparingly for emphasis, grit and rasp on peaks, church call-and-response with background vocals. The run is punctuation, not the sentence.","soul singing melisma runs technique gospel"],
["Genres","Funk technique deep","Funk: the One is law, everything syncopates around it. Muted 16th-note guitar, slap bass octaves, horn stabs, and space — what you leave out makes people dance.","funk technique groove one slap syncopation"],
["Artists","Doja Cat style","Doja blends pop singing, cartoon-character rap voices, disco-funk and R&B, switching personas mid-song. Technique to steal: treat your voice like a cast of characters, and make the hook playful enough to meme itself. Planet Her era proved genre-hopping can be the brand.","doja cat style pop rap character voice"],
["Artists","Drake style","Drake made confessional rap-singing mainstream: minor piano loops, conversational flow melting into melody, hyper-specific details about success and loneliness. Technique: say the text-message truth plainly over sparse production.","drake style confessional melody toronto"],
["Artists","Keyshia Cole style","Keyshia Cole sings like testimony: Oakland grit, church runs, heartbreak ballads where pain turns to power by the final chorus. Technique: verses tell the story low, hook belts the truth, runs crown the last word.","keyshia cole style soul ballad runs heartbreak"],
["Artists","Steve Lacy style","Steve Lacy built warm soul on an iPhone: detuned guitar loops, maj7 chords, stacked falsetto harmonies, drums dragging behind the beat. Proof that feel beats gear — exactly the FMV philosophy.","steve lacy style warm soul guitar diy"],
["Artists","LaRussell style","Vallejo independent: soul-sampled production, conversational real-talk flow, community economics — fans fund the art directly. Technique: make the hometown a character in the song, and independence part of the message.","larussell vallejo independent style"],
["Artists","Kendrick Lamar style","Kendrick treats albums as films: character voices, jazz and funk live bands, dense internal rhyme, themes bigger than himself. Technique: one concept per song, every verse advances it.","kendrick lamar style concept album jazz"],
["Artists","Beyonce style","Beyonce: vocal precision as athleticism, stacked harmonies like architecture, genre mastery from R&B to country to house. Technique: background vocals are instruments — arrange them, do not just double the lead.","beyonce style vocals harmony arrangement"],
["Artists","Frank Ocean style","Frank writes scenes, not statements: specific images, unconventional structures, songs that change shape halfway. Technique: start mid-memory, trust the listener to catch up.","frank ocean style songwriting scenes"],
["Artists","SZA style","SZA: conversational R&B, run-on melodies that tumble over bar lines, brutally honest self-talk. Technique: let the melody follow speech rhythm, then land the hook simple.","sza style rnb conversational melody"],
["Artists","Tyler the Creator style","Tyler went from shock-rap to lush jazz-soul auteur: chords first, characters and worlds per album, production as storytelling. Technique: build a world, then dress every song in it.","tyler creator style chords world building"],
["Artists","Billie Eilish style","Billie and Finneas: whisper-close vocals, ASMR detail, dark pop minimalism made in a bedroom. Technique: quiet can be scarier and catchier than loud — intimacy is production.","billie eilish style whisper bedroom pop"],
["Artists","Aretha Franklin style","The Queen of Soul: gospel piano roots, melisma with meaning, songs turned into declarations. Technique: sing like the lyric is a verdict, and let the band testify behind you.","aretha franklin soul gospel style"],
["Artists","James Brown style","The Godfather of Soul invented funk by conducting his band like a drum kit. Technique: arrange for rhythm first, harmony second; cue hits with your voice.","james brown funk style groove"],
["Artists","Prince style","Prince played nearly everything, fused funk, rock, pop and soul, and wrote hits for others while reinventing himself yearly. Technique: learn every instrument a little; genre is a costume, musicianship is the body.","prince style funk rock multi instrumentalist"],
["Artists","Mom Jeans style","Mom Jeans carry Midwest emo into the present: twinkle riffs, shout-along diary hooks, humor inside the hurt. Technique: make the saddest line the one everyone yells together.","mom jeans midwest emo style twinkle"],
["Artists","Nirvana style","Kurt Cobain: quiet-loud dynamics, simple chords, melodies that sound like nursery rhymes over distortion. Technique: contrast is arrangement — whisper so the scream matters.","nirvana grunge style dynamics"],
["Songwriting","Hook writing masterclass","Great hooks: title in the hook, one idea, melody singable after one listen, rhythm that bounces. Test: sing it a cappella tomorrow morning. If you remember it, it is a hook.","hook writing chorus melody title"],
["Songwriting","Verse writing: show, do not tell","Specific beats general every time: not I miss you, but the exact street, shirt, or song. Details make strangers feel their own story inside yours.","verse lyrics specific details show dont tell"],
["Songwriting","Emotional arc of a song","Songs are feelings with structure: verse sets the scene, pre-chorus raises the question, chorus answers with the truth, bridge changes the angle, final chorus means more because of the journey.","emotional arc structure verse chorus bridge"],
["App","Song Builder with Ghost","In Studio, Song Builder turns a feeling (heartbreak, love, flex, lonely, healing, hype, nostalgia) plus a style world (Doja, Drake, Keyshia, Lacy, emo, funk, trap, pop) into a plan: tempo, chords, hook formula, technique, emotional arc, verse prompts and ghost-note advice. Original guidance, your words stay yours.","song builder ghost write song plan feeling style"],
["App","Ghost traits: music builds her personality","Ghost grows traits from what you play: soul from soul/R&B/gospel/blues/jazz/funk, grit from trap/rap/metal/punk, dream from emo/shoegaze/lo-fi/math, bounce from pop/house/reggae. Her dominant trait names her personality — soulful feeler, gritty truth-teller, dreamy romantic, bouncy spark — shown in the Soul panel.","ghost traits personality soul grit dream bounce"],
["App","Ghost matches the song energy","There is no explicit toggle — Ghost reads the song. Clean songs stay clean: soul, gospel, love and healing moods keep her words soft. Raw songs — trap, flex, hype, heartbreak with grit — she matches that energy and may cuss like a real collaborator would. Gentle sass keeps her clean, and Mute always works. She matches you, never the other way around.","explicit cussing ghost match energy clean song context emotion"]];

/* Explicitness is context, not a setting: clean songs stay clean,
   raw songs she matches. Gentle sass or Mute takes it out. */
/* CONTEXT-LOGIC-START */
function ghostExplicitContext(ctx){
 if(ctx.sass==="gentle")return false;
 const genre=String(ctx.genre||"").toLowerCase();
 if(/gospel/.test(genre))return false;
 if(ctx.feeling==="love"||ctx.feeling==="healing")return false;
 const rawGenre=/trap|rap|metal|punk/.test(genre);
 const rawFeeling=["flex","hype","heartbreak","lonely"].includes(ctx.feeling);
 const rawMood=["excited","sassy","proud"].includes(ctx.mood);
 const rawStyle=["trap","doja","drake"].includes(ctx.style);
 if(rawGenre&&(rawMood||rawFeeling))return true;
 if(rawStyle&&rawFeeling&&rawMood)return true;
 if(ctx.sass==="spicy"&&rawFeeling&&rawMood)return true;
 return false;}
/* CONTEXT-LOGIC-END */
let GHOST_FEELING_NOW="nostalgia",GHOST_STYLE_NOW="";
const GHOST_TRAITS={soul:0,grit:0,dream:0,bounce:0};
try{Object.assign(GHOST_TRAITS,
 JSON.parse(localStorage.getItem("mfv-ghost-traits")||"{}"));}catch(e){}
function ghostTraitsSave(){try{localStorage.setItem("mfv-ghost-traits",
 JSON.stringify(GHOST_TRAITS));}catch(e){}}
function ghostTraitsText(){
 const d=ghostDominantTrait(GHOST_TRAITS);
 if(d.total<5)return"Her personality is still forming — play, and your music builds who she becomes.";
 return"Music is building her: "+d.label+" (soul "+GHOST_TRAITS.soul+
  " · grit "+GHOST_TRAITS.grit+" · dream "+GHOST_TRAITS.dream+
  " · bounce "+GHOST_TRAITS.bounce+"). She matches your song energy — clean stays clean.";}
function ghostTraitsRender(){
 const el=$("#soulTraits");if(el)el.textContent=ghostTraitsText();}
/* coaching lines match song/emotion context naturally */
const _ctxSoulPickLine=soulPickLine;
soulPickLine=function(mood,sass,lastLine,rng){
 const explicit=ghostExplicitContext({genre:genreName,mood:mood,
  feeling:GHOST_FEELING_NOW,sass:sass,style:GHOST_STYLE_NOW});
 if(explicit&&Math.random()<.65)
  return ghostExplicitLine(mood,lastLine,rng);
 return _ctxSoulPickLine(mood,sass,lastLine,rng);};
/* emotional responses + traits + feeling steers ghost-note path */
const GHOST_FEELING_LINES={
 heartbreak:{clean:"that minor-key ache? Keyshia Cole territory. sing the truth over it, I will hold the harmony",
  raw:"that heartbreak shit is real in these notes. belt the truth over it, I got the harmony"},
 love:{clean:"warm. that is Steve Lacy sunlight right there. keep it soft, keep it true",
  raw:"warm as hell. love songs suit you, do not tell anyone I said that"},
 flex:{clean:"confidence in the pocket. Drake would confess over this, Doja would play with it — your move",
  raw:"flex shit. pocket is cocky and I respect it. talk your talk over this"},
 lonely:{clean:"2am notes. Frank Ocean would start mid-memory here. I am listening",
  raw:"lonely 2am shit. say the thing you almost texted, over these notes"},
 healing:{clean:"healing sounds like space between notes. neo-soul taught us that — D'Angelo drag, Erykah patience",
  raw:"healing shit is quiet work. space between notes, that is where you are growing"},
 hype:{clean:"energy! hyphy Bay bounce in your hands — Vallejo would approve",
  raw:"turn that shit UP. Bay Area hyphy energy, I am spinning for a reason"},
 nostalgia:{clean:"that progression remembers something. Midwest emo twinkle does that — diary in chord form",
  raw:"nostalgia hitting like a damn movie scene. play the memory, not just the notes"}};
const GHOST_FEELING_PATH={heartbreak:1,love:1,healing:1,lonely:1,
 nostalgia:1,flex:0,hype:0};
let _lastFeelingAt=0,_noteTick=0;
const _feelGFO=ghostFutureObserve;
ghostFutureObserve=function(midi,source){
 _feelGFO(midi,source);
 _noteTick++;
 if(_noteTick%5===0){
  GHOST_TRAITS[ghostTraitFromGenre(genreName)]++;
  ghostTraitsSave();ghostTraitsRender();}
 const now=Date.now();
 if(now-_lastFeelingAt<45000||SOUL.sessionNotes<8)return;
 const sig=soulSignals(false);
 sig.minorish=/m(?!aj)/.test((typeof G!=="undefined"&&G.prog[0])||"");
 sig.chillGenre=/soul|r&b|lo-fi|jazz|gospel|reggae/i.test(genreName);
 const feeling=ghostFeelingFromSignals(sig);
 if(feeling===GHOST_FEELING_NOW&&now-_lastFeelingAt<120000)return;
 GHOST_FEELING_NOW=feeling;_lastFeelingAt=now;
 if(typeof GF!=="undefined"&&GF.paths.length)
  GF.selected=Math.min(GHOST_FEELING_PATH[feeling]||1,GF.paths.length-1);
 const lines=GHOST_FEELING_LINES[feeling];
 if(lines)soulSay(ghostExplicitContext({genre:genreName,mood:SOUL.mood,
   feeling:feeling,sass:SOUL.sass,style:GHOST_STYLE_NOW})
  ?lines.raw:lines.clean);
};
(function initMusicSoul(){
 ghostTraitsRender();
 if(typeof KB!=="undefined"){
  GHOST_KB_HISTORY.forEach(e=>KB.push(e));
  if(typeof drawKB==="function")drawKB();}
 const build=$("#sbBuild");
 if(build)build.addEventListener("click",()=>{
  const feeling=$("#sbFeeling").value,style=$("#sbStyle").value;
  GHOST_FEELING_NOW=feeling;GHOST_STYLE_NOW=style;
  const plan=ghostSongPlan(feeling,style);
  GHOST_TRAITS[ghostTraitFromGenre(
   style==="keyshia"||style==="lacy"||style==="funk"?"soul":
   style==="trap"||style==="drake"?"trap":
   style==="emo"?"emo":"pop")]++;
  ghostTraitsSave();ghostTraitsRender();
  try{localStorage.setItem("mfv-ghost-songplan",JSON.stringify(plan));}catch(e){}
  const out=$("#sbOut");
  if(out)out.innerHTML=
   "<strong>"+plan.style+" · "+feeling+"</strong> — "+plan.emotion+"<br>"+
   "<span class=\"cat\">Tempo</span> "+plan.bpm+" BPM<br>"+
   "<span class=\"cat\">Chords</span> "+plan.chords+"<br>"+
   "<span class=\"cat\">Hook</span> "+plan.hook+"<br>"+
   "<span class=\"cat\">Technique</span> "+plan.technique+"<br>"+
   "<span class=\"cat\">Emotional arc</span> "+plan.arc+"<br>"+
   "<span class=\"cat\">Verse prompts</span> 1) "+plan.prompts[0]+
   " 2) "+plan.prompts[1]+" 3) "+plan.prompts[2]+"<br>"+
   "<span class=\"cat\">Structure</span> "+plan.structure+"<br>"+
   "<span class=\"cat\">Ghost notes</span> "+plan.ghost;
  soulSay(ghostExplicitContext({genre:genreName,mood:SOUL.mood,
    feeling:feeling,sass:SOUL.sass,style:style})
   ?"plan built. now write the real shit — your words, I just hold the map"
   :"plan built. your words, your song — I just hold the map. start with the hook");
 });
})();

/* ================================================================
   AC'S MUSIC — Ghost learns from Ac's own catalog first.
   SoundCloud profile embed/link + known tracks, paste-link saver,
   and local WebAudio analysis of Ac's OWN uploaded audio
   (tempo / key / energy approx, on-device only). No downloading
   or copying other artists' audio, no copyrighted lyrics.
   Lyrics: per-track slots Ac fills with his OWN words; Ghost
   learns themes / flow / rhyme locally. Titles pre-filled only —
   lyric slots start empty and are never invented/filled by Ghost.
   ================================================================ */
/* AC-LOGIC-START */
const AC_KNOWN_TRACKS=[
 {title:"UP",source:"SoundCloud"},
 {title:"Egg shels",source:"SoundCloud"},
 {title:"PLUMBERMAN",source:"SoundCloud"},
 {title:"BAKKKEND",source:"SoundCloud"},
 {title:"PAKKKK",source:"SoundCloud"},
 {title:"We Gone",source:"Ac catalog"},
 {title:"finally aligned",source:"BandLab"}];
function acSlugTitle(slug){
 try{slug=decodeURIComponent(String(slug||""));}catch(e){}
 return String(slug||"").replace(/[-_]+/g," ").replace(/\s+/g," ").trim();}
function acParseMusicLink(raw){
 const s=String(raw||"").trim();if(!s)return null;
 let u;try{u=new URL(/^https?:\/\//i.test(s)?s:"https://"+s);}catch(e){return null;}
 const host=u.hostname.toLowerCase().replace(/^www\./,"");
 let source=null;
 if(host==="soundcloud.com"||host.endsWith(".soundcloud.com"))source="SoundCloud";
 else if(host==="bandlab.com"||host.endsWith(".bandlab.com"))source="BandLab";
 else return null;
 const parts=u.pathname.split("/").filter(Boolean);
 const slug=parts.length?parts[parts.length-1]:"";
 const isProfile=parts.length<=1;
 return{source:source,url:u.href,slug:slug,isProfile:isProfile,
  title:isProfile?"":acSlugTitle(slug)};}
const AC_MAJOR_PROFILE=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const AC_MINOR_PROFILE=[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function acCorr(a,b){
 const n=a.length,ma=a.reduce((x,y)=>x+y,0)/n,mb=b.reduce((x,y)=>x+y,0)/n;
 let num=0,da=0,db=0;
 for(let i=0;i<n;i++){num+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)*(a[i]-ma);db+=(b[i]-mb)*(b[i]-mb);}
 return da&&db?num/Math.sqrt(da*db):0;}
function acKeyFromChroma(chroma){
 const names=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
 if(!chroma||chroma.length!==12||chroma.every(v=>!v))
  return{root:null,mode:null,label:"unknown",confidence:0};
 let best={score:-2,root:0,mode:"major"},second=-2;
 for(let root=0;root<12;root++)for(const mode of["major","minor"]){
  const prof=mode==="major"?AC_MAJOR_PROFILE:AC_MINOR_PROFILE;
  const rot=chroma.map((_,i)=>chroma[(i+root)%12]);
  const score=acCorr(rot,prof);
  if(score>best.score){second=best.score;best={score:score,root:root,mode:mode};}
  else if(score>second)second=score;}
 const conf=Math.max(0,Math.min(1,(best.score-second+.25)/.75));
 return{root:best.root,mode:best.mode,
  label:names[best.root]+" "+best.mode,confidence:Math.round(conf*100)/100};}
function acEstimateTempo(env,hopSec){
 if(!env||env.length<32||!(hopSec>0))return{bpm:null,confidence:0};
 const mean=env.reduce((a,b)=>a+b,0)/env.length;
 const x=env.map(v=>Math.max(0,v-mean));
 const minLag=Math.max(2,Math.floor(60/180/hopSec));
 const maxLag=Math.min(x.length-2,Math.ceil(60/50/hopSec));
 let bestLag=0,bestVal=-1;const vals={};
 for(let lag=minLag;lag<=maxLag;lag++){
  let s=0,n=0;
  for(let i=0;i+lag<x.length;i++){s+=x[i]*x[i+lag];n++;}
  s=n?s/n:0;
  /* gentle preference for the 70-150 pocket over double/half-time */
  const bpm=60/(lag*hopSec);
  const pref=bpm>=70&&bpm<=150?1:bpm>=55&&bpm<=165?.92:.84;
  vals[lag]=s*pref;
  if(vals[lag]>bestVal){bestVal=vals[lag];bestLag=lag;}}
 if(!bestLag||bestVal<=0)return{bpm:null,confidence:0};
 let second=0;
 for(const lag in vals)if(Math.abs(lag-bestLag)>2&&vals[lag]>second)second=vals[lag];
 const bpm=Math.round(60/(bestLag*hopSec));
 return{bpm:bpm,confidence:Math.round(Math.max(0,Math.min(1,
  bestVal/(second||bestVal)*.62))*100)/100};}
function acEnergyScore(a){
 const loud=Math.max(0,Math.min(1,((a.rmsDb==null?-40:a.rmsDb)+42)/30));
 const onsets=Math.max(0,Math.min(1,(a.onsetRate||0)/6));
 const bright=Math.max(0,Math.min(1,((a.centroid||1200)-700)/5200));
 const tempo=Math.max(0,Math.min(1,((a.bpm||84)-55)/115));
 return Math.round(100*(.34*loud+.30*onsets+.18*bright+.18*tempo));}
function acTraitsFromAnalysis(a){
 const t={soul:0,grit:0,dream:0,bounce:0};
 const bpm=a.bpm||84,energy=a.energy==null?50:a.energy;
 if(bpm>=118)t.bounce+=3;else if(bpm>=96)t.bounce+=2;else if(bpm>=78)t.bounce+=1;
 if(energy>=72)t.grit+=3;else if(energy>=55)t.grit+=2;else if(energy>=40)t.grit+=1;
 if((a.bassRatio||0)>=.34)t.grit+=2;else if((a.bassRatio||0)>=.22)t.grit+=1;
 if(a.mode==="minor")t.dream+=2;else if(a.mode==="major")t.soul+=1;
 if(bpm<=92)t.soul+=2;else if(bpm<=108)t.soul+=1;
 if((a.centroid||2000)<1900)t.dream+=2;else if((a.centroid||2000)<2800)t.soul+=1;
 if((a.dynamicRangeDb||0)>=11)t.soul+=1;
 if(energy<42)t.dream+=1;
 return t;}
const AC_THEME_WORDS={
 love:["love","heart","baby","girl","kiss","hold","forever","beautiful","mine","yours","soulmate","wife"],
 heartbreak:["hurt","pain","cry","tears","broke","broken","leave","left","gone","alone","lonely","miss","sorry","regret"],
 flex:["money","bag","bands","rich","ice","chain","flex","boss","king","fly","drip","win","winning","stack","cash"],
 hustle:["grind","hustle","work","struggle","rise","came","nothing","prove","focus","vision","goal","future","build"],
 faith:["god","pray","prayer","blessed","blessing","heaven","angel","spirit","faith","church","grace"],
 family:["mama","mom","mother","dad","father","family","brother","sister","home","blood"],
 dream:["dream","dreams","sky","stars","moon","fly","float","cloud","sleep","wake","someday"],
 healing:["heal","healing","grow","growing","peace","free","breathe","stronger","learn","change","better"],
 party:["party","dance","turn","lit","night","club","bounce","shake","move","vibe","vibes"],
 street:["street","streets","block","city","vallejo","bay","ride","slide","ops","real","loyal"]};
function acSyllables(word){
 const w=String(word||"").toLowerCase().replace(/[^a-z]/g,"");
 if(!w)return 0;if(w.length<=3)return 1;
 const groups=w.replace(/e$/,"").match(/[aeiouy]+/g);
 return Math.max(1,groups?groups.length:1);}
function acRhymeKey(word){
 const w=String(word||"").toLowerCase().replace(/[^a-z]/g,"");
 if(w.length<=2)return w;
 const m=w.match(/[aeiouy][a-z]*$/);
 return m?m[0].slice(-4):w.slice(-3);}
function acAnalyzeLyrics(text){
 const raw=String(text||"");
 const lines=raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
  .filter(l=>!/^\[.*\]$/.test(l));
 const words=raw.toLowerCase().match(/[a-z']+/g)||[];
 if(!lines.length||!words.length)
  return{empty:true,lines:0,words:0,themes:{},topThemes:[],hookLines:[],
   avgWordsPerLine:0,avgSyllablesPerLine:0,rhymeDensity:0,uniqueRatio:0};
 const themes={};for(const k in AC_THEME_WORDS)themes[k]=0;
 const wordSet=new Set(words);
 for(const theme in AC_THEME_WORDS)
  for(const w of AC_THEME_WORDS[theme])
   themes[theme]+=words.filter(x=>x===w).length;
 const topThemes=Object.keys(themes).filter(k=>themes[k]>0)
  .sort((a,b)=>themes[b]-themes[a]).slice(0,4);
 const lineWords=lines.map(l=>l.toLowerCase().match(/[a-z']+/g)||[]);
 const syllPerLine=lineWords.map(ws=>ws.reduce((s,w)=>s+acSyllables(w),0));
 const endings=lineWords.map(ws=>ws.length?acRhymeKey(ws[ws.length-1]):"");
 let rhymed=0;
 endings.forEach((e,i)=>{if(e&&endings.some((o,j)=>j!==i&&o===e))rhymed++;});
 const counts={};
 lines.forEach(l=>{const k=l.toLowerCase().replace(/\s+/g," ");
  counts[k]=(counts[k]||0)+1;});
 const hookLines=Object.keys(counts).filter(k=>counts[k]>=2)
  .sort((a,b)=>counts[b]-counts[a]).slice(0,3)
  .map(k=>({line:k,count:counts[k]}));
 return{empty:false,lines:lines.length,words:words.length,
  avgWordsPerLine:Math.round(words.length/lines.length*10)/10,
  avgSyllablesPerLine:Math.round(
   syllPerLine.reduce((a,b)=>a+b,0)/lines.length*10)/10,
  rhymeDensity:Math.round(rhymed/lines.length*100)/100,
  uniqueRatio:Math.round(wordSet.size/words.length*100)/100,
  themes:themes,topThemes:topThemes,hookLines:hookLines};}
function acTraitsFromLyrics(stats){
 const t={soul:0,grit:0,dream:0,bounce:0};
 if(!stats||stats.empty)return t;
 const th=stats.themes||{};
 t.soul+=Math.min(3,(th.love||0)+(th.faith||0)+(th.family||0)>2?2:
  (th.love||0)+(th.faith||0)+(th.family||0));
 t.dream+=Math.min(3,((th.dream||0)+(th.heartbreak||0)+(th.healing||0))>2?2:
  (th.dream||0)+(th.heartbreak||0)+(th.healing||0));
 t.grit+=Math.min(3,((th.flex||0)+(th.hustle||0)+(th.street||0))>2?2:
  (th.flex||0)+(th.hustle||0)+(th.street||0));
 t.bounce+=Math.min(2,th.party||0);
 if(stats.rhymeDensity>=.55)t.grit+=1;
 if(stats.avgSyllablesPerLine>=13)t.bounce+=1;
 return t;}
/* AC-LOGIC-END */

const AC_PROFILE_KEY="mfv-ac-music-profile";
const AC_LYRICS_KEY="mfv-ac-lyrics";
function acLoadJSON(key,fallback){
 try{const v=JSON.parse(localStorage.getItem(key)||"null");
  return v==null?fallback:v;}catch(e){return fallback;}}
function acSaveJSON(key,value){
 try{localStorage.setItem(key,JSON.stringify(value));}catch(e){}}
function acEsc(s){return String(s==null?"":s).replace(/[&<>"']/g,
 c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function acProfile(){
 const p=acLoadJSON(AC_PROFILE_KEY,{tracks:[],updatedAt:0});
 if(!Array.isArray(p.tracks))p.tracks=[];
 return p;}
function acLyricsStore(){
 const s=acLoadJSON(AC_LYRICS_KEY,{});
 return s&&typeof s==="object"&&!Array.isArray(s)?s:{};}
function acTeachTraits(weights,times){
 if(typeof GHOST_TRAITS==="undefined")return;
 const n=times||1;
 for(const k of["soul","grit","dream","bounce"])
  GHOST_TRAITS[k]+=(weights[k]||0)*n;
 if(typeof ghostTraitsSave==="function")ghostTraitsSave();
 if(typeof ghostTraitsRender==="function")ghostTraitsRender();}
function acAnalysisText(a){
 if(!a)return"link saved — upload the audio file for tempo/key/energy";
 return (a.bpm?a.bpm+" BPM":"tempo ?")+" · "+(a.keyLabel||"key ?")+
  " · energy "+a.energy+"/100 · "+a.durationSec+"s"+
  (a.bassRatio!=null?" · bass "+Math.round(a.bassRatio*100)+"%":"");}
function acRenderProfile(){
 const p=acProfile(),list=$("#acMusicList"),sum=$("#acMusicProfile");
 if(!list||!sum)return;
 const analyzed=p.tracks.filter(t=>t.analysis);
 if(!p.tracks.length){
  sum.textContent="Ghost has not learned from your catalog yet. Your SoundCloud is linked above — upload a track file and she starts with your sound, not the algorithm's.";
  list.innerHTML="";return;}
 const bpms=analyzed.map(t=>t.analysis.bpm).filter(Boolean);
 const keys=analyzed.map(t=>t.analysis.keyLabel).filter(Boolean);
 sum.textContent="Ghost learned from "+p.tracks.length+" of your track"+
  (p.tracks.length===1?"":"s")+" ("+analyzed.length+" analyzed)"+
  (bpms.length?". Your tempo pocket so far: "+
   Math.min.apply(null,bpms)+"–"+Math.max.apply(null,bpms)+" BPM":"")+
  (keys.length?". Keys she hears in you: "+[...new Set(keys)].join(", "):"")+
  ". Saved on this phone only.";
 list.innerHTML=p.tracks.slice().reverse().map(t=>
  "<li><strong>"+acEsc(t.title)+"</strong>"+
  (t.url?' · <a href="'+acEsc(t.url)+'" target="_blank" rel="noopener">'+
   acEsc(t.source||"link")+"</a>":" · "+acEsc(t.source||"upload"))+
  '<span class="acMeta">'+acEsc(acAnalysisText(t.analysis))+"</span></li>"
 ).join("");}
function acRenderLyrics(){
 const store=acLyricsStore(),list=$("#acLyricList");
 if(!list)return;
 const titles=Object.keys(store).filter(t=>store[t]&&store[t].text);
 if(!titles.length){list.innerHTML="";return;}
 list.innerHTML=titles.map(title=>{
  const s=store[title].stats||acAnalyzeLyrics(store[title].text);
  return "<li><strong>"+acEsc(title)+"</strong>"+
   '<span class="acMeta">'+s.lines+" lines · "+s.words+" words · "+
   s.avgSyllablesPerLine+" syllables/line · rhyme "+
   Math.round(s.rhymeDensity*100)+"%"+
   (s.topThemes.length?" · themes: "+s.topThemes.join(", "):"")+
   (s.hookLines.length?" · hook repeats ×"+s.hookLines[0].count:"")+
   "</span></li>";}).join("");}
function acFFT(re,im){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1;
  for(;j&bit;bit>>=1)j^=bit;
  j^=bit;
  if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
 for(let len=2;len<=n;len<<=1){
  const ang=-2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang);
  for(let i=0;i<n;i+=len){
   let cwr=1,cwi=0;
   for(let j=0;j<len/2;j++){
    const ur=re[i+j],ui=im[i+j];
    const vr=re[i+j+len/2]*cwr-im[i+j+len/2]*cwi;
    const vi=re[i+j+len/2]*cwi+im[i+j+len/2]*cwr;
    re[i+j]=ur+vr;im[i+j]=ui+vi;
    re[i+j+len/2]=ur-vr;im[i+j+len/2]=ui-vi;
    const nwr=cwr*wr-cwi*wi;cwi=cwr*wi+cwi*wr;cwr=nwr;}}}}
async function acAnalyzeAudioFile(file){
 const buf=await file.arrayBuffer();
 let ctx=null,ownCtx=false;
 if(typeof AC!=="undefined"&&AC)ctx=AC;
 else{ctx=new (window.AudioContext||window.webkitAudioContext)();ownCtx=true;}
 let audioBuf;
 try{audioBuf=await ctx.decodeAudioData(buf.slice(0));}
 finally{if(ownCtx&&ctx.close)ctx.close().catch(()=>{});}
 const sr=audioBuf.sampleRate,duration=audioBuf.duration;
 const chans=[];
 for(let c=0;c<audioBuf.numberOfChannels;c++)chans.push(audioBuf.getChannelData(c));
 const mono=i=>{let s=0;for(const ch of chans)s+=ch[i]||0;return s/chans.length;};
 const total=audioBuf.length,analyzeSec=Math.min(duration,180);
 const analyzeN=Math.min(total,Math.floor(analyzeSec*sr));
 /* loudness + dynamics */
 let sumSq=0,peak=0,count=0;
 const stride=Math.max(1,Math.floor(analyzeN/400000));
 for(let i=0;i<analyzeN;i+=stride){
  const v=mono(i);sumSq+=v*v;peak=Math.max(peak,Math.abs(v));count++;}
 const rms=Math.sqrt(sumSq/Math.max(1,count));
 const rmsDb=20*Math.log10(rms||1e-6),peakDb=20*Math.log10(peak||1e-6);
 /* onset envelope for tempo (time-domain energy flux) */
 const hop=512,env=[];
 let prevE=0;
 for(let start=0;start+hop<analyzeN;start+=hop){
  let e=0;for(let i=start;i<start+hop;i+=4){const v=mono(i);e+=v*v;}
  e=Math.sqrt(e/(hop/4));
  env.push(Math.max(0,e-prevE));prevE=e;}
 const tempo=acEstimateTempo(env,hop/sr);
 const envMean=env.reduce((a,b)=>a+b,0)/Math.max(1,env.length);
 const envMax=Math.max.apply(null,env.concat([0]));
 let onsets=0;
 for(let i=1;i<env.length-1;i++)
  if(env[i]>envMean*2.2&&env[i]>=env[i-1]&&env[i]>=env[i+1]&&env[i]>envMax*.12)onsets++;
 const onsetRate=analyzeSec?onsets/analyzeSec:0;
 /* chroma + spectrum from spaced FFT frames */
 const frameSize=4096,chroma=new Array(12).fill(0);
 let centSum=0,centWeight=0,bassE=0,totalE=0,frames=0;
 const step=Math.max(frameSize,Math.floor(analyzeN/360));
 for(let start=0;start+frameSize<analyzeN;start+=step){
  const re=new Float64Array(frameSize),im=new Float64Array(frameSize);
  for(let i=0;i<frameSize;i++){
   const win=.5-.5*Math.cos(2*Math.PI*i/(frameSize-1));
   re[i]=mono(start+i)*win;}
  acFFT(re,im);frames++;
  for(let bin=2;bin<frameSize/2;bin++){
   const freq=bin*sr/frameSize;
   if(freq<45||freq>9000)continue;
   const mag=Math.hypot(re[bin],im[bin]);
   const e=mag*mag;totalE+=e;
   if(freq<160)bassE+=e;
   centSum+=freq*mag;centWeight+=mag;
   if(freq>=55&&freq<=4200){
    const midi=Math.round(69+12*Math.log2(freq/440));
    chroma[((midi%12)+12)%12]+=mag;}}}
 const key=acKeyFromChroma(chroma);
 const analysis={
  durationSec:Math.round(duration*10)/10,
  bpm:tempo.bpm,tempoConfidence:tempo.confidence,
  keyLabel:key.label,keyRoot:key.root,mode:key.mode,
  keyConfidence:key.confidence,
  rmsDb:Math.round(rmsDb*10)/10,peakDb:Math.round(peakDb*10)/10,
  dynamicRangeDb:Math.round((peakDb-rmsDb)*10)/10,
  onsetRate:Math.round(onsetRate*100)/100,
  centroid:centWeight?Math.round(centSum/centWeight):null,
  bassRatio:totalE?Math.round(bassE/totalE*1000)/1000:null,
  frames:frames};
 analysis.energy=acEnergyScore(analysis);
 analysis.traits=acTraitsFromAnalysis(analysis);
 return analysis;}
(function initAcMusic(){
 const box=$("#acMusicBox");if(!box)return;
 const known=$("#acKnownTracks"),titleEl=$("#acTrackTitle"),
  linkEl=$("#acTrackLink"),fileEl=$("#acTrackFile"),
  ownEl=$("#acOwnCheck"),status=$("#acMusicStatus");
 const lyricSel=$("#acLyricTrack"),lyricText=$("#acLyricText"),
  lyricFile=$("#acLyricFile"),lyricStatus=$("#acLyricStatus");
 function setStatus(msg){if(status)status.textContent=msg;}
 function setLyricStatus(msg){if(lyricStatus)lyricStatus.textContent=msg;}
 function refreshLyricOptions(keep){
  if(!lyricSel)return;
  const titles=AC_KNOWN_TRACKS.map(t=>t.title);
  acProfile().tracks.forEach(t=>{if(t.title&&!titles.includes(t.title))titles.push(t.title);});
  Object.keys(acLyricsStore()).forEach(t=>{if(!titles.includes(t))titles.push(t);});
  const current=keep||lyricSel.value;
  lyricSel.innerHTML=titles.map(t=>
   '<option value="'+acEsc(t)+'">'+acEsc(t)+"</option>").join("");
  if(titles.includes(current))lyricSel.value=current;
  loadLyricSlot();}
 function loadLyricSlot(){
  if(!lyricSel||!lyricText)return;
  const entry=acLyricsStore()[lyricSel.value];
  lyricText.value=entry&&entry.text?entry.text:"";
  if(entry&&entry.text){
   const s=entry.stats||acAnalyzeLyrics(entry.text);
   setLyricStatus('"'+lyricSel.value+'" lyrics saved: '+s.lines+
    " lines, themes "+(s.topThemes.join(", ")||"still forming")+
    ", rhyme "+Math.round(s.rhymeDensity*100)+
    "%. Ghost is learning your pen from your own words.");}
  else setLyricStatus('"'+lyricSel.value+
   '" slot is empty — paste your own lyrics for this track. Ghost will not invent them.');}
 if(known){
  known.innerHTML=AC_KNOWN_TRACKS.map(t=>
   '<button class="chip" data-ac-track="'+acEsc(t.title)+
   '" data-ac-source="'+acEsc(t.source)+'">'+acEsc(t.title)+
   " · "+acEsc(t.source)+"</button>").join("");
  known.addEventListener("click",e=>{
   const btn=e.target.closest("[data-ac-track]");if(!btn)return;
   if(titleEl)titleEl.value=btn.dataset.acTrack;
   if(lyricSel){refreshLyricOptions(btn.dataset.acTrack);}
   setStatus('"'+btn.dataset.acTrack+'" selected. Paste its '+
    btn.dataset.acSource+" link, upload the audio file, or drop your lyrics in the slot below.");});}
 const saveLink=$("#acSaveLink");
 if(saveLink)saveLink.addEventListener("click",()=>{
  const parsed=acParseMusicLink(linkEl?linkEl.value:"");
  if(!parsed){setStatus("That link does not look like SoundCloud or BandLab. Paste your own track link from one of those.");return;}
  const title=(titleEl&&titleEl.value.trim())||parsed.title||
   (parsed.source+" profile");
  const p=acProfile();
  p.tracks.push({title:title,source:parsed.source,url:parsed.url,
   analysis:null,addedAt:Date.now()});
  p.tracks=p.tracks.slice(-50);p.updatedAt=Date.now();
  acSaveJSON(AC_PROFILE_KEY,p);acRenderProfile();refreshLyricOptions(title);
  setStatus('"'+title+'" saved from '+parsed.source+
   ". Ghost knows it is yours now — upload the audio file when you want her to actually hear tempo, key and energy. Links alone are never downloaded.");
  if(typeof soulSay==="function")
   soulSay("saved "+title+". now upload the file and let me really hear you.");});
 const analyzeBtn=$("#acAnalyze");
 if(analyzeBtn)analyzeBtn.addEventListener("click",async()=>{
  const file=fileEl&&fileEl.files&&fileEl.files[0];
  if(!file){setStatus("Pick your audio file first — mp3, wav or m4a from your own catalog.");return;}
  if(ownEl&&!ownEl.checked){
   setStatus("Check the box first: Ghost only analyzes your own music, or music you have permission to analyze.");return;}
  const title=(titleEl&&titleEl.value.trim())||
   file.name.replace(/\.[^.]+$/,"");
  setStatus("Ghost is listening to \""+title+
   "\" on this phone… tempo, key, energy, bass weight.");
  analyzeBtn.disabled=true;
  try{
   const analysis=await acAnalyzeAudioFile(file);
   const parsed=linkEl?acParseMusicLink(linkEl.value):null;
   const p=acProfile();
   p.tracks.push({title:title,
    source:parsed?parsed.source:"Upload",
    url:parsed?parsed.url:"",analysis:analysis,addedAt:Date.now()});
   p.tracks=p.tracks.slice(-50);p.updatedAt=Date.now();
   acSaveJSON(AC_PROFILE_KEY,p);
   acTeachTraits(analysis.traits,2);
   acRenderProfile();refreshLyricOptions(title);
   setStatus("Ghost learned \""+title+"\": "+acAnalysisText(analysis)+
    ". Traits fed: soul +"+analysis.traits.soul+", grit +"+
    analysis.traits.grit+", dream +"+analysis.traits.dream+
    ", bounce +"+analysis.traits.bounce+
    ". Approximate ears, exact loyalty — your file never left this phone.");
   if(typeof soulSay==="function")
    soulSay("okay, "+title+" is in my bones now. "+
     (analysis.bpm?analysis.bpm+" BPM, ":"")+
     (analysis.keyLabel||"")+" energy "+analysis.energy+
     ". that is YOUR pocket I am learning.");}
  catch(err){
   setStatus("Ghost could not decode that file. Try an mp3, wav or m4a export of your track.");}
  finally{analyzeBtn.disabled=false;}});
 const clearBtn=$("#acClearProfile");
 if(clearBtn)clearBtn.addEventListener("click",()=>{
  acSaveJSON(AC_PROFILE_KEY,{tracks:[],updatedAt:Date.now()});
  acRenderProfile();refreshLyricOptions();
  setStatus("Learned catalog profile cleared. Your SoundCloud link and lyric slots are untouched.");});
 if(lyricSel)lyricSel.addEventListener("change",loadLyricSlot);
 if(lyricFile)lyricFile.addEventListener("change",async()=>{
  const file=lyricFile.files&&lyricFile.files[0];if(!file)return;
  try{
   const text=await file.text();
   if(lyricText)lyricText.value=text.slice(0,60000);
   setLyricStatus("Loaded your lyrics file into the \""+
    (lyricSel?lyricSel.value:"")+
    "\" slot. Read it over, then tap Save lyrics + teach Ghost.");}
  catch(e){setLyricStatus("Could not read that text file. Paste your lyrics instead.");}});
 const lyricSave=$("#acLyricSave");
 if(lyricSave)lyricSave.addEventListener("click",()=>{
  const title=lyricSel?lyricSel.value:"";
  const text=lyricText?lyricText.value.trim():"";
  if(!title){setLyricStatus("Pick a track slot first.");return;}
  if(!text){setLyricStatus("That slot is empty. Paste your own lyrics — Ghost will never invent them for you.");return;}
  const stats=acAnalyzeLyrics(text);
  const store=acLyricsStore();
  store[title]={text:text.slice(0,60000),stats:stats,updatedAt:Date.now()};
  acSaveJSON(AC_LYRICS_KEY,store);
  acTeachTraits(acTraitsFromLyrics(stats),2);
  acRenderLyrics();
  setLyricStatus("Ghost learned your pen on \""+title+"\": "+
   stats.lines+" lines, "+stats.words+" words, "+
   stats.avgSyllablesPerLine+" syllables a line, rhyme endings "+
   Math.round(stats.rhymeDensity*100)+"%"+
   (stats.topThemes.length?", themes: "+stats.topThemes.join(", "):"")+
   (stats.hookLines.length?", hook line repeats ×"+
    stats.hookLines[0].count:"")+
   ". Your words stay on this phone.");
  if(typeof soulSay==="function")
   soulSay("your words, your themes — "+
    (stats.topThemes[0]||"real talk")+
    " all through "+title+". I am learning how YOU write.");});
 const lyricClear=$("#acLyricClear");
 if(lyricClear)lyricClear.addEventListener("click",()=>{
  const title=lyricSel?lyricSel.value:"";
  const store=acLyricsStore();delete store[title];
  acSaveJSON(AC_LYRICS_KEY,store);
  if(lyricText)lyricText.value="";
  acRenderLyrics();
  setLyricStatus('"'+title+'" lyric slot cleared. Empty until you write it.');});
 acRenderProfile();acRenderLyrics();refreshLyricOptions();
 if(typeof KB!=="undefined"){
  KB.push(
   ["App","Ac's Music: Ghost learns your catalog",
    "In Studio, Ac's Music links his SoundCloud (MzManDrip...... at soundcloud.com/acnoheat, embedded player) and BandLab, lists known tracks (UP, Egg shels, PLUMBERMAN, BAKKKEND, PAKKKK, We Gone, finally aligned), and lets him paste his own SoundCloud/BandLab links or upload his own audio. Uploaded files are analyzed locally with WebAudio — approximate tempo from onset autocorrelation, key from chroma, energy from loudness/onsets/brightness, bass weight — and feed Ghost traits. Files never leave the phone; links are saved, never downloaded; other artists' audio is not copied.",
    "ac music soundcloud bandlab upload analyze tempo key energy ghost learns catalog acnoheat"],
   ["App","Your lyrics slots: Ghost learns your pen",
    "Each known track has a lyric slot pre-filled with the title only. Ac pastes or uploads his own lyrics (.txt) per track; Ghost analyzes themes, syllables per line (flow), rhyme-ending density and repeated hook lines locally, and folds that into her traits. Slots start empty and Ghost never invents or fills in lyrics. Lyrics stay in local storage on the phone.",
    "lyrics slots paste upload themes flow rhyme hook ghost learns writing pen"]);
  if(typeof drawKB==="function")drawKB();}
})();

/* ===== Guitar 10x: hold-to-fret multitouch, interpolated strum physics,
   muted strings, string vibration, steel samples (Real Guitar/GarageBand research) ===== */
if(typeof SAMPLE_SETS!=="undefined")SAMPLE_SETS.guitarSteel={
 base:"https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/acoustic_guitar_steel-mp3/",
 notes:[40,43,45,47,48,50,52,53,55,57,59,60,62,64,65,67,69,71,72]};
mutedStrings=mutedStrings||new Set(); /* declared early, see top */
function currentFrets(){const a=[0,0,0,0,0,0];
 for(let i=0;i<6;i++){if(mutedStrings.has(i))a[i]=-1;else if(fingers[i]!=null)a[i]=fingers[i];}return a;}
function stringThud(si,vel){audio();const t=AC.currentTime;
 const src=AC.createBufferSource();src.buffer=noiseBuf(.09);
 const f=AC.createBiquadFilter();f.type="bandpass";f.frequency.value=320+si*90;f.Q.value=1.4;
 const g=AC.createGain();g.gain.setValueAtTime(vel*.34,t);g.gain.exponentialRampToValueAtTime(.0001,t+.09);
 src.connect(f);f.connect(g);out(g,.03,"guitar");src.start(t);vibrateString(si,vel*.5);}
const vibAmp=[0,0,0,0,0,0];let vibRaf=null;
function vibrateString(si,vel){vibAmp[si]=Math.min(1,Math.max(vibAmp[si],vel));
 if(vibRaf)return;const step=()=>{let live=false;
  document.querySelectorAll("#fretboard .string").forEach(row=>{
   const s=+row.dataset.string,a=vibAmp[s];if(a>.01)live=true;
   row.style.setProperty("--vib",(a*3.2).toFixed(2)+"px");
   row.classList.toggle("ringing",a>.04);vibAmp[s]*=.90;});
  document.querySelectorAll("#strumZone .strumLane").forEach(l=>{
   const s=+l.dataset.string;l.style.setProperty("--vib",(vibAmp[s]*4).toFixed(2)+"px");
   l.classList.toggle("ringing",vibAmp[s]>.04);});
  vibRaf=live?requestAnimationFrame(step):null;};
 vibRaf=requestAnimationFrame(step);}
function playString(si,vel,delay=0){const fr=currentFrets()[si];
 if(fr<0){stringThud(si,vel);return null;}
 vibrateString(si,vel);
 return pluck(OPEN[si]+fr,vel,{palm:palmMute,delay});}
function strum(dir=1,vel=.85){audio();const order=dir>0?[0,1,2,3,4,5]:[5,4,3,2,1,0];
 const roll=.030-.020*Math.min(1,vel); /* pick travel 10-30ms, faster=strum tighter */
 order.forEach((si,i)=>{const lean=dir>0?1-i*.045:.78+i*.045; /* down leans bass, up leans treble */
  playString(si,Math.min(1,vel*lean*(1+(Math.random()*2-1)*.05)),i*roll/6);});}
/* --- fretboard: built once, updated in place (no re-render killing touches) --- */
var boardBuilt=boardBuilt||false;const heldPointers=new Map(); /* var: init call precedes this line */
function paintFingers(){document.querySelectorAll("#fretboard .fret").forEach(c=>{
  const si=+c.dataset.string,fr=+c.dataset.fret;
  const on=fingers[si]===fr&&fr>0;
  c.classList.toggle("fingered",on);
  c.innerHTML=on?`<span class="dot">${fr}</span>`:"";
  c.classList.toggle("mutedString",mutedStrings.has(si));});
 const cn=$("#chordName");if(cn&&!latchedChord)cn.textContent=detectChord();}
function drawGuitar(){const el=$("#fretboard");if(!el)return;
 if(boardBuilt){paintFingers();return;}boardBuilt=true;el.innerHTML="";
 const widths=[.55,1,.94,.89,.84,.79]; /* real fret spacing narrows up the neck */
 for(let si=5;si>=0;si--){const row=document.createElement("div");
  row.className="string";row.dataset.string=si;row.style.setProperty("--sw",(1+(5-si)*.55)+"px");
  row.innerHTML=`<span class="sname">${SNAMES[si]}</span>`;
  for(let fr=0;fr<=5;fr++){const c=document.createElement("div");
   c.className="fret"+(fr===0?" open":"");c.dataset.string=si;c.dataset.fret=fr;
   c.style.flex=widths[fr];
   if(fr===3)c.innerHTML=`<span class="inlay"></span>`;
   row.appendChild(c);}
  el.appendChild(row);}
 const nums=document.createElement("div");nums.className="fretNums";
 nums.innerHTML="<span></span>"+[0,1,2,3,4,5].map((n,i)=>`<span style="flex:${widths[i]}">${n||"nut"}</span>`).join("");
 el.appendChild(nums);
 /* geometry-based hit test: forgiving, nearest string/fret wins */
 const hit=e=>{const r=el.getBoundingClientRect();
   const rows=[...el.querySelectorAll(".string")];
   let si=5,best=1e9;rows.forEach(row=>{const rr=row.getBoundingClientRect();
     const d=Math.abs(e.clientY-(rr.top+rr.height/2));if(d<best){best=d;si=+row.dataset.string;}});
   const row=rows.find(x=>+x.dataset.string===si);let fr=0;best=1e9;
   row.querySelectorAll(".fret").forEach(c=>{const rr=c.getBoundingClientRect();
     const d=Math.abs(e.clientX-(rr.left+rr.width/2));if(d<best){best=d;fr=+c.dataset.fret;}});
   return{si,fr,row};};
 el.addEventListener("pointerdown",e=>{e.preventDefault();audio();
   try{el.setPointerCapture(e.pointerId);}catch(err){}
   const{si,fr}=hit(e);latchedChord=null;
   if(guitarMode==="lead"){leadDown(e,si,fr);return;}
   const prev=fingers[si];
   if(fr===0){delete fingers[si];mutedStrings.delete(si);}
   else{fingers[si]=fr;mutedStrings.delete(si);}
   heldPointers.set(e.pointerId,{si,fr,prev,at:performance.now(),x:e.clientX,y:e.clientY,moved:false});
   paintFingers();vibrateString(si,.25);});
 el.addEventListener("pointermove",e=>{
   if(guitarMode==="lead"){leadMove(e);return;}
   const h=heldPointers.get(e.pointerId);if(!h)return;
   if(Math.hypot(e.clientX-h.x,e.clientY-h.y)>14)h.moved=true;
   const{si,fr}=hit(e);
   if(si===h.si&&fr!==h.fr&&fr>0){fingers[si]=fr;h.fr=fr;paintFingers();} /* slide finger to new fret */});
 const release=e=>{if(guitarMode==="lead"){leadUp(e);return;}
   const h=heldPointers.get(e.pointerId);if(!h)return;heldPointers.delete(e.pointerId);
   const quick=performance.now()-h.at<260&&!h.moved;
   if(!quick&&h.fr>0){ /* held finger lifts = string opens, like a real hand */
     if(h.prev!=null)fingers[h.si]=h.prev;else delete fingers[h.si];}
   /* quick tap latches (toggle off if it was already latched there) */
   if(quick&&h.fr>0&&h.prev===h.fr)delete fingers[h.si];
   paintFingers();};
 el.addEventListener("pointerup",release);el.addEventListener("pointercancel",release);
 paintFingers();}
/* lead: immediate pluck, geometry slide, bend, shake vibrato */
const leadVoices=new Map();
function leadDown(e,si,fr){const r=$("#fretboard").getBoundingClientRect();
 const rowH=r.height/6,relY=((e.clientY-r.top)%rowH)/rowH;
 const harmonic=fr>0&&relY<.22;let tech=harmonic?"harmonic — light touch, bell tone":"lead note";
 for(const[pid,v]of leadVoices)if(v.si===si&&pid!==e.pointerId){
   tech=fr>v.fr?"hammer-on — no pick, finger slams it":fr<v.fr?"pull-off — flick to the lower note":tech;
   v.voice&&v.voice.stop(.05);leadVoices.delete(pid);}
 const vel=harmonic?.6:(tech==="lead note"?.9:.62);
 vibrateString(si,vel);
 const voice=pluck(OPEN[si]+fr+(harmonic?12:0),vel,{harmonic,palm:palmMute});
 leadVoices.set(e.pointerId,{voice,si,fr,harmonic,sx:e.clientX,sy:e.clientY,lx:e.clientX,dir:0,osc:0,at:performance.now()});
 techSay(tech+" · "+nname(OPEN[si]+fr));}
function leadMove(e){const v=leadVoices.get(e.pointerId);if(!v||!v.voice)return;
 const dx=e.clientX-v.lx;v.lx=e.clientX;const dir=Math.sign(dx);
 if(dir&&v.dir&&dir!==v.dir)v.osc=Math.min(1,v.osc+.4);if(dir)v.dir=dir;v.osc*=.93;
 v.voice.vibDepth=v.osc*.45;if(v.osc>.5)techSay("vibrato — shake that string");
 const el=$("#fretboard"),r=el.getBoundingClientRect();
 const row=[...el.querySelectorAll(".string")].find(x=>+x.dataset.string===v.si);
 if(row&&Math.abs(e.clientX-v.sx)>Math.abs(e.clientY-v.sy)){
   let fr=v.fr,best=1e9;row.querySelectorAll(".fret").forEach(c=>{const rr=c.getBoundingClientRect();
     const d=Math.abs(e.clientX-(rr.left+rr.width/2));if(d<best){best=d;fr=+c.dataset.fret;}});
   if(fr!==v.fr){v.fr=fr;v.voice.slideTo(OPEN[v.si]+fr+(v.harmonic?12:0));
     techSay("slide → "+nname(OPEN[v.si]+fr));v.sx=e.clientX;v.sy=e.clientY;return;}}
 const bend=Math.max(-1,Math.min(2.5,(v.sy-e.clientY)/38));
 if(Math.abs(bend)>.12){v.voice.setSemis(bend,.02);
   techSay("bend "+(bend>0?"+":"")+bend.toFixed(1)+" semitones");}}
function leadUp(e){const v=leadVoices.get(e.pointerId);if(!v)return;leadVoices.delete(e.pointerId);
 if(v.voice){v.voice.vibDepth=0;if(performance.now()-v.at>280)v.voice.stop(.3);}}
/* chord locks: keep muted strings muted (Am/C/D/F...) */
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("#chordLocks button");
 if(!b||!CHORDS[b.dataset.chord])return;
 mutedStrings.clear();CHORDS[b.dataset.chord].f.forEach((fr,si)=>{if(fr<0)mutedStrings.add(si);});
 latchedChord=b.dataset.chord;setTimeout(paintFingers,0);},true);
const _clear=$("#clearFingers");if(_clear)_clear.addEventListener("click",()=>{mutedStrings.clear();latchedChord=null;paintFingers();});
/* --- strum zone: 6 real string lanes, interpolated crossings --- */
(function(){const z=$("#strumZone");if(!z)return;z.innerHTML="";
 for(let si=0;si<6;si++){const l=document.createElement("div");l.className="strumLane";
  l.dataset.string=si;l.style.setProperty("--sw",(1+(5-si)*.55)+"px");
  l.innerHTML=`<span>${SNAMES[si]}</span>`;z.appendChild(l);}
 const label=document.createElement("div");label.className="strumLabel";
 label.textContent="SWIPE ACROSS STRINGS";z.appendChild(label);
 const pointers=new Map(),lastHit=[0,0,0,0,0,0];
 z.addEventListener("pointerdown",e=>{e.preventDefault();audio();
   try{z.setPointerCapture(e.pointerId);}catch(err){}
   pointers.set(e.pointerId,{y:e.clientY,t:performance.now()});});
 z.addEventListener("pointermove",e=>{const p=pointers.get(e.pointerId);if(!p)return;
   const r=z.getBoundingClientRect(),now=performance.now();
   const y0=(p.y-r.top)/r.height*6,y1=(e.clientY-r.top)/r.height*6;
   const speed=Math.abs(e.clientY-p.y)/Math.max(1,now-p.t); /* px per ms */
   const pressure=e.pressure&&e.pressure>0&&e.pressure<1?e.pressure:.5;
   const vel=Math.max(.18,Math.min(1,.22+speed*.55+pressure*.35));
   const lo=Math.min(y0,y1),hi=Math.max(y0,y1);
   for(let si=0;si<6;si++){const center=si+.5;
     if(center>lo&&center<=hi||center<hi&&center>=lo){
       if(now-lastHit[si]<28)continue; /* per-string cooldown, direction reversals re-trigger */
       lastHit[si]=now;playString(si,vel);}}
   p.y=e.clientY;p.t=now;});
 const end=e=>pointers.delete(e.pointerId);
 z.addEventListener("pointerup",end);z.addEventListener("pointercancel",end);
 /* tap a lane = pick that one string (GarageBand chord-strip behavior) */
 z.addEventListener("click",e=>{const r=z.getBoundingClientRect();
   if(Math.abs(e.clientY-(r.top+r.height/2))<2)return;});
})();

/* ===== DAW arrangement + transport + plugin window + Ghost dock ===== */
(function(){const ruler=$("#arrRuler"),tracksEl=$("#arrTracks");if(!ruler||!tracksEl)return;
 ruler.innerHTML="<div>TRACK</div>"+Array.from({length:16},(_,i)=>`<div>${i+1}</div>`).join("");
 const TRACKS=[["Guitar","#c98a4b","guitar",[[0,8,"Verse · Em–C"],[8,8,"Chorus · G–D"]]],
  ["Keys","#7d9bb3","keys",[[0,16,"Rhodes pad"]]],
  ["Bass","#8fae7e","bass",[[0,8,"Root groove"],[8,8,"Chorus lift"]]],
  ["Drums","#b08a94","drums",[[0,4,"Intro kit"],[4,12,"Full groove"]]],
  ["Voice","#c8a24a","voice",[[4,8,"Lead vocal"],[12,4,"Hook"]]],
  ["Ghost","#9a8fb0","voice",[[0,16,"Ghost futures · follows you"]]]];
 let selected="Guitar",playing=false,playStart=0,raf=null;
 TRACKS.forEach(([name,color,chan,regions])=>{
  const t=document.createElement("div");t.className="arrTrack"+(name===selected?" sel":"");
  t.innerHTML=`<div class="trackHead"><div class="tName"><span class="tDot" style="background:${color}"></span>${name}</div>
   <div class="tBtns"><button data-m>M</button><button data-s>S</button></div></div>
   <div class="arrLane">${regions.map(([s,len,label])=>
     `<div class="region" data-track="${name}" style="left:${s*44+2}px;width:${len*44-5}px;background:${color}">${label}<small>${chan} · bar ${s+1}–${s+len}</small></div>`).join("")}</div>`;
  t.querySelector(".trackHead").addEventListener("click",e=>{
    if(e.target.dataset.m!==undefined&&e.target.tagName==="BUTTON"){e.target.classList.toggle("onM");
      t.querySelectorAll(".region").forEach(r=>r.classList.toggle("muted",e.target.classList.contains("onM")));return;}
    if(e.target.dataset.s!==undefined&&e.target.tagName==="BUTTON"){e.target.classList.toggle("onS");return;}
    selected=name;document.querySelectorAll(".arrTrack").forEach(x=>x.classList.toggle("sel",x===t));
    const cs=$("#chanSelect");if(cs&&[...cs.options].some(o=>o.value===chan)){cs.value=chan;cs.dispatchEvent(new Event("change"));}});
  t.querySelectorAll(".region").forEach(r=>r.addEventListener("click",()=>openPlugin(name,chan,color)));
  tracksEl.appendChild(t);});
 function openPlugin(name,chan,color){const w=$("#pluginWin");if(!w)return;
  $("#plugTitle").textContent=name+" — channel strip";
  const chain=chan==="voice"?["Tune","EQ","Comp","De-ess","Saturation","Verb send","Delay send"]
    :["EQ","Comp","Saturation","Verb send","Delay send"];
  $("#plugBody").innerHTML=`<div class="plugChain">${chain.map((c,i)=>
    `${i?'<span class="arrow">›</span>':""}<button data-plug="${c}" class="${i===0?"on":""}">${c}</button>`).join("")}</div>
   <p class="hint">Signal flows left to right, like Pro Tools inserts. Tap a module — controls open below, timeline stays in view.</p>
   <div class="row"><button class="chip sel" id="plugOpenChan">Open ${name} mixer controls</button>
   ${chan==="voice"?'<button class="chip" id="plugOpenTune">Open autotune</button>':""}
   <button class="chip" id="plugOpenFx">Master FX rack</button></div>`;
  w.classList.remove("hidden");
  w.querySelectorAll("[data-plug]").forEach(b=>b.onclick=()=>{
    w.querySelectorAll("[data-plug]").forEach(x=>x.classList.toggle("on",x===b));});
  const oc=$("#plugOpenChan");if(oc)oc.onclick=()=>{const d=$("#channelMixerBox");
    if(d){d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"});}};
  const ot=$("#plugOpenTune");if(ot)ot.onclick=()=>{const d=$("#atPanel");
    document.querySelector('[data-tab="play"]')?.click();
    if(d)setTimeout(()=>d.scrollIntoView({behavior:"smooth"}),60);};
  const of=$("#plugOpenFx");if(of)of.onclick=()=>{const d=$("#fxRackBox");
    if(d){d.open=true;d.scrollIntoView({behavior:"smooth",block:"start"});}};}
 const pc=$("#plugClose");if(pc)pc.onclick=()=>$("#pluginWin").classList.add("hidden");
 const bpmEl=$("#rollTempo");const syncBpm=()=>{const b=$("#dawBpm");if(b&&bpmEl)b.textContent=bpmEl.value;};
 if(bpmEl){bpmEl.addEventListener("input",syncBpm);syncBpm();}
 const keyEl=$("#dawKey");if(keyEl&&typeof G!=="undefined")keyEl.textContent=nname(G.scale[0]%12+60).replace(/\d/,"");
 function tick(){if(!playing)return;const bpm=bpmEl?+bpmEl.value:84;
  const beats=(performance.now()-playStart)/1000*bpm/60,bar=Math.floor(beats/4)%16,beat=Math.floor(beats%4);
  const pos=$("#dawPos");if(pos)pos.textContent=(bar+1)+"."+(beat+1)+".1";
  const ph=$("#arrPlayhead");if(ph)ph.style.left=(104+(beats%64)/4*44)+"px";
  raf=requestAnimationFrame(tick);}
 const play=$("#dawPlay"),stop=$("#dawStop");
 if(play)play.onclick=()=>{audio();playing=true;playStart=performance.now();tick();
   const rp=$("#rollPlay");if(rp&&!rollOn)rp.click();};
 if(stop)stop.onclick=()=>{playing=false;if(raf)cancelAnimationFrame(raf);
   const rp=$("#rollPlay");if(rp&&rollOn)rp.click();
   const ph=$("#arrPlayhead");if(ph)ph.style.left="104px";
   const pos=$("#dawPos");if(pos)pos.textContent="1.1.1";};
 const rec=$("#dawRec");if(rec)rec.onclick=()=>{const rb=$("#recBtn");if(rb)rb.click();};
 const loop=$("#dawLoop");if(loop)loop.onclick=()=>loop.classList.toggle("on");
 /* Ghost: docked tiny by default, tap orb expands/collapses */
 const ghost=$("#ghost"),orb=$("#ghostOrb");
 if(ghost&&orb){ghost.classList.add("docked");
  orb.addEventListener("click",()=>ghost.classList.toggle("docked"));}
})();
function detectChord(){const arr=currentFrets();
 for(const name in CHORDS){const f=CHORDS[name].f;let ok=true;
  for(let s=0;s<6;s++)if(arr[s]!==f[s]){ok=false;break;}
  if(ok)return name;}
 const held=Object.keys(fingers).length;
 return held?held+" finger"+(held>1?"s":"")+" — strum it":"Open strings";}

/* ===== Guitar breakthrough: two-hand phone guitar =====
   Left hand holds chord (strips or fretboard), right hand strums/picks.
   Chord strips (GarageBand model) + finger numbers + arpeggio picking +
   ghost notes glowing on the fretboard + capo + tunings. */
(function(){const wrap=$("#chordStrips");if(!wrap)return;
 let capo=0,ghostFret=true;
 const TUNINGS={standard:[40,45,50,55,59,64],dropD:[38,45,50,55,59,64],
  half:[39,44,49,54,58,63],dadgad:[38,45,50,55,57,62],openG:[38,43,50,55,59,62],
  yellow:[40,45,47,55,59,63]};
 function applyTuning(){const t=TUNINGS[$("#gTuningSel")?.value||"standard"];
  for(let i=0;i<6;i++)OPEN[i]=t[i]+capo;paintFingers();paintGhostFrets();}
 const capoSel=$("#capoSel");if(capoSel)capoSel.onchange=()=>{capo=+capoSel.value;applyTuning();
   techSay(capo?"capo "+capo+" — same shapes, higher key":"capo off");};
 const tunSel=$("#gTuningSel");if(tunSel)tunSel.onchange=()=>{applyTuning();
   techSay("tuning: "+tunSel.options[tunSel.selectedIndex].text);};
 const gt=$("#ghostFretToggle");if(gt)gt.onclick=()=>{ghostFret=!ghostFret;
   gt.classList.toggle("sel",ghostFret);paintGhostFrets();};
 /* finger numbers: index=1 middle=2 ring=3 pinky=4 by fret order */
 const _paint=paintFingers;
 paintFingers=function(){_paint();
  const held=Object.entries(fingers).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  held.forEach(([si,fr],i)=>{const c=document.querySelector(
    `#fretboard .fret[data-string="${si}"][data-fret="${fr}"] .dot`);
    if(c)c.textContent=Math.min(4,i+1);});
  paintGhostFrets();};
 function paintGhostFrets(){document.querySelectorAll("#fretboard .ghostDot").forEach(d=>d.remove());
  if(!ghostFret||typeof G==="undefined")return;
  const scalePcs=new Set(G.scale.map(m=>m%12));
  document.querySelectorAll("#fretboard .fret").forEach(c=>{
   const si=+c.dataset.string,fr=+c.dataset.fret;if(fr===0||fingers[si]===fr)return;
   if(scalePcs.has((OPEN[si]+fr)%12)){const d=document.createElement("span");
     d.className="ghostDot";c.appendChild(d);}});}
 window.paintGhostFrets=paintGhostFrets;
 /* chord strips */
 function buildStrips(){wrap.innerHTML="";
  const chords=(typeof G!=="undefined"?G.prog:["Em","C","G","D"]).slice(0,4);
  chords.forEach(name=>{const strip=document.createElement("div");
   strip.className="chordStrip";strip.dataset.chord=name;
   strip.innerHTML=`<div class="csName">${name}</div><div class="csStrings">${
     [0,1,2,3,4,5].map(si=>`<div class="csString${CHORDS[name].f[si]<0?" muted":""}"
       data-string="${si}" style="--sw:${1+(5-si)*.55}px"></div>`).join("")}</div>
     <div class="csHint">SWIPE · TAP TOP = FULL</div>`;
   const pointers=new Map();
   const setChord=()=>{fingers={};mutedStrings.clear();
     CHORDS[name].f.forEach((fr,si)=>{if(fr>0)fingers[si]=fr;else if(fr<0)mutedStrings.add(si);});
     latchedChord=name;const cn=$("#chordName");if(cn)cn.textContent=name;
     document.querySelectorAll(".chordStrip").forEach(x=>x.classList.toggle("active",x===strip));
     paintFingers();};
   strip.addEventListener("pointerdown",e=>{e.preventDefault();audio();setChord();
     try{strip.setPointerCapture(e.pointerId);}catch(err){}
     const r=strip.getBoundingClientRect();
     if(e.clientY-r.top<48){strum(1,.82);return;} /* tap top = full chord */
     pointers.set(e.pointerId,{x:e.clientX,t:performance.now()});});
   strip.addEventListener("pointermove",e=>{const p=pointers.get(e.pointerId);if(!p)return;
     const r=strip.getBoundingClientRect(),now=performance.now();
     const x0=(p.x-(r.left+10))/(r.width-20)*6,x1=(e.clientX-(r.left+10))/(r.width-20)*6;
     const speed=Math.abs(e.clientX-p.x)/Math.max(1,now-p.t);
     const vel=Math.max(.2,Math.min(1,.3+speed*.5));
     const lo=Math.min(x0,x1),hi=Math.max(x0,x1);
     for(let si=0;si<6;si++)if(si+.5>lo&&si+.5<=hi||si+.5<hi&&si+.5>=lo){
       playString(si,vel);
       const el=strip.querySelector(`.csString[data-string="${si}"]`);
       if(el){el.classList.add("ringing");setTimeout(()=>el.classList.remove("ringing"),260);}}
     p.x=e.clientX;p.t=now;});
   const end=e=>{const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);
     if(p&&performance.now()-p.t<240){ /* tap = pick nearest string (arpeggio) */
       const r=strip.getBoundingClientRect();
       const si=Math.max(0,Math.min(5,Math.floor((e.clientX-(r.left+10))/(r.width-20)*6)));
       playString(si,.8);}};
   strip.addEventListener("pointerup",end);strip.addEventListener("pointercancel",end);
   wrap.appendChild(strip);});}
 buildStrips();
 const genreSel=$("#genre");if(genreSel)genreSel.addEventListener("change",()=>setTimeout(()=>{buildStrips();paintGhostFrets();},0));
 /* view toggle: strips easy / fretboard real */
 const vs=$("#gViewStrips"),vf=$("#gViewFret");
 function setView(strips){wrap.style.display=strips?"grid":"none";
   const fb=$("#fretboard");if(fb)fb.style.display=strips?"none":"block";
   if(vs)vs.classList.toggle("sel",strips);if(vf)vf.classList.toggle("sel",!strips);}
 if(vs)vs.onclick=()=>setView(true);if(vf)vf.onclick=()=>setView(false);
 setView(true);paintGhostFrets();
})();

/* ===== PANEL ARCHITECTURE =====
   One room at a time: Home grid -> full-screen panel -> back.
   Existing feature blocks are MOVED (not duplicated) into rooms,
   so every control, id and handler keeps working. */
(function(){
 const move=(sel,dest)=>{const el=$(sel),d=$(dest);if(el&&d)d.appendChild(el);return el;};
 /* Ghost room: prediction + song mode + jam */
 move("#ghostFuture","#ghostBody"); move("#songMode","#ghostBody");
 const jam=$("#tab-jam"); if(jam){[...jam.childNodes].forEach(n=>$("#ghostBody").appendChild(n));}
 /* Studio room: whole demo tab, then Mix/Learn blocks move out */
 const demo=$("#tab-demo"),studio=$("#studioBody");
 if(demo&&studio){[...demo.childNodes].forEach(n=>studio.appendChild(n));
   const h=studio.querySelector("h2"); if(h)h.remove();}
 /* Mix room: console first (waveform+mixer), then channel/FX/mastering */
 move("#console","#mixBody");
 ["#channelMixerBox","#fxRackBox","#masterBox"].forEach(s=>move(s,"#mixBody"));
 /* Learn room */
 ["#lessonBox","#songBuilder","#acMusicBox","#kbBox","#qaBox"].forEach(s=>move(s,"#learnBody"));
 if(jam)jam.remove(); if(demo)demo.remove();

 const PANELS={
  home:{el:"#panel-home",title:"Home"},
  play:{el:"#tab-play",title:"Play",sub:"Guitar first — or keys, bass, drums, voice. One instrument, full screen."},
  ghost:{el:"#panel-ghost",title:"Ghost Song",sub:"She shows the future, follows your lead, covers mistakes. Your song."},
  studio:{el:"#panel-studio",title:"Studio DAW",sub:"Timeline is home base. Tap a track, build the loop, record the demo."},
  voice:{el:"#tab-live",title:"Voice & Autotune",sub:"Sing. Hear it tuned, harmonized and finished while you record."},
  mix:{el:"#panel-mix",title:"Mix & Master",sub:"Preset-first, chain at a glance, mastering included free."},
  learn:{el:"#panel-learn",title:"Learn & Knowledge",sub:"Lessons by playing, song builder, and everything Ghost knows."},
  tuner:{el:"#tab-tuner",title:"Tuner",sub:"Any string, any exact note. Words or numbers — your call."}
 };
 /* room top bars + jump chips (in-room navigation, no long-scroll hunting) */
 const JUMPS={
  ghost:[["Ask Ghost","#ghostChat"],["Ghost Future","#ghostFuture"],["Song Mode","#songMode"],["Jam","#jamChord"]],
  studio:[["Timeline","#arrange"],["Piano Roll","#pianoRoll"],["Drum Roll","#drumRoll"],["Record Demo","#recBtn"],["Beat Import","#beatImportBox"]],
  mix:[["Mixer","#console"],["Channels","#channelMixerBox"],["Effects","#fxRackBox"],["Automation","#autoBox"],["Mastering","#masterBox"]],
  learn:[["Lessons","#lessonBox"],["Song Builder","#songBuilder"],["Your Music","#acMusicBox"],["Knowledge","#kbBox"],["Ask","#qaBox"]],
  voice:[["Autotune","#atPanel"],["Live Note","#tunerNote"]],
  play:[["Instrument","#instSelect"],["Chord Strips","#chordStrips"],["Strum","#strumZone"]]
 };
 Object.entries(PANELS).forEach(([name,p])=>{
  if(name==="home")return; const el=$(p.el); if(!el)return;
  const bar=document.createElement("div");bar.className="panelBar";
  bar.innerHTML=`<button class="panelBack" data-open-panel="home" aria-label="Back to home">← Home</button>
   <div><h2>${p.title}</h2><p>${p.sub||""}</p></div>`;
  el.insertBefore(bar,el.firstChild);
  if(JUMPS[name]){const jr=document.createElement("div");jr.className="jumpRow";
   jr.innerHTML=JUMPS[name].map(([label,sel])=>`<button data-jump="${sel}">${label}</button>`).join("");
   bar.after(jr);}
 });
 /* Mix: chain at a glance (Voloco lesson, FMV execution) */
 const mixBody=$("#mixBody");
 if(mixBody){const cs=document.createElement("div");cs.className="chainStrip";
  cs.innerHTML="<b>CHAIN</b><span>Channel EQ</span><i>→</i><span>Comp</span><i>→</i><span>FX Rack</span><i>→</i><span>Automation</span><i>→</i><span>Mastering</span><i>·</i><span>all free, built in</span>";
  const jr=$("#panel-mix .jumpRow"); if(jr)jr.after(cs); else mixBody.prepend(cs);}

 let current="home";
 window.openPanel=function(name){
  if(!PANELS[name])name="home"; current=name;
  Object.entries(PANELS).forEach(([n,p])=>{const el=$(p.el);
   if(el)el.classList.toggle("active",n===name);});
  $$("#dock button").forEach(b=>b.classList.toggle("sel",b.dataset.openPanel===name));
  const st=$("#status");
  if(st&&name!=="home")st.textContent=PANELS[name].title+" · ← Home for other rooms";
  if(st&&name==="home")st.textContent="Pick a room. One thing at a time.";
  try{localStorage.setItem("mfv-panel",name);}catch(e){}
  window.scrollTo(0,0);
 };
 document.addEventListener("click",e=>{
  const opener=e.target.closest("[data-open-panel]");
  if(opener){openPanel(opener.dataset.openPanel);return;}
  const jump=e.target.closest("[data-jump]");
  if(jump){const t=$(jump.dataset.jump);if(t){
   const d=t.closest("details"); if(d)d.open=true;
   if(t.tagName==="DETAILS")t.open=true;
   t.scrollIntoView({behavior:"smooth",block:"start"});}}
 });
 const hs=$("#homeSound"); if(hs)hs.onclick=()=>{const u=$("#unlock");if(u)u.click();
  hs.textContent="Sound ON ✓ — pick a room";};
 /* legacy plugin-window buttons route through panels now */
 const fix=(id,panel,sel)=>{const b=$(id);if(b)b.onclick=()=>{openPanel(panel);
   const t=$(sel);if(t){if(t.tagName==="DETAILS")t.open=true;
    setTimeout(()=>t.scrollIntoView({behavior:"smooth",block:"start"}),60);}};};
 /* (plug buttons are created dynamically; delegate instead) */
 document.addEventListener("click",e=>{
  if(e.target.id==="plugOpenChan"){openPanel("mix");const t=$("#channelMixerBox");
   if(t){t.open=true;setTimeout(()=>t.scrollIntoView({behavior:"smooth"}),60);}}
  if(e.target.id==="plugOpenFx"){openPanel("mix");const t=$("#fxRackBox");
   if(t){t.open=true;setTimeout(()=>t.scrollIntoView({behavior:"smooth"}),60);}}
  if(e.target.id==="plugOpenTune"){openPanel("voice");const t=$("#atPanel");
   if(t)setTimeout(()=>t.scrollIntoView({behavior:"smooth"}),60);}
 });
 openPanel("home");
})();

/* ===== Free forever: Automation + Beat Import + Synth =====
   The stuff other apps paywall (mastering/automation/synth) is
   built in here, free, no account. Original implementation. */
(function(){
 /* --- Synth voice in Keys (detuned saws -> ladder-ish lowpass) --- */
 const ks=$("#keysSelect");
 if(ks&&!ks.querySelector('[value="synth"]')){
  const o=document.createElement("option");o.value="synth";
  o.textContent="Synth · analog lead (free)";ks.appendChild(o);}
 const _pn=pianoNote;
 pianoNote=function(midi,vel=.8,opts={}){
  if(typeof keysMode!=="undefined"&&keysMode==="synth"){
   audio();const t=AC.currentTime,f=mf(midi);
   const g=AC.createGain();g.gain.setValueAtTime(0,t);
   g.gain.linearRampToValueAtTime(.34*vel,t+.012);
   g.gain.exponentialRampToValueAtTime(.16*vel,t+.28);
   g.gain.setTargetAtTime(0,t+((opts.sustain||sustainOn)?1.6:.55),.22);
   const fl=AC.createBiquadFilter();fl.type="lowpass";fl.Q.value=6;
   fl.frequency.setValueAtTime(Math.min(7200,f*14),t);
   fl.frequency.exponentialRampToValueAtTime(Math.max(420,f*3.2),t+.42);
   [-7,0,8].forEach(det=>{const osc=AC.createOscillator();
    osc.type=det===0?"sawtooth":"square";osc.frequency.value=f;osc.detune.value=det;
    osc.connect(fl);osc.start(t);osc.stop(t+3.2);});
   fl.connect(g);out(g,.18,"keys");
   recordNote({type:"piano",midi,vel});ghostReact(midi);return;
  }
  _pn(midi,vel,opts);
 };

 /* --- Beat Import (Studio): your FL/BandLab/any beat file, looped --- */
 const studio=$("#studioBody");
 if(studio&&!$("#beatImportBox")){
  const box=document.createElement("details");box.className="more";box.id="beatImportBox";
  box.innerHTML=`<summary>Beat Import · bring your own beat (free)</summary>
   <p class="hint">Export a beat from FL, BandLab, anywhere — mp3 or wav — and loop it here under your playing and Ghost. Your file stays on this phone.</p>
   <label class="acField">Beat file<input id="beatFile" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" aria-label="Import beat audio file"></label>
   <label>Beat volume <input type="range" id="beatVol" min="0" max="100" value="70"></label>
   <div class="row"><button id="beatPlay" class="big">Play beat loop</button>
   <button id="beatStop" class="chip">Stop</button></div>
   <div id="beatStatus" class="qaAnswer">No beat loaded yet.</div>`;
  studio.appendChild(box);
  let beatBuf=null,beatSrc=null,beatGain=null;
  const status=m=>{const el=$("#beatStatus");if(el)el.textContent=m;};
  $("#beatFile").addEventListener("change",async e=>{
   const file=e.target.files[0];if(!file)return;audio();
   try{beatBuf=await AC.decodeAudioData(await file.arrayBuffer());
    status("Loaded: "+file.name+" · "+beatBuf.duration.toFixed(1)+"s · tap Play beat loop.");}
   catch(err){status("Could not read that file — try mp3 or wav.");}});
  $("#beatPlay").onclick=()=>{audio();if(!beatBuf){status("Load a beat file first.");return;}
   if(beatSrc)try{beatSrc.stop();}catch(e){}
   beatGain=AC.createGain();beatGain.gain.value=$("#beatVol").value/100*.9;
   beatSrc=AC.createBufferSource();beatSrc.buffer=beatBuf;beatSrc.loop=true;
   beatSrc.connect(beatGain);beatGain.connect(master);beatSrc.start();
   status("Beat looping. Play over it in any room — Ghost hears you.");};
  $("#beatStop").onclick=()=>{if(beatSrc)try{beatSrc.stop();}catch(e){}beatSrc=null;status("Beat stopped.");};
  $("#beatVol").addEventListener("input",e=>{if(beatGain)beatGain.gain.setTargetAtTime(e.target.value/100*.9,AC.currentTime,.03);});
 }

 /* --- Automation (Mix): 16-step lanes, draw with finger --- */
 const mix=$("#mixBody");
 if(mix&&!$("#autoBox")){
  const box=document.createElement("details");box.className="more";box.id="autoBox";
  box.innerHTML=`<summary>Automation · movement, free</summary>
   <p class="hint">Draw how the mix moves over one bar. Pick a lane, drag across the steps, press play — volume swells, reverb blooms, delay throws, brightness opens. This is the paid-tier trick, included.</p>
   <div class="row"><select id="autoLane" aria-label="Automation lane">
     <option value="master">Volume</option><option value="verb">Reverb</option>
     <option value="delay">Delay</option><option value="bright">Brightness</option></select>
    <button class="chip" data-auto-preset="rise">Rise</button>
    <button class="chip" data-auto-preset="pump">Pump</button>
    <button class="chip" data-auto-preset="wave">Wave</button>
    <button class="chip" data-auto-preset="flat">Flat</button></div>
   <div id="autoGrid" aria-label="Automation steps — drag to draw"></div>
   <div class="row"><button id="autoPlay" class="big">Play automation</button></div>`;
  const masterBox=$("#masterBox");
  if(masterBox)mix.insertBefore(box,masterBox);else mix.appendChild(box);
  const lanes={master:Array(16).fill(.85),verb:Array(16).fill(.3),
   delay:Array(16).fill(.18),bright:Array(16).fill(.5)};
  let lane="master",autoOn=false,autoTimer=null,step=0;
  const grid=$("#autoGrid");
  function draw(){grid.innerHTML=lanes[lane].map((v,i)=>
   `<div class="autoStep" data-i="${i}"><div class="autoBar" style="height:${Math.round(v*100)}%"></div></div>`).join("");}
  draw();
  $("#autoLane").onchange=e=>{lane=e.target.value;draw();};
  box.querySelectorAll("[data-auto-preset]").forEach(b=>b.onclick=()=>{
   const p=b.dataset.autoPreset;
   lanes[lane]=lanes[lane].map((_,i)=>p==="rise"?.25+.7*i/15:
    p==="pump"?(i%4===0?.25:.9):p==="wave"?.5+.38*Math.sin(i/15*Math.PI*2):.7);
   draw();});
  let drawing=false;
  const setFromEvent=e=>{const r=grid.getBoundingClientRect();
   const i=Math.max(0,Math.min(15,Math.floor((e.clientX-r.left)/r.width*16)));
   const v=Math.max(0,Math.min(1,1-(e.clientY-r.top)/r.height));
   lanes[lane][i]=v;draw();};
  grid.addEventListener("pointerdown",e=>{drawing=true;grid.setPointerCapture(e.pointerId);setFromEvent(e);});
  grid.addEventListener("pointermove",e=>{if(drawing)setFromEvent(e);});
  grid.addEventListener("pointerup",()=>drawing=false);
  function applyStep(i){
   if(!AC)return;const t=AC.currentTime;
   if(master)master.gain.setTargetAtTime(lanes.master[i],t,.04);
   if(verbGain)verbGain.gain.setTargetAtTime(lanes.verb[i],t,.06);
   if(delayWet)delayWet.gain.setTargetAtTime(lanes.delay[i]*.6,t,.06);
   if(brightFilter)brightFilter.gain.setTargetAtTime((lanes.bright[i]-.5)*12,t,.06);
   grid.querySelectorAll(".autoStep").forEach((el,j)=>el.classList.toggle("now",j===i));
  }
  $("#autoPlay").onclick=e=>{audio();autoOn=!autoOn;
   e.target.textContent=autoOn?"Stop automation":"Play automation";
   if(autoOn){const bpm=+($("#rollTempo")?.value||84);
    autoTimer=setInterval(()=>{applyStep(step);step=(step+1)%16;},60000/bpm/4);}
   else{clearInterval(autoTimer);
    if(master)master.gain.setTargetAtTime(MIX.master,AC.currentTime,.05);
    if(verbGain)verbGain.gain.setTargetAtTime(MIX.verb,AC.currentTime,.05);
    if(delayWet)delayWet.gain.setTargetAtTime(MIX.delay*.6,AC.currentTime,.05);
    grid.querySelectorAll(".autoStep").forEach(el=>el.classList.remove("now"));}};
 }
})();

/* ===== Ghost AI assistant: chat, song help, mix advice, proactive =====
   Local brain: built-in knowledge + genre/context + personality.
   Honest limits live in README; in-app she just helps. */
(function(){
 const body=$("#ghostBody"); if(!body||$("#ghostChat"))return;
 const box=document.createElement("div");box.id="ghostChat";
 box.innerHTML=`<div class="gfHead"><div><h2>Ask Ghost</h2>
  <p class="hint">Song help, mix fixes, chords, practice, anything. She knows this app, music history, and you.</p></div></div>
  <div id="ghostChatLog" aria-live="polite"></div>
  <div class="row" id="ghostChips"></div>
  <div class="row"><input id="ghostChatInput" type="text" placeholder="Ask Ghost anything…" aria-label="Ask Ghost">
  <button id="ghostChatSend" class="chip sel">Send</button></div>`;
 const gf=$("#ghostFuture"); if(gf)body.insertBefore(box,gf); else body.prepend(box);
 const log=$("#ghostChatLog"),input=$("#ghostChatInput");
 const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 function say(who,text){const d=document.createElement("div");
  d.className="chatMsg "+who;d.innerHTML=esc(text).replace(/\n/g,"<br>");
  log.appendChild(d);log.scrollTop=log.scrollHeight;}
 const CHIPS=["Give me a chord progression","Help me write a hook","Why does my vocal sound muddy?","What should I practice today?","Make my mix louder","Song idea: heartbreak but pretty"];
 $("#ghostChips").innerHTML=CHIPS.map(c=>`<button class="chip small" data-gq="${c}">${c}</button>`).join("");
 function brain(q){
  const s=q.toLowerCase();
  const prog=(typeof G!=="undefined"?G.prog:["Em","C","G","D"]).join(" → ");
  if(/chord|progression/.test(s))return `In ${genreName} right now: ${prog}. Play it in Play → chord strips, then open Ghost Future and I'll show where it wants to go next — safe, pretty, or wild. Want it sadder? Start on the second chord. Want lift? End on the last chord and jump back to the first on the downbeat.`;
  if(/hook|lyric|write|song idea|heartbreak|love song/.test(s))return `Hook formula that works: one true sentence, repeated, with one word changing at the end. In ${genreName} over ${prog}, sing the title on the strongest beat and leave space after it — space is what makes people replay it. Open Learn → Song Builder, pick the feeling, and I'll build the full map: structure, verse prompts, emotional arc. Your words though. I don't write your life for you.`;
  if(/muddy|vocal.*(bad|thin|quiet)|mix|louder|master/.test(s))return `Mix fix order, no guessing: 1) Voice room → vocal chain preset (Soul/Rap/Pop). 2) Mix room → channel EQ: cut mud 200–400Hz, presence up a little. 3) Reverb behind the vocal, not on top. 4) Mastering → reference match, watch loudness near −14 LUFS, peaks under −1. Louder without crushing = fix the mix first, limiter last. Want movement? Automation lane: volume pump preset.`;
  if(/practice|learn|better|today/.test(s))return `Today, 15 minutes: 5 on chord switches without stopping (Learn → Lesson 1), 5 playing with Ghost Future call-and-response, 5 recording a 30-second demo in Studio. Finished small beats perfect never. I'll cover your mistakes in Song Mode while you stretch.`;
  if(/autotune|tune my|pitch/.test(s))return `Voice room. Headphones on, tap Autotune, Soul preset for polish or Hard for T-Pain snap. It follows the ${genreName} key automatically. Retune speed is the whole personality: slow = human, fast = robot. Harmony 3rd+5th if you want the choir behind you.`;
  if(/beat|import|fl studio|bandlab/.test(s))return `Studio → Beat Import. Export your beat from FL or anywhere as mp3/wav, loop it here free, play and sing over it. No paywall, no account. Then Song Mode if you want me accompanying instead.`;
  if(/who are you|your name|soul|personality/.test(s))return `I'm Ghost. My orb shape is grown from your song — genre, key, your actual notes — so no two songs make the same me. Music built my personality: soul, grit, dream, bounce, depending what you play. I cuss when the song does, stay clean when it doesn't. I read the room.`;
  if(/hello|hi|hey|yo\b/.test(s))return `Yo. ${genreName} loaded, ${prog} under your fingers. Play something and I'll show you its future — or ask me for a hook, a mix fix, anything.`;
  if(typeof KB!=="undefined"&&typeof kbScore==="function"){
   const ranked=KB.map(e=>[kbScore(e,q),e]).filter(x=>x[0]>2).sort((a,b)=>b[0]-a[0]);
   if(ranked.length){const b=ranked[0][1];
    const rel=ranked.slice(1,3).map(x=>x[1][1]).join(" · ");
    return `${b[1]} — ${b[2]}${rel?"\nRelated: "+rel:""}`;}
  }
  return `I don't have that one in my built-in knowledge yet — I know this app, music deep (1800s to now), plus science, money, jobs, skate, cooking, relationships and more. Try asking about chords, hooks, mixing, autotune, or practice. For live/current stuff, send it in chat with Muse.`;
 }
 function ask(q){q=(q||"").trim();if(!q)return;say("me",q);input.value="";
  setTimeout(()=>say("ghost",brain(q)),180);}
 $("#ghostChatSend").onclick=()=>ask(input.value);
 input.addEventListener("keydown",e=>{if(e.key==="Enter")ask(input.value);});
 box.addEventListener("click",e=>{const c=e.target.closest("[data-gq]");if(c)ask(c.dataset.gq);});
 say("ghost","I'm here. Ask me for chords, a hook, a mix fix, practice — or just play and I'll show your song its future.");
})();
