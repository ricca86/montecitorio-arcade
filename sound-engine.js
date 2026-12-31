/**
 * Self-contained 1998 PS1 Arcade Web Audio API Sound & Music Engine.
 * Generates all combat SFX, parliamentary soundscape cues, UI blips, and
 * 64-step 138 BPM multi-bar dynamic procedural soundtracks with zero external files.
 */

function getAudioContextClass() {
  return typeof window !== "undefined" ? (window.AudioContext || window.webkitAudioContext) : null;
}

// 138 BPM -> 16th-note grid = 60 / (138 * 4) seconds
export const MUSIC_BPM = 138;
export const MUSIC_STEP_SECONDS = 60 / (MUSIC_BPM * 4);

function repeatBarSteps(pattern, bars = 4, barOverrides = null) {
  const steps = new Set();
  for (let bar = 0; bar < bars; bar += 1) {
    const source = barOverrides && barOverrides[bar] ? barOverrides[bar] : pattern;
    for (const step of source) {
      steps.add(bar * 16 + step);
    }
  }
  return steps;
}

/**
 * 64-step (4-bar A/B/C/D) dynamic procedural arcade tracks:
 * - "chamber": Stages 1-6 (Am -> F -> G -> Em pentatonic 1998 arcade breakbeat groove)
 * - "boss": Stages 7-8 Midnight Palazzo Chigi (Dm -> Eb -> Cm/Bb -> A Phrygian synth-metal)
 */
export const MUSIC_TRACKS = {
  chamber: {
    name: "chamber",
    steps: 64,
    bass: [
      // Bar 0: A minor
      55.00, 55.00, 110.00, 55.00, 65.41, 73.42, 82.41, 65.41,
      55.00, 55.00, 98.00, 82.41, 73.42, 65.41, 82.41, 98.00,
      // Bar 1: F major
      87.31, 43.65, 87.31, 43.65, 55.00, 65.41, 87.31, 65.41,
      43.65, 43.65, 87.31, 65.41, 55.00, 65.41, 87.31, 98.00,
      // Bar 2: G major
      98.00, 49.00, 98.00, 49.00, 61.74, 73.42, 98.00, 73.42,
      49.00, 49.00, 98.00, 73.42, 61.74, 73.42, 82.41, 98.00,
      // Bar 3: E minor turnaround
      82.41, 82.41, 61.74, 82.41, 98.00, 82.41, 73.42, 61.74,
      82.41, 82.41, 98.00, 110.00, 98.00, 82.41, 73.42, 61.74
    ],
    lead: [
      // Bar 0: A minor pentatonic
      220.00, 0, 261.63, 293.66, 329.63, 0, 392.00, 329.63,
      440.00, 0, 392.00, 329.63, 293.66, 261.63, 293.66, 0,
      // Bar 1: F major lift
      349.23, 0, 329.63, 293.66, 261.63, 0, 329.63, 349.23,
      440.00, 0, 392.00, 349.23, 329.63, 293.66, 261.63, 0,
      // Bar 2: G major push
      392.00, 0, 440.00, 493.88, 440.00, 0, 392.00, 329.63,
      293.66, 0, 329.63, 392.00, 440.00, 392.00, 329.63, 0,
      // Bar 3: E minor turnaround
      329.63, 0, 392.00, 493.88, 440.00, 0, 392.00, 329.63,
      293.66, 329.63, 392.00, 0, 440.00, 392.00, 329.63, 261.63
    ],
    pads: {
      0: [220.00, 261.63, 329.63],   // Am
      16: [174.61, 220.00, 261.63],  // F
      32: [196.00, 246.94, 293.66],  // G
      48: [164.81, 196.00, 246.94]   // Em
    },
    kickSteps: repeatBarSteps([0, 3, 6, 8, 10, 14], 4, { 3: [0, 3, 6, 8, 10, 13] }),
    snareSteps: repeatBarSteps([4, 12], 4, { 3: [4, 12, 14, 15] }),
    hatSteps: repeatBarSteps([0, 2, 4, 6, 7, 8, 10, 12, 14, 15], 4),
    filterQ: 2.4,
    filterBaseHz: 1150,
    filterCutoffs: [1550, 980, 1320, 980],
    filterFloorHz: 460
  },
  boss: {
    name: "boss",
    steps: 64,
    bass: [
      // Bar 0: D minor / Phrygian pedal
      73.42, 73.42, 146.83, 73.42, 77.78, 73.42, 87.31, 73.42,
      73.42, 73.42, 110.00, 87.31, 77.78, 73.42, 77.78, 87.31,
      // Bar 1: Eb major (bII Phrygian tension)
      77.78, 77.78, 155.56, 77.78, 98.00, 77.78, 116.54, 98.00,
      77.78, 77.78, 116.54, 98.00, 87.31, 77.78, 87.31, 98.00,
      // Bar 2: C minor -> Bb power descent
      65.41, 65.41, 130.81, 65.41, 77.78, 65.41, 98.00, 77.78,
      58.27, 58.27, 116.54, 58.27, 87.31, 77.78, 73.42, 65.41,
      // Bar 3: A Phrygian Dominant climax
      55.00, 55.00, 110.00, 55.00, 69.30, 55.00, 82.41, 69.30,
      55.00, 58.27, 69.30, 82.41, 98.00, 82.41, 69.30, 58.27
    ],
    lead: [
      // Bar 0: D Phrygian riff
      293.66, 0, 311.13, 293.66, 349.23, 0, 392.00, 349.23,
      440.00, 466.16, 440.00, 349.23, 311.13, 293.66, 311.13, 0,
      // Bar 1: Eb tension soar
      311.13, 0, 392.00, 466.16, 440.00, 0, 392.00, 349.23,
      466.16, 0, 523.25, 466.16, 440.00, 392.00, 349.23, 0,
      // Bar 2: C minor -> Bb drive
      392.00, 0, 349.23, 311.13, 293.66, 0, 311.13, 349.23,
      466.16, 440.00, 392.00, 349.23, 349.23, 311.13, 293.66, 0,
      // Bar 3: A Phrygian Dominant shred
      440.00, 0, 466.16, 440.00, 392.00, 349.23, 329.63, 277.18,
      329.63, 392.00, 440.00, 466.16, 554.37, 466.16, 440.00, 554.37
    ],
    pads: {
      0: [146.83, 220.00, 293.66],   // Dm
      16: [155.56, 233.08, 311.13],  // Eb
      32: [130.81, 196.00, 261.63],  // Cm
      48: [110.00, 164.81, 220.00]   // A5
    },
    kickSteps: repeatBarSteps([0, 1, 3, 6, 7, 8, 9, 11, 14, 15], 4),
    snareSteps: repeatBarSteps([4, 12], 4, { 3: [4, 10, 12, 13, 14, 15] }),
    hatSteps: repeatBarSteps([0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15], 4),
    filterQ: 4.4,
    filterBaseHz: 1480,
    filterCutoffs: [2150, 1360, 1820, 1280],
    filterFloorHz: 560
  }
};

const NORMAL_MUSIC_GAIN = 0.38;
const PAUSED_MUSIC_GAIN = 0.18;
const PAUSED_FILTER_HZ = 340;
const PAUSED_FILTER_Q = 1.0;

let context = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let musicFilter = null;
let noiseBuffer = null;
let resumePending = false;
let musicEnabled = false;
let sfxEnabled = true;
let matchActive = false;
let currentTrack = "chamber";
let musicUrgent = false;
let musicPaused = false;
let musicTimer = null;
let nextNote = 0;
let noteIndex = 0;

function ensureNoiseBuffer() {
  if (!noiseBuffer && context) {
    const length = Math.max(1, Math.floor(context.sampleRate));
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  return noiseBuffer;
}

function connectWithPan(node, destination, pan = 0) {
  if (pan !== 0 && typeof context.createStereoPanner === "function") {
    const panner = context.createStereoPanner();
    if (panner.pan && typeof panner.pan.setValueAtTime === "function") {
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), context.currentTime);
    }
    node.connect(panner);
    panner.connect(destination);
    return;
  }
  node.connect(destination);
}

function playTone(
  frequency,
  endFrequency,
  duration,
  volume,
  type = "sine",
  start = context.currentTime,
  destination = sfxBus,
  pan = 0
) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, frequency), start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
  gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
  osc.connect(gain);
  connectWithPan(gain, destination, pan);
  osc.start(start);
  osc.stop(start + duration);
  return osc;
}

function playFM(
  carrierFreq,
  carrierEndFreq,
  modFreq,
  modDepth,
  duration,
  volume,
  { carrierType = "sine", modType = "sine", start = context.currentTime, destination = sfxBus, pan = 0 } = {}
) {
  const carrier = context.createOscillator();
  const mod = context.createOscillator();
  const modGain = context.createGain();
  const amp = context.createGain();

  carrier.type = carrierType;
  mod.type = modType;
  carrier.frequency.setValueAtTime(Math.max(1, carrierFreq), start);
  carrier.frequency.exponentialRampToValueAtTime(Math.max(1, carrierEndFreq), start + duration);
  mod.frequency.setValueAtTime(Math.max(1, modFreq), start);
  modGain.gain.setValueAtTime(modDepth, start);
  modGain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  amp.gain.setValueAtTime(Math.max(0.0001, volume), start);
  amp.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(amp);
  connectWithPan(amp, destination, pan);

  mod.start(start);
  carrier.start(start);
  mod.stop(start + duration);
  carrier.stop(start + duration);
}

function playNoiseSweep(
  duration,
  volume,
  startFreq,
  endFreq = startFreq,
  filterType = "bandpass",
  { q = 1.2, start = context.currentTime, destination = sfxBus, pan = 0 } = {}
) {
  const buffer = ensureNoiseBuffer();
  const src = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();

  src.buffer = buffer;
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(20, startFreq), start);
  if (endFreq !== startFreq) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  if (filter.Q && typeof filter.Q.setValueAtTime === "function") {
    filter.Q.setValueAtTime(q, start);
  }

  gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  src.connect(filter);
  filter.connect(gain);
  connectWithPan(gain, destination, pan);

  src.start(start);
  src.stop(start + duration);
}

function playNoiseEnvelope(
  duration,
  peakVolume,
  attackTime,
  startFreq,
  endFreq = startFreq,
  filterType = "bandpass",
  { q = 1.6, start = context.currentTime, destination = sfxBus, pan = 0 } = {}
) {
  const buffer = ensureNoiseBuffer();
  const src = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();

  src.buffer = buffer;
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(20, startFreq), start);
  if (endFreq !== startFreq) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  if (filter.Q && typeof filter.Q.setValueAtTime === "function") {
    filter.Q.setValueAtTime(q, start);
  }

  const safeAttack = Math.min(duration * 0.6, Math.max(0.005, attackTime));
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakVolume), start + safeAttack);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  src.connect(filter);
  filter.connect(gain);
  connectWithPan(gain, destination, pan);

  src.start(start);
  src.stop(start + duration);
}

function scheduleDisconnect(nodes, delayMs = 600) {
  const timer = setTimeout(() => {
    for (const node of nodes) {
      try {
        node?.disconnect?.();
      } catch {
        // Already disconnected
      }
    }
  }, delayMs);
  timer?.unref?.();
}

function addStereoSlapback(sourceGain, delaySeconds = 0.052, feedbackLevel = 0.28, destination = sfxBus, cleanupMs = 900) {
  if (typeof context.createDelay !== "function") return;
  const delay = context.createDelay(0.5);
  const wet = context.createGain();
  if (delay.delayTime && typeof delay.delayTime.setValueAtTime === "function") {
    delay.delayTime.setValueAtTime(delaySeconds, context.currentTime);
  }
  wet.gain.setValueAtTime(feedbackLevel, context.currentTime);
  sourceGain.connect(delay);
  delay.connect(wet);
  connectWithPan(wet, destination, 0.55);
  scheduleDisconnect([delay, wet], cleanupMs);
}

function syncSfxGain() {
  if (!context || !sfxBus) return;
  sfxBus.gain.setValueAtTime(sfxEnabled ? 1.0 : 0.0, context.currentTime);
}

function getActiveTrack() {
  return MUSIC_TRACKS[currentTrack] || MUSIC_TRACKS.chamber;
}

function applyMusicMix(immediate = false) {
  if (!context || !musicBus || !musicFilter) return;
  const now = context.currentTime;
  const track = getActiveTrack();
  const targetGain = musicPaused ? PAUSED_MUSIC_GAIN : NORMAL_MUSIC_GAIN;
  const targetFreq = musicPaused ? PAUSED_FILTER_HZ : track.filterBaseHz;
  const targetQ = musicPaused ? PAUSED_FILTER_Q : track.filterQ;

  if (immediate) {
    musicBus.gain.value = targetGain;
    musicFilter.frequency.setValueAtTime(targetFreq, now);
    if (musicFilter.Q && typeof musicFilter.Q.setValueAtTime === "function") {
      musicFilter.Q.setValueAtTime(targetQ, now);
    }
    return;
  }

  musicBus.gain.setTargetAtTime(targetGain, now, 0.04);
  musicFilter.frequency.setTargetAtTime(targetFreq, now, 0.04);
  if (musicFilter.Q && typeof musicFilter.Q.setTargetAtTime === "function") {
    musicFilter.Q.setTargetAtTime(targetQ, now, 0.04);
  } else if (musicFilter.Q && typeof musicFilter.Q.setValueAtTime === "function") {
    musicFilter.Q.setValueAtTime(targetQ, now);
  }
}

function scheduleMusic() {
  if (!context || !musicBus) return;
  const track = getActiveTrack();
  const targetBus = musicFilter || musicBus;
  const now = context.currentTime;
  if (nextNote < now) nextNote = now;

  while (nextNote < now + 0.16) {
    const stepDuration = musicUrgent ? MUSIC_STEP_SECONDS * 0.92 : MUSIC_STEP_SECONDS;
    const step = noteIndex % track.steps;
    const bassFreq = track.bass[step];
    const leadFreq = track.lead[step];

    // Sawtooth arcade bass + crisp square lead through resonant low-pass filter
    if (bassFreq > 0) {
      playTone(bassFreq, bassFreq * 0.985, stepDuration * 1.15, 0.24, "sawtooth", nextNote, targetBus);
    }
    if (leadFreq > 0) {
      playTone(leadFreq, leadFreq * 0.995, stepDuration * 1.35, 0.11, "square", nextNote, targetBus);
    }

    // Subtle chord pad stabs on bar downbeats (steps 0, 16, 32, 48)
    const padChord = track.pads[step];
    if (padChord) {
      const pans = [-0.25, 0, 0.25];
      for (let i = 0; i < padChord.length; i += 1) {
        const freq = padChord[i];
        playTone(freq, freq * 0.998, stepDuration * 6.5, 0.052, "triangle", nextNote, targetBus, pans[i % pans.length]);
      }
    }

    // Driving late-90s arcade breakbeat / boss double-kick drums
    if (track.kickSteps.has(step)) {
      const kickStart = track.name === "boss" ? 128 : 118;
      playTone(kickStart, 40, 0.11, 0.30, "sine", nextNote, musicBus);
    }
    if (track.snareSteps.has(step)) {
      playTone(195, 95, 0.08, 0.14, "triangle", nextNote, musicBus);
      playNoiseSweep(0.085, 0.14, 1900, 900, "highpass", { start: nextNote, destination: musicBus });
    }
    // Double-time 16th hi-hats when urgent
    if (musicUrgent || track.hatSteps.has(step)) {
      const hatVol = musicUrgent
        ? (step % 2 === 1 ? 0.062 : 0.048)
        : (step % 4 === 2 ? 0.07 : 0.045);
      playNoiseSweep(0.032, hatVol, 7600, 6200, "highpass", {
        start: nextNote,
        destination: musicBus
      });
    }

    // Subtly sweep the low-pass filter on downbeats for PS1 filter pump (unless muffled while paused)
    if (musicFilter && !musicPaused && step % 4 === 0) {
      const beatInBar = (step % 16) / 4;
      const urgencyLift = musicUrgent ? 1.14 : 1.0;
      const cutoff = (track.filterCutoffs[beatInBar] || track.filterBaseHz) * urgencyLift;
      musicFilter.frequency.setValueAtTime(cutoff, nextNote);
      musicFilter.frequency.exponentialRampToValueAtTime(track.filterFloorHz, nextNote + stepDuration * 3.5);
    }

    noteIndex += 1;
    nextNote += stepDuration;
  }
}

function stopMusic() {
  if (musicTimer !== null) clearInterval(musicTimer);
  musicTimer = null;
  if (musicBus) {
    const bus = musicBus;
    const filter = musicFilter;
    bus.gain.setTargetAtTime(0, context.currentTime, 0.025);
    const cleanupTimer = setTimeout(() => {
      try {
        filter?.disconnect();
        bus.disconnect();
      } catch {
        // Already disconnected
      }
    }, 200);
    cleanupTimer?.unref?.();
    musicBus = null;
    musicFilter = null;
  }
}

function syncMusic() {
  if (!context || !musicEnabled || !matchActive) {
    stopMusic();
    return;
  }
  if (musicTimer !== null) return;
  musicBus = context.createGain();
  musicBus.connect(master);

  musicFilter = context.createBiquadFilter();
  musicFilter.type = "lowpass";
  musicFilter.connect(musicBus);
  applyMusicMix(true);

  nextNote = context.currentTime;
  noteIndex = 0;
  scheduleMusic();
  musicTimer = setInterval(scheduleMusic, 90);
  musicTimer?.unref?.();
}

/**
 * Initialize and resume the Web Audio API context safely on first user gesture.
 */
function unlock() {
  const AudioContextClass = getAudioContextClass();
  if (!AudioContextClass) return false;
  if (!context) {
    try {
      const audioContext = new AudioContextClass();
      const output = audioContext.createGain();
      output.gain.value = 0.34;
      output.connect(audioContext.destination);

      const sfx = audioContext.createGain();
      sfx.gain.value = sfxEnabled ? 1.0 : 0.0;
      sfx.connect(output);

      context = audioContext;
      master = output;
      sfxBus = sfx;
      syncMusic();
    } catch (error) {
      console.error("Could not initialize game audio:", error);
      return false;
    }
  }
  if (context.state !== "running" && context.state !== "closed" && !resumePending) {
    resumePending = true;
    context.resume().catch((error) => {
      console.error("Could not resume game audio:", error);
    }).finally(() => {
      resumePending = false;
    });
  }
  return true;
}

/**
 * Character Select cursor blip: retro 90s FM-synth blip.
 */
function select() {
  if (!context || !sfxEnabled) return;
  playFM(680, 960, 340, 260, 0.068, 0.18, { carrierType: "sine", modType: "triangle" });
}

/**
 * Candidate Lock-In: dramatic 90s two-tone arcade confirmation chord.
 */
function confirm() {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;
  // Tone 1 (root power interval)
  playFM(523.25, 523.25, 261.63, 180, 0.13, 0.16, { carrierType: "square", start: now, pan: -0.2 });
  playTone(783.99, 783.99, 0.13, 0.12, "sawtooth", now, sfxBus, 0.2);
  // Tone 2 (octave fifth resolution chord)
  playFM(659.25, 659.25, 329.63, 210, 0.28, 0.17, { carrierType: "square", start: now + 0.095, pan: -0.15 });
  playTone(1046.5, 1046.5, 0.30, 0.15, "triangle", now + 0.095, sfxBus, 0.15);
}

/**
 * Attack swing whoosh:
 * - Light (U, J): filtered white-noise sweep 800Hz -> 250Hz over 90ms
 * - Heavy (I, K, Launcher, Combo finisher): deeper 500Hz -> 120Hz noise sweep (140ms) + sub-bass drop
 */
function swing(option = false) {
  if (!context || !sfxEnabled) return;
  const isObj = typeof option === "object" && option !== null;
  const heavy = isObj ? Boolean(option.heavy || option.kick) : Boolean(option);
  const pan = isObj ? (option.pan ?? 0) : 0;

  if (heavy) {
    playNoiseSweep(0.14, 0.18, 500, 120, "bandpass", { q: 1.4, pan });
    playTone(125, 42, 0.14, 0.22, "sine", context.currentTime, sfxBus, pan);
  } else {
    playNoiseSweep(0.09, 0.14, 800, 250, "bandpass", { q: 1.5, pan });
    playTone(190, 80, 0.075, 0.09, "triangle", context.currentTime, sfxBus, pan);
  }
}

/**
 * Heavy / Launcher / Counter crash: deep bass boom + metallic ring modulation crash + stereo slapback.
 */
function heavyImpactCrash(pan = 0, comboBoost = 1) {
  const now = context.currentTime;
  const crashOut = context.createGain();
  crashOut.gain.setValueAtTime(1, now);
  connectWithPan(crashOut, sfxBus, pan);
  addStereoSlapback(crashOut, 0.055, 0.32, sfxBus);

  // Deep sub-bass boom
  playTone(105, 30, 0.44, 0.72, "sine", now, crashOut);
  playTone(210 * comboBoost, 56 * comboBoost, 0.22, 0.28, "triangle", now, crashOut);

  // Metallic ring-modulation crash (carrier gain modulated by bipolar HF modulator)
  const carrier = context.createOscillator();
  const mod = context.createOscillator();
  const ringGain = context.createGain();
  const modDepth = context.createGain();
  const env = context.createGain();
  carrier.type = "square";
  mod.type = "sawtooth";
  carrier.frequency.setValueAtTime(440 * comboBoost, now);
  carrier.frequency.exponentialRampToValueAtTime(175 * comboBoost, now + 0.24);
  mod.frequency.setValueAtTime(670 * comboBoost, now);
  mod.frequency.exponentialRampToValueAtTime(290 * comboBoost, now + 0.24);
  ringGain.gain.setValueAtTime(0, now);
  modDepth.gain.setValueAtTime(0.65, now);
  env.gain.setValueAtTime(0.24, now);
  env.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
  carrier.connect(ringGain);
  mod.connect(modDepth);
  modDepth.connect(ringGain.gain);
  ringGain.connect(env);
  env.connect(crashOut);
  carrier.start(now);
  mod.start(now);
  carrier.stop(now + 0.24);
  mod.stop(now + 0.24);

  // Crunch noise blast
  playNoiseSweep(0.32, 0.30, 2100 * comboBoost, 580 * comboBoost, "bandpass", { q: 0.9, start: now, destination: crashOut });
  scheduleDisconnect([crashOut, ringGain, modDepth, env], 700);
}

/**
 * Combat Impact SFX:
 * - Guard / Block: tight metallic high-pass clack (1800Hz triangle burst + high-pass crack)
 * - Heavy / Counter / Launcher: deep bass boom + metallic ring modulation + stereo slapback
 * - Normal hit: punchy sine thud (140Hz -> 42Hz) + crisp transient snap (pitches up subtly on comboHits >= 2)
 */
function impact({ blocked = false, launch = false, heavy = false, counter = false, special = false, pan = 0, comboHits = 1 } = {}) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;

  if (blocked) {
    // Tight metallic 1800Hz triangle burst + crisp high-pass guard clack
    playTone(1800, 1280, 0.085, 0.20, "triangle", now, sfxBus, pan);
    playTone(1120, 860, 0.11, 0.14, "square", now, sfxBus, pan);
    playNoiseSweep(0.085, 0.20, 2400, 1800, "highpass", { q: 1.0, start: now, destination: sfxBus, pan });
    return;
  }

  const comboSteps = comboHits >= 2 ? Math.min(8, Math.floor(comboHits) - 1) : 0;
  const comboBoost = 1 + comboSteps * 0.065;

  if (launch || heavy || counter || special) {
    heavyImpactCrash(pan, comboBoost);
    return;
  }

  // Normal hit impact: low-end sine thud (140Hz -> 42Hz) + crisp combo-escalating transient snap
  playTone(140, 42, 0.16, 0.48, "sine", now, sfxBus, pan);
  playTone(280 * comboBoost, 95 * comboBoost, 0.06, 0.22, "triangle", now, sfxBus, pan);
  playNoiseSweep(0.065, 0.18, 1250 * comboBoost, 420 * comboBoost, "bandpass", { q: 1.1, start: now, destination: sfxBus, pan });
}

/**
 * Simultaneous Melee Clash: bright dual-metallic ring-modulated clang + upward spark ping.
 */
function clash(pan = 0) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;
  const clashOut = context.createGain();
  clashOut.gain.setValueAtTime(1, now);
  connectWithPan(clashOut, sfxBus, pan);
  addStereoSlapback(clashOut, 0.04, 0.24, sfxBus, 650);

  // Dual-metallic ring-modulated clang
  const carrier = context.createOscillator();
  const mod = context.createOscillator();
  const ringGain = context.createGain();
  const modDepth = context.createGain();
  const env = context.createGain();
  carrier.type = "square";
  mod.type = "sawtooth";
  carrier.frequency.setValueAtTime(920, now);
  carrier.frequency.exponentialRampToValueAtTime(540, now + 0.18);
  mod.frequency.setValueAtTime(1480, now);
  mod.frequency.exponentialRampToValueAtTime(1020, now + 0.18);
  ringGain.gain.setValueAtTime(0, now);
  modDepth.gain.setValueAtTime(0.75, now);
  env.gain.setValueAtTime(0.22, now);
  env.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
  carrier.connect(ringGain);
  mod.connect(modDepth);
  modDepth.connect(ringGain.gain);
  ringGain.connect(env);
  env.connect(clashOut);
  carrier.start(now);
  mod.start(now);
  carrier.stop(now + 0.18);
  mod.stop(now + 0.18);

  // Secondary FM metallic clang + upward spark ping
  playFM(1320, 880, 2190, 760, 0.16, 0.20, { carrierType: "triangle", modType: "square", start: now, destination: clashOut });
  playTone(1480, 2960, 0.12, 0.18, "sine", now + 0.015, clashOut);
  playTone(2200, 3840, 0.09, 0.11, "triangle", now + 0.025, clashOut);
  playNoiseSweep(0.08, 0.16, 4200, 2200, "highpass", { q: 1.4, start: now, destination: clashOut });
  scheduleDisconnect([clashOut, ringGain, modDepth, env], 650);
}

/**
 * President's Brass Bell (Campanello di Montecitorio) using inharmonic metallic FM partials
 * (1046Hz + 2410Hz + 3680Hz shimmer):
 * - "start": crisp triple ring (DING-DING-DING!) at Round Start
 * - "warning": urgent double ring for the 10-second timer warning
 * - "ko": dramatic rapid bell flurry + resonance on K.O.
 */
function strikeBrassBell(start, duration, volume, pitchScale = 1, destination = sfxBus, pan = 0) {
  playFM(1046 * pitchScale, 1042 * pitchScale, 2410 * pitchScale, 620, duration, volume, {
    carrierType: "sine",
    modType: "triangle",
    start,
    destination,
    pan
  });
  playTone(2410 * pitchScale, 2395 * pitchScale, duration * 0.72, volume * 0.52, "triangle", start, destination, pan);
  playTone(3680 * pitchScale, 3650 * pitchScale, duration * 0.48, volume * 0.30, "sine", start, destination, pan);
  playTone(520 * pitchScale, 190 * pitchScale, 0.024, volume * 0.36, "triangle", start, destination, pan);
}

function bell(kind = "start", pan = 0) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;

  if (kind === "warning") {
    strikeBrassBell(now, 0.28, 0.21, 1.05, sfxBus, pan);
    strikeBrassBell(now + 0.115, 0.42, 0.24, 1.12, sfxBus, pan);
    return;
  }

  if (kind === "ko") {
    const bellBus = context.createGain();
    bellBus.gain.setValueAtTime(1, now);
    connectWithPan(bellBus, sfxBus, pan);
    addStereoSlapback(bellBus, 0.065, 0.30, sfxBus, 1300);

    const flurry = [
      { offset: 0.00, duration: 0.22, vol: 0.18, pitch: 1.00 },
      { offset: 0.075, duration: 0.22, vol: 0.20, pitch: 1.03 },
      { offset: 0.145, duration: 0.24, vol: 0.21, pitch: 0.99 },
      { offset: 0.215, duration: 0.26, vol: 0.22, pitch: 1.04 },
      { offset: 0.29, duration: 0.76, vol: 0.26, pitch: 1.00 }
    ];
    for (const hit of flurry) {
      strikeBrassBell(now + hit.offset, hit.duration, hit.vol, hit.pitch, bellBus, 0);
    }
    scheduleDisconnect([bellBus], 1300);
    return;
  }

  // Default "start": crisp triple ring (DING-DING-DING!)
  strikeBrassBell(now, 0.34, 0.20, 1.00, sfxBus, pan);
  strikeBrassBell(now + 0.14, 0.34, 0.21, 1.015, sfxBus, pan);
  strikeBrassBell(now + 0.28, 0.54, 0.24, 1.00, sfxBus, pan);
}

/**
 * Chamber of Deputies procedural crowd reactions (filtered noise + bandpass formant swells):
 * - "gasp": quick rising bandpass swell on Counter Hits / Parries
 * - "cheer": warm applause/cheering swell on Specials / heavy combos
 * - "uproar": big stereo parliamentary uproar swell on K.O.
 */
function crowd(kind = "cheer", pan = 0) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;

  if (kind === "gasp") {
    playNoiseEnvelope(0.26, 0.17, 0.045, 480, 1360, "bandpass", { q: 2.6, start: now, destination: sfxBus, pan });
    playNoiseEnvelope(0.22, 0.10, 0.035, 1500, 2900, "bandpass", { q: 2.0, start: now, destination: sfxBus, pan: -pan * 0.4 });
    return;
  }

  if (kind === "uproar") {
    playNoiseEnvelope(1.15, 0.21, 0.14, 420, 980, "bandpass", { q: 1.3, start: now, destination: sfxBus, pan: -0.65 });
    playNoiseEnvelope(1.12, 0.20, 0.17, 560, 1240, "bandpass", { q: 1.4, start: now, destination: sfxBus, pan: 0.65 });
    playNoiseEnvelope(0.95, 0.14, 0.10, 1100, 1850, "bandpass", { q: 2.1, start: now + 0.04, destination: sfxBus, pan });
    playNoiseEnvelope(0.98, 0.09, 0.12, 2800, 1900, "highpass", { q: 0.9, start: now + 0.02, destination: sfxBus, pan: 0 });
    return;
  }

  // Default "cheer": warm parliamentary applause & cheering swell
  playNoiseEnvelope(0.68, 0.16, 0.11, 620, 1180, "bandpass", { q: 1.6, start: now, destination: sfxBus, pan: -0.35 });
  playNoiseEnvelope(0.62, 0.12, 0.14, 1450, 2250, "bandpass", { q: 1.8, start: now + 0.02, destination: sfxBus, pan: 0.35 });
  playNoiseEnvelope(0.56, 0.075, 0.09, 3200, 2400, "highpass", { q: 1.0, start: now, destination: sfxBus, pan });
}

/**
 * Timed Parry: crisp upward chime + deflection ping.
 */
function parry(pan = 0) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;
  playTone(1046.5, 1567.98, 0.11, 0.19, "triangle", now, sfxBus, pan);
  playFM(1680, 2140, 840, 420, 0.18, 0.16, { carrierType: "sine", start: now + 0.035, destination: sfxBus, pan });
}

/**
 * Signature Move (L) Activation: rising synth power-up sweep followed by a dramatic bass drop.
 */
function specialWindup(pan = 0) {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;
  playTone(240, 1220, 0.24, 0.18, "sawtooth", now, sfxBus, pan);
  playTone(480, 1580, 0.20, 0.12, "triangle", now + 0.03, sfxBus, pan);
  // Dramatic bass drop right as the flash lands
  playTone(155, 34, 0.34, 0.44, "sine", now + 0.20, sfxBus, pan);
}

/**
 * K.O. Finish: deep reverberating arcade gong/boom that pitches downward during slow-motion.
 */
function knockout() {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;
  const gongBus = context.createGain();
  gongBus.gain.setValueAtTime(1, now);
  gongBus.connect(sfxBus);
  addStereoSlapback(gongBus, 0.085, 0.42, sfxBus);
  addStereoSlapback(gongBus, 0.17, 0.26, sfxBus);

  // Downward slow-motion arcade gong & sub-boom
  playTone(138, 26, 0.85, 0.72, "sine", now, gongBus);
  playFM(245, 78, 368, 260, 0.82, 0.28, { carrierType: "triangle", modType: "sine", start: now, destination: gongBus });
  playNoiseSweep(0.45, 0.28, 1600, 260, "lowpass", { q: 0.8, start: now, destination: gongBus });
  scheduleDisconnect([gongBus], 1250);
}

/**
 * Per-leader vocal-style formant pitch profiles for Victory Screen typewriter blips:
 * - Bass tier: salvini, calenda
 * - Baritone tier: conte, tajani, bonelli, renzi
 * - Higher tier: meloni, schlein
 */
export const VOICE_PROFILES = {
  salvini: { baseHz: 112, formantHz: 680, wave: "sawtooth" },
  calenda: { baseHz: 124, formantHz: 760, wave: "sawtooth" },
  conte: { baseHz: 152, formantHz: 920, wave: "triangle" },
  tajani: { baseHz: 162, formantHz: 980, wave: "triangle" },
  bonelli: { baseHz: 170, formantHz: 1040, wave: "triangle" },
  renzi: { baseHz: 184, formantHz: 1120, wave: "sawtooth" },
  schlein: { baseHz: 238, formantHz: 1300, wave: "triangle" },
  meloni: { baseHz: 256, formantHz: 1380, wave: "triangle" }
};

export const VICTORY_FANFARE_NOTES = [261.63, 392.00, 523.25]; // C4 -> G4 -> C5

/**
 * Character-pitched 25ms formant-filtered voice blip for victory quote typewriter text.
 */
function voiceBlip(characterId = "", char = "") {
  if (!context || !sfxEnabled) return;
  if (typeof char === "string" && char.length > 0 && /^\s+$/.test(char)) return;
  const profile = VOICE_PROFILES[characterId] || { baseHz: 176, formantHz: 1000, wave: "triangle" };
  const now = context.currentTime;
  const duration = 0.025;
  const code = typeof char === "string" && char.length > 0 ? char.charCodeAt(0) : 65;
  const inflection = 0.96 + ((code % 7) * 0.018);
  const startFreq = profile.baseHz * inflection;

  const osc = context.createOscillator();
  const formant = context.createBiquadFilter();
  const gain = context.createGain();

  osc.type = profile.wave;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(startFreq * 1.08, now + duration);

  formant.type = "bandpass";
  formant.frequency.setValueAtTime(profile.formantHz, now);
  if (formant.Q && typeof formant.Q.setValueAtTime === "function") {
    formant.Q.setValueAtTime(3.2, now);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc.connect(formant);
  formant.connect(gain);
  connectWithPan(gain, sfxBus, 0);

  osc.start(now);
  osc.stop(now + duration);
}

/**
 * 3-note 90s arcade brass-synth fanfare (C4 -> G4 -> C5) with warm low-pass filter sweep.
 */
function victoryFanfare() {
  if (!context || !sfxEnabled) return;
  const now = context.currentTime;

  const brassFilter = context.createBiquadFilter();
  brassFilter.type = "lowpass";
  brassFilter.frequency.setValueAtTime(520, now);
  brassFilter.frequency.exponentialRampToValueAtTime(2950, now + 0.34);
  brassFilter.frequency.exponentialRampToValueAtTime(1400, now + 0.86);
  if (brassFilter.Q && typeof brassFilter.Q.setValueAtTime === "function") {
    brassFilter.Q.setValueAtTime(1.6, now);
  }
  brassFilter.connect(sfxBus);

  const steps = [
    { freq: VICTORY_FANFARE_NOTES[0], offset: 0.00, duration: 0.16, pan: -0.18, vol: 0.16 },
    { freq: VICTORY_FANFARE_NOTES[1], offset: 0.14, duration: 0.18, pan: 0.18, vol: 0.18 },
    { freq: VICTORY_FANFARE_NOTES[2], offset: 0.28, duration: 0.58, pan: 0.0, vol: 0.22 }
  ];

  for (const note of steps) {
    const start = now + note.offset;
    // Dual detuned sawtooth brass + warm triangle body
    playTone(note.freq, note.freq * 1.003, note.duration, note.vol, "sawtooth", start, brassFilter, note.pan);
    playTone(note.freq * 1.005, note.freq * 1.007, note.duration, note.vol * 0.72, "sawtooth", start, brassFilter, -note.pan * 0.6);
    playTone(note.freq * 0.5, note.freq * 0.5, note.duration, note.vol * 0.55, "triangle", start, brassFilter, note.pan);
  }
  // Harmonic fifth shimmer under the triumphant final C5 stab
  playTone(VICTORY_FANFARE_NOTES[1], VICTORY_FANFARE_NOTES[1], 0.54, 0.10, "sawtooth", now + 0.28, brassFilter, -0.12);
  scheduleDisconnect([brassFilter], 1100);
}

/**
 * Empty click cue when L is pressed below 100% Super Meter.
 */
function emptyClick(pan = 0) {
  if (!context || !sfxEnabled) return;
  playTone(260, 130, 0.045, 0.09, "triangle", context.currentTime, sfxBus, pan);
}

export const sound = {
  get available() {
    return Boolean(getAudioContextClass());
  },
  unlock,
  select,
  confirm,
  swing,
  impact,
  clash,
  bell,
  crowd,
  parry,
  knockout,
  voiceBlip,
  victoryFanfare,
  emptyClick,
  specialWindup,
  setTrack(trackName) {
    const resolved = Object.hasOwn(MUSIC_TRACKS, trackName) ? trackName : "chamber";
    const changed = resolved !== currentTrack;
    currentTrack = resolved;
    if (changed) {
      noteIndex = 0;
      applyMusicMix(false);
    }
  },
  getTrack() {
    return currentTrack;
  },
  setUrgency(urgent) {
    musicUrgent = Boolean(urgent);
  },
  isUrgent() {
    return musicUrgent;
  },
  setPaused(paused) {
    musicPaused = Boolean(paused);
    applyMusicMix(false);
  },
  isPaused() {
    return musicPaused;
  },
  setMusicEnabled(enabled) {
    musicEnabled = Boolean(enabled);
    syncMusic();
  },
  isMusicEnabled() {
    return musicEnabled;
  },
  setSfxEnabled(enabled) {
    sfxEnabled = Boolean(enabled);
    syncSfxGain();
  },
  isSfxEnabled() {
    return sfxEnabled;
  },
  startMatch() {
    matchActive = true;
    syncMusic();
  },
  stopMatch() {
    matchActive = false;
    syncMusic();
  }
};
