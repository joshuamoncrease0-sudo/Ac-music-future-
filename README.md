# Music Future Vision

Guitar-first music game: hear/see the future of your song as you play.
Ghost notes, genre worlds, demo recorder, real-instrument mic mode + phone play mode.

## Engine (all free/open, CDN, no build step)
- **Tone.js 15.1.22** — PolySynth piano/Rhodes-style keys, Membrane/Noise/Metal drums, Chorus + Reverb. Native WebAudio fallback if CDN fails.
- **Tonal.js** — music-theory brain: genre scales, in-key Ghost harmonization, ghost-next-note prediction.
- **Pitchy (McLeod Pitch Method)** via esm.sh — live mic pitch detection/tuner; autocorrelation fallback.
- **Amp sim** — preamp drive (4x oversampled waveshaper) → tone stack → generated cabinet-IR convolution.
- **Karplus-Strong** physical-model guitar/bass strings, velocity-bright pick attack, palm mute, slap.

Static site: works on Vercel / GitHub Pages. iPhone Safari: tap Sound ON first.

Built by Ac + Muse, Dec 2026.
- Visual singing anatomy: animated mouth/jaw/tongue, throat + vibrating vocal cords, breath/airflow + lungs, pitch line — synced to voice pads, live mic, and Ghost harmony (her mouth moves too). Stylized learning diagram, not medical.
- Realistic drums: layered transient+body+noise synthesis, kick/snare/rim/3 toms/closed+open hat/crash/ride, velocity by tap position, ghost/flam/drag/hold-roll/choke techniques, genre kits (emo/rock/soul/trap), 16-step sequencer with presets.
- Finger techniques that make sense: guitar lead mode (bend by dragging, shake vibrato, slide, hammer-on/pull-off, top-edge harmonics, palm-pressure slider), piano glide + tap-position velocity + hold sustain pedal, bass slide/bend/vibrato. Jam freedom first — phone playing tweaked close to real, never locked in.
- Universal tuner: guitar standard/Drop D/DADGAD/FACGCE/half-step down, bass, ukulele, violin, chromatic any-instrument; auto string detection + tap-to-lock, big needle gauge, reference tones, A4 calibration (432/440/442), Ghost celebrates each string. Custom tuning builder: set any string to any target note/octave (e.g. low E down to D for a song), add/remove strings, save tunings by name/song (localStorage). Words mode (plain language, default) vs Numbers mode (Hz/cents), preference remembered. Pitchy primary, YIN fallback.
