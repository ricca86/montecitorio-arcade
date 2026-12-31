import assert from "node:assert/strict";
import test from "node:test";

function createMockAudioEnv() {
  const created = [];
  const timers = new Map();
  let timerId = 0;
  let audioContext = null;

  class Param {
    constructor(name) {
      this.name = name;
      this.value = 0;
      this.calls = [];
    }
    setValueAtTime(value, time) {
      this.value = value;
      this.calls.push({ op: "set", value, time });
    }
    exponentialRampToValueAtTime(value, time) {
      this.calls.push({ op: "exp", value, time });
    }
    setTargetAtTime(value, time, timeConstant) {
      this.value = value;
      this.calls.push({ op: "target", value, time, timeConstant });
    }
  }

  class Node {
    constructor(kind) {
      this.kind = kind;
      this.type = "";
      this.gain = new Param("gain");
      this.frequency = new Param("frequency");
      this.Q = new Param("Q");
      this.delayTime = new Param("delayTime");
      this.pan = new Param("pan");
      this.connections = [];
      created.push(this);
    }
    connect(target) {
      this.connections.push(target);
    }
    disconnect() {
      this.disconnected = true;
    }
    start(t = 0) {
      this.startedAt = t;
    }
    stop(t = 0) {
      this.stoppedAt = t;
    }
  }

  class MockAudioContext {
    constructor() {
      audioContext = this;
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.destination = new Node("destination");
    }
    resume() {
      this.state = "running";
      return Promise.resolve();
    }
    createGain() { return new Node("gain"); }
    createOscillator() { return new Node("oscillator"); }
    createBiquadFilter() { return new Node("filter"); }
    createBufferSource() { return new Node("noise"); }
    createDelay() { return new Node("delay"); }
    createStereoPanner() { return new Node("panner"); }
    createBuffer() { return { getChannelData: () => new Float32Array(this.sampleRate) }; }
  }

  return {
    created,
    timers,
    getContext: () => audioContext,
    install() {
      const saved = {
        window: globalThis.window,
        setInterval: globalThis.setInterval,
        clearInterval: globalThis.clearInterval,
        setTimeout: globalThis.setTimeout
      };
      globalThis.window = { AudioContext: MockAudioContext };
      globalThis.setInterval = (cb) => {
        const id = ++timerId;
        timers.set(id, cb);
        return id;
      };
      globalThis.clearInterval = (id) => timers.delete(id);
      globalThis.setTimeout = (cb) => {
        cb();
        return { unref() {} };
      };
      return () => {
        globalThis.window = saved.window;
        globalThis.setInterval = saved.setInterval;
        globalThis.clearInterval = saved.clearInterval;
        globalThis.setTimeout = saved.setTimeout;
      };
    }
  };
}

test("MUSIC_TRACKS exports 64-step chamber and boss tracks with bar pads and distinct boss characteristics", async () => {
  const mod = await import("../sound-engine.js");
  const facade = await import("../sound.js");
  const { MUSIC_TRACKS } = mod;

  assert.ok(MUSIC_TRACKS);
  assert.equal(facade.MUSIC_TRACKS, MUSIC_TRACKS);

  for (const key of ["chamber", "boss"]) {
    const track = MUSIC_TRACKS[key];
    assert.ok(track, `Track ${key} must exist`);
    assert.equal(track.steps, 64);
    assert.equal(track.bass.length, 64);
    assert.equal(track.lead.length, 64);
    assert.ok(Array.isArray(track.pads[0]) && track.pads[0].length >= 3);
    assert.ok(Array.isArray(track.pads[16]) && track.pads[16].length >= 3);
    assert.ok(Array.isArray(track.pads[32]) && track.pads[32].length >= 3);
    assert.ok(Array.isArray(track.pads[48]) && track.pads[48].length >= 3);
    assert.ok(track.kickSteps.size > 0);
    assert.ok(track.snareSteps.size > 0);
    assert.ok(track.hatSteps.size > 0);
  }

  assert.ok(MUSIC_TRACKS.boss.filterQ > MUSIC_TRACKS.chamber.filterQ, "Boss track should have higher filter resonance");
  assert.ok(MUSIC_TRACKS.boss.kickSteps.size > MUSIC_TRACKS.chamber.kickSteps.size, "Boss track should have denser double-kick accents");
});

test("setTrack, setUrgency, and setPaused update state and modulate musicFilter / musicBus cleanly", async () => {
  const env = createMockAudioEnv();
  const restore = env.install();
  try {
    const { sound, MUSIC_STEP_SECONDS, MUSIC_TRACKS } = await import(`../sound-engine.js?dyn=${Date.now()}`);
    assert.equal(sound.getTrack(), "chamber");
    assert.equal(sound.isUrgent(), false);
    assert.equal(sound.isPaused(), false);
    assert.equal(sound.unlock(), true);

    env.created.length = 0;
    sound.setMusicEnabled(true);
    sound.startMatch();

    const musicBus = env.created.find((n) => n.kind === "gain");
    const musicFilter = env.created.find((n) => n.kind === "filter" && n.type === "lowpass");
    assert.ok(musicBus, "musicBus should be created");
    assert.ok(musicFilter, "musicFilter should be created");
    assert.equal(musicFilter.Q.calls[0].value, MUSIC_TRACKS.chamber.filterQ);

    // Switch to boss track
    sound.setTrack("boss");
    assert.equal(sound.getTrack(), "boss");
    assert.ok(
      musicFilter.Q.calls.some((c) => c.value === MUSIC_TRACKS.boss.filterQ),
      "switching to boss track updates filter Q"
    );

    // Pause muffling drops filter frequency to ~340Hz and bus gain to ~0.18
    sound.setPaused(true);
    assert.equal(sound.isPaused(), true);
    assert.equal(musicFilter.frequency.calls.at(-1).value, 340);
    assert.equal(musicBus.gain.calls.at(-1).value, 0.18);

    // Advance music scheduler while paused: filter frequency must stay muffled (no downbeat sweep override)
    const callsBeforeTick = musicFilter.frequency.calls.length;
    env.getContext().currentTime += 0.5;
    [...env.timers.values()][0]();
    assert.equal(musicFilter.frequency.calls.length, callsBeforeTick, "downbeat sweep must not override paused muffle");

    // Unpause restores filter cutoff and gain
    sound.setPaused(false);
    assert.equal(sound.isPaused(), false);
    assert.equal(musicFilter.frequency.calls.at(-1).value, MUSIC_TRACKS.boss.filterBaseHz);
    assert.equal(musicBus.gain.calls.at(-1).value, 0.38);

    // Urgency mode tightens step spacing by ~8% and adds double-time 16th hi-hats
    sound.setUrgency(true);
    assert.equal(sound.isUrgent(), true);
    env.created.length = 0;
    const ctx = env.getContext();
    ctx.currentTime += 0.6;
    [...env.timers.values()][0]();
    const sawNotes = env.created.filter((n) => n.kind === "oscillator" && n.type === "sawtooth");
    assert.ok(sawNotes.length >= 2, "scheduler should emit consecutive bass notes");
    const delta = sawNotes[1].startedAt - sawNotes[0].startedAt;
    assert.ok(
      Math.abs(delta - MUSIC_STEP_SECONDS * 0.92) < 1e-6,
      `expected urgent step duration ~${MUSIC_STEP_SECONDS * 0.92}, got ${delta}`
    );

    // Every scheduled step during urgency must trigger a 16th hi-hat
    const hatFilters = env.created.filter(
      (n) => n.kind === "filter" && n.type === "highpass" && n.frequency.calls[0]?.value === 7600
    );
    assert.equal(hatFilters.length, sawNotes.length, "urgency mode should fire 16th hi-hats on every step");

    sound.setUrgency(false);
    assert.equal(sound.isUrgent(), false);
    sound.stopMatch();
    assert.equal(env.timers.size, 0);
  } finally {
    restore();
  }
});

test("bell, crowd, clash, combo impact, and panned emptyClick synthesize cleanly and respect sfxEnabled", async () => {
  const env = createMockAudioEnv();
  const restore = env.install();
  try {
    const { sound } = await import(`../sound-engine.js?sfx=${Date.now()}`);
    assert.equal(sound.unlock(), true);

    const reset = () => { env.created.length = 0; };

    // President's Brass Bell: start (triple), warning (double), ko (flurry + resonance)
    reset();
    sound.bell("start");
    const startBellOscs = env.created.filter((n) => n.kind === "oscillator");
    assert.ok(startBellOscs.some((o) => Math.abs(o.frequency.calls[0]?.value - 1046) < 2));
    assert.ok(startBellOscs.some((o) => Math.abs(o.frequency.calls[0]?.value - 2410) < 5));
    assert.ok(startBellOscs.some((o) => Math.abs(o.frequency.calls[0]?.value - 3680) < 5));

    reset();
    sound.bell("warning");
    const warnOscs = env.created.filter((n) => n.kind === "oscillator");
    assert.ok(warnOscs.length >= 8 && warnOscs.length < startBellOscs.length);

    reset();
    sound.bell("ko");
    assert.ok(env.created.filter((n) => n.kind === "oscillator").length > startBellOscs.length);
    assert.ok(env.created.some((n) => n.kind === "delay"), "ko bell should include chamber slapback resonance");

    // Chamber of Deputies Crowd SFX: gasp, cheer, uproar
    for (const kind of ["gasp", "cheer", "uproar"]) {
      reset();
      sound.crowd(kind);
      const noises = env.created.filter((n) => n.kind === "noise");
      const bandpassFilters = env.created.filter((n) => n.kind === "filter" && n.type === "bandpass");
      assert.ok(noises.length >= 2, `crowd("${kind}") should emit layered filtered noise`);
      assert.ok(bandpassFilters.length >= 2, `crowd("${kind}") should use bandpass formants`);
    }

    // Simultaneous Melee Clash
    reset();
    sound.clash(-0.25);
    assert.ok(env.created.some((n) => n.kind === "panner"));
    assert.ok(env.created.some((n) => n.kind === "delay"));
    assert.ok(env.created.some((n) => n.kind === "gain" && n.connections.some((c) => c.name === "gain")));
    assert.ok(
      env.created.some(
        (n) => n.kind === "oscillator" && n.frequency.calls[1]?.value > n.frequency.calls[0]?.value
      ),
      "clash should include an upward spark ping"
    );

    // Impact comboHits escalation
    reset();
    sound.impact({ comboHits: 1 });
    const snap1 = env.created.find((n) => n.kind === "oscillator" && n.type === "triangle");
    reset();
    sound.impact({ comboHits: 4 });
    const snap4 = env.created.find((n) => n.kind === "oscillator" && n.type === "triangle");
    assert.ok(snap1 && snap4);
    assert.ok(
      snap4.frequency.calls[0].value > snap1.frequency.calls[0].value,
      "comboHits >= 2 should pitch up the transient snap"
    );
    assert.doesNotThrow(() => sound.impact({ heavy: true, comboHits: 5, pan: 0.4 }));

    // emptyClick with optional stereo pan
    reset();
    sound.emptyClick(0.35);
    assert.ok(env.created.some((n) => n.kind === "oscillator"));
    assert.ok(env.created.some((n) => n.kind === "panner"));

    // Respect sfxEnabled = false for all new SFX
    sound.setSfxEnabled(false);
    reset();
    sound.bell("start");
    sound.bell("warning");
    sound.bell("ko");
    sound.crowd("gasp");
    sound.crowd("cheer");
    sound.crowd("uproar");
    sound.clash(0.2);
    sound.impact({ comboHits: 4 });
    sound.emptyClick(-0.2);
    assert.equal(env.created.length, 0, "all new SFX must stay silent when sfxEnabled is false");
    sound.setSfxEnabled(true);
  } finally {
    restore();
  }
});
