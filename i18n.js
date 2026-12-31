export const SUPPORTED_LANGS = ["en", "it"];

export const TRANSLATIONS = {
  en: {
    eyebrow: "Choose your representative",
    selectHeading: "Select your fighter",
    modeArcade: "[ 1P ARCADE LADDER ]",
    modeVersus: "[ 2P LOCAL VERSUS ]",
    modeQuick: "[ QUICK MATCH ]",
    modeSurvival: "[ SURVIVAL ]",
    modeTraining: "[ TRAINING DOJO ]",
    chamberTime: "CHAMBER TIME",
    difficultyLabel: "DIFFICULTY",
    startArcade: "Enter the chamber",
    startVersus: "Start 2P Versus",
    startQuick: "Start Quick Match",
    startSurvival: "Enter Survival",
    startTraining: "Enter Training Dojo",
    pauseTitle: "PARLIAMENTARY RECESS",
    resume: "RESUME BOUT",
    restart: "RESTART ROUND",
    returnSelect: "FIGHTER SELECT",
    keybindsTitle: "CONTROLS PRESET",
    hintStrip: "MOVE: A/D · STEP: W/S · ATTACK: U/I/J/K · GRAB: H · SPECIAL: L · PAUSE: ESC",
    randomFighter: "RANDOM",
    sessionScore: "SESSION SCORE",
    trainingReset: "RESET POSITIONS",
    trainingDummy: "DUMMY BEHAVIOR",
    crtOn: "CRT: ON",
    crtOff: "CRT: OFF",
    shakeOn: "SHAKE: ON",
    shakeOff: "SHAKE: OFF",
    sfxOn: "SFX: ON",
    sfxOff: "SFX: OFF",
    musicOn: "MUSIC: ON",
    musicOff: "MUSIC: OFF",
    touchOn: "TOUCH PAD: ON",
    touchOff: "TOUCH PAD: OFF"
  },
  it: {
    eyebrow: "Scegli il tuo rappresentante",
    selectHeading: "Scegli il tuo lottatore",
    modeArcade: "[ 1P TORNEO ARCADE ]",
    modeVersus: "[ 2P SFIDA LOCALE ]",
    modeQuick: "[ PARTITA RAPIDA ]",
    modeSurvival: "[ SOPRAVVIVENZA ]",
    modeTraining: "[ DOJO ALLENAMENTO ]",
    chamberTime: "ORARIO D'AULA",
    difficultyLabel: "DIFFICOLTÀ",
    startArcade: "Entra in Aula",
    startVersus: "Avvia Sfida 2P",
    startQuick: "Avvia Partita Rapida",
    startSurvival: "Avvia Sopravvivenza",
    startTraining: "Entra nel Dojo",
    pauseTitle: "SOSPENSIONE SEDUTA",
    resume: "RIPRENDI INCONTRO",
    restart: "RIAVVIA ROUND",
    returnSelect: "SCELTA LOTTATORE",
    keybindsTitle: "SCHEMA COMANDI",
    hintStrip: "MUOVI: A/D · PASSO: W/S · ATTACCO: U/I/J/K · PRESA: H · SPECIALE: L · PAUSA: ESC",
    randomFighter: "CASUALE",
    sessionScore: "PUNTEGGIO SESSIONE",
    trainingReset: "RIPRISTINA POSIZIONI",
    trainingDummy: "MANICHINO",
    crtOn: "CRT: ATTIVO",
    crtOff: "CRT: SPENTO",
    shakeOn: "SCOSSE: ATTIVE",
    shakeOff: "SCOSSE: SPENTE",
    sfxOn: "EFFETTI: ON",
    sfxOff: "EFFETTI: OFF",
    musicOn: "MUSICA: ON",
    musicOff: "MUSICA: OFF",
    touchOn: "PAD TOUCH: ON",
    touchOff: "PAD TOUCH: OFF"
  }
};

export function t(lang, key, fallback = "") {
  const code = SUPPORTED_LANGS.includes(lang) ? lang : "en";
  const dict = TRANSLATIONS[code] || TRANSLATIONS.en;
  if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  if (Object.prototype.hasOwnProperty.call(TRANSLATIONS.en, key)) return TRANSLATIONS.en[key];
  return fallback;
}
