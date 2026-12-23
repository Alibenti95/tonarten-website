/* The page is in a key: the one chosen on the circle of fifths. The keyboard shows its scale and its tonic, and every
   example sounds in it, as in the app. All tones are generated here; nothing is loaded, stored or sent. */
(() => {
  "use strict";
  const stage = document.querySelector(".stage");
  if (!stage) return;

  const root = document.documentElement;
  const german = root.lang === "de";
  const words = JSON.parse(stage.dataset.words);
  const systemIsDark = window.matchMedia("(prefers-color-scheme: dark)");
  const spots = [...stage.querySelectorAll(".spot input")];
  const keyboard = stage.querySelector(".keys");
  const notes = new Map([...stage.querySelectorAll(".note")].map((note) => [Number(note.dataset.midi), note]));
  const lowest = Math.min(...notes.keys());
  const highest = Math.max(...notes.keys());

  // Theory

  const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
  const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

  /** The written name of a note: letter and -1, 0 or +1 accidentals (more do not occur in these 24 keys). */
  const noteName = (letter, accidental) => {
    if (!german) return letter + ["♭", "", "♯"][accidental + 1];
    if (letter === "B") return ["B", "H", "His"][accidental + 1];
    if (accidental > 0) return letter + "is";
    if (accidental < 0) return letter === "E" || letter === "A" ? letter + "s" : letter + "es";
    return letter;
  };

  /** A key from the value of its radio button, such as "F#-minor": its name and the names of its seven notes. */
  const readKey = (value) => {
    const [tonic, mode] = value.split("-");
    const letter = tonic[0];
    const accidental = tonic[1] === "#" ? 1 : tonic[1] === "b" ? -1 : 0;
    const pitch = (NATURAL[letter] + accidental + 12) % 12;
    const names = SCALE[mode].map((offset, index) => {
      const step = LETTERS[(LETTERS.indexOf(letter) + index) % 7];
      const difference = ((pitch + offset - NATURAL[step] + 18) % 12) - 6;
      return { pitch: (pitch + offset) % 12, name: noteName(step, difference) };
    });
    const home = noteName(letter, accidental);
    const name = german
      ? (mode === "major" ? home + "-Dur" : home.toLowerCase() + "-Moll")
      : home + (mode === "major" ? " major" : " minor");
    return { mode, pitch, names, name, tonic: 60 + pitch };   // the tonic from C4 to B4
  };

  // Sound: a struck string from eight partials, higher notes shorter

  let audio = null;
  let output = null;
  let string = null;

  const wake = () => {
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      // An ear trainer must be heard with the ring switch off, but only after a press.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
      audio = new Context();
      const limiter = audio.createDynamicsCompressor();
      output = audio.createGain();
      output.gain.value = 0.42;
      output.connect(limiter).connect(audio.destination);
      const partials = [0, 1, 0.56, 0.36, 0.2, 0.13, 0.08, 0.02, 0.04];
      string = audio.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
    }
    if (audio.state === "suspended") audio.resume();
    return true;
  };

  /** Starts a note at `start`; without a length it sounds until the returned function is called. */
  const strike = (midi, start, length, level = 0.5) => {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const fade = Math.min(2.6, Math.max(0.7, 1.9 * (261.63 / frequency) ** 0.6));
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    tone.setPeriodicWave(string);
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + 0.004);
    envelope.gain.setTargetAtTime(0, start + 0.004, fade);
    tone.connect(envelope).connect(output);
    tone.start(start);
    const release = (at) => {
      envelope.gain.cancelScheduledValues(at);
      envelope.gain.setTargetAtTime(0, at, 0.06);
      tone.stop(at + 0.5);
    };
    if (length) release(start + length);
    return (at = audio.currentTime) => release(at);
  };

  // The examples, in semitones from the tonic; one entry: start, length, notes

  const inRow = (steps, length, last = length) =>
    steps.map((step, index) => [index * length, index === steps.length - 1 ? last : length * 0.93, [step]]);
  const after = (seconds, part) => part.map(([start, length, steps]) => [start + seconds, length, steps]);

  const examples = {
    cadence: (minor) => [
      [0, 0.7, [-12, minor ? 3 : 4, 7, 12]],
      [0.75, 0.7, [-7, 5, minor ? 8 : 9, 12]],
      [1.5, 0.7, [-5, 2, 7, minor ? 10 : 11]],
      [2.25, 1.5, [-12, minor ? 3 : 4, 7, 12]],
    ],
    scale: (minor) => inRow([...SCALE[minor ? "minor" : "major"], 12], 0.3, 1.2),
    triad: (minor) => [...inRow([0, minor ? 3 : 4, 7], 0.42), [1.4, 1.6, [0, minor ? 3 : 4, 7]]],
    degree: (minor) => [
      [0, 1, [-12, 0, minor ? 3 : 4, 7]],
      [1.4, 0.8, [7]],
      ...after(2.5, inRow([7, 5, minor ? 3 : 4, 2, 0], 0.32, 1.2)),
    ],
    chord: (minor) => [
      [0, 1, [-12, 0, minor ? 3 : 4, 7]],
      [1.4, 1.8, minor ? [-4, 0, 3, 8] : [-3, 0, 4, 9]],
    ],
    outside: (minor) => inRow([0, 2, minor ? 3 : 4, 6, 7], 0.42, 1.2),
    melody: (minor) => [
      ...inRow([0, minor ? 3 : 4, 7], 0.36),
      ...after(1.08, inRow([5, 2, 0], 0.36, 1.2)),
    ],
    interval: () => [...inRow([0, 7], 0.7), [1.6, 1.6, [0, 7]]],
  };

  // State: the key, and what sounds

  let key = null;
  let chosen = false;
  let playing = null;

  const light = (midi, isOn) => {
    const note = notes.get(midi);
    if (note) note.classList.toggle("is-sounding", isOn);
  };

  const stop = () => {
    if (!playing) return;
    playing.timers.forEach(clearTimeout);
    playing.releases.forEach((release) => release());
    playing.lit.forEach((midi) => light(midi, false));
    playing.button.classList.remove("is-down");
    playing.button.setAttribute("aria-pressed", "false");
    playing = null;
  };

  const play = (button) => {
    const again = playing && playing.button === button;
    stop();
    if (again || !wake()) return;
    const run = { button, timers: [], releases: [], lit: new Set() };
    const start = audio.currentTime + 0.06;
    let end = 0;
    for (const [at, length, steps] of examples[button.dataset.example](key.mode === "minor")) {
      const level = steps.length > 1 ? 0.3 : 0.5;
      const midis = steps.map((step) => key.tonic + step);
      midis.forEach((midi) => run.releases.push(strike(midi, start + at, length, level)));
      run.timers.push(setTimeout(() => midis.forEach((midi) => { run.lit.add(midi); light(midi, true); }), 60 + at * 1000));
      run.timers.push(setTimeout(() => midis.forEach((midi) => light(midi, false)), 60 + (at + length) * 1000));
      end = Math.max(end, at + length);
    }
    playing = run;
    run.timers.push(setTimeout(stop, 60 + end * 1000));
    button.classList.add("is-down");
    button.setAttribute("aria-pressed", "true");
  };

  /** Writes the key onto the page: names, marks, light or dark. */
  const show = (value) => {
    stop();
    key = readKey(value);
    if (chosen) root.dataset.mode = key.mode;
    stage.querySelectorAll("[data-key-name]").forEach((place) => { place.textContent = key.name; });
    for (const [midi, note] of notes) {
      const degree = key.names.findIndex((entry) => entry.pitch === midi % 12);
      const [, label] = note.children;
      note.classList.toggle("in-key", degree >= 0);
      note.classList.toggle("is-tonic", degree === 0);
      label.textContent = degree >= 0 ? key.names[degree].name : "";
      const plain = note.dataset.name;
      note.setAttribute("aria-label", degree < 0 ? plain
        : degree === 0 ? `${key.names[0].name}, ${words.tonic}`
          : `${key.names[degree].name}, ${words.degree} ${degree + 1}`);
    }
    const home = notes.get(key.tonic);
    keyboard.scrollTo({ left: Math.max(0, home.offsetLeft - home.offsetWidth * 0.6) });
  };

  spots.forEach((spot) => {
    spot.disabled = false;
    spot.addEventListener("change", () => {
      chosen = true;
      show(spot.value);
      play(stage.querySelector('[data-example="cadence"]'));
    });
  });

  stage.querySelectorAll("[data-example]").forEach((button) => {
    button.hidden = false;
    button.addEventListener("click", () => play(button));
  });

  // The keyboard: one stop for the Tab key, arrows from key to key

  let held = null;
  const letGo = () => {
    if (!held) return;
    held.release();
    light(held.midi, false);
    held = null;
  };
  const press = (midi) => {
    letGo();
    if (!wake()) return;
    stop();
    held = { midi, release: strike(midi, audio.currentTime, 0) };
    light(midi, true);
  };

  for (const [midi, note] of notes) {
    note.disabled = false;
    note.tabIndex = midi === 60 ? 0 : -1;
    note.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      press(midi);
    });
    note.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && event.buttons === 1 && held) press(midi);
    });
    note.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (step) {
        event.preventDefault();
        const next = notes.get(Math.min(highest, Math.max(lowest, midi + step)));
        note.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      } else if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault();
        press(midi);
      }
    });
    note.addEventListener("keyup", (event) => {
      if (event.key === "Enter" || event.key === " ") letGo();
    });
    note.addEventListener("blur", letGo);
    // A click without a pointer, as assistive technology sends it.
    note.addEventListener("click", (event) => {
      if (event.detail || held || !wake()) return;
      stop();
      strike(midi, audio.currentTime, 0.7);
    });
  }
  ["pointerup", "pointercancel"].forEach((name) => window.addEventListener(name, letGo));
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); letGo(); } });

  // Light starts in C major, dark in A minor: the same seven notes with another home.
  const start = () => {
    const value = systemIsDark.matches ? "A-minor" : "C-major";
    const spot = spots.find((candidate) => candidate.value === value);
    spot.checked = true;
    show(value);
  };
  systemIsDark.addEventListener("change", () => { if (!chosen) start(); });
  start();
  root.classList.add("is-ready");
})();
