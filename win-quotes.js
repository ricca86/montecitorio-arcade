export const DEFAULT_WIN_QUOTES = {
  meloni: "HAI SFIDATO IL PREMIER. LA TUA GUARDIA ERA DEBOLE.",
  salvini: "TANTE CHIACCHIERE, ZERO COMBO. TORNA IN PANCHINA!",
  tajani: "IL PROTOCOLLO IMPONE LA TUA SCONFITTA. AVANTI IL PROSSIMO.",
  renzi: "TROPPO LENTO! IL MIO GIOCO DI GAMBE È GIÀ NELLA PROSSIMA LEGISLATURA!",
  calenda: "ALLA TUA STRATEGIA MANCANO I DATI. LEGGI IL DOSSIER E RIPROVA.",
  schlein: "NON HANNO VISTO ARRIVARE IL MONTANTE. E NEMMENO TU.",
  conte: "CON DECRETO DI MEZZANOTTE, QUESTO INCONTRO È UFFICIALMENTE CHIUSO.",
  bonelli: "K.O. RINNOVABILE AL 100%. ZERO EMISSIONI, MASSIMO DANNO."
};

function pairKey(idA, idB) {
  return [idA, idB].sort().join("::");
}

export const RIVAL_WIN_QUOTES = {
  [pairKey("renzi", "calenda")]: "IL TERZO POLO ERA TROPPO STRETTO PER DUE COMBO COSÌ.",
  [pairKey("meloni", "schlein")]: "ALTRO CHE CONFRONTO TV: HA DECISO IL RING!",
  [pairKey("salvini", "conte")]: "FINE DELLA COALIZIONE. INIZIA IL ROUND FINALE!",
  [pairKey("tajani", "meloni")]: "VERTICE DI MAGGIORANZA CHIUSO AI PUNTI VITA."
};

export const PRE_FIGHT_BANTER = {
  [pairKey("renzi", "calenda")]: "TERZO POLO? QUI C'È SPAZIO PER UN SOLO LEADER!",
  [pairKey("meloni", "schlein")]: "NESSUN MODERATORE STASERA: PARLA L'EMICICLO!",
  [pairKey("salvini", "conte")]: "DAL CONTRATTO DI GOVERNO AL RING DI MONTECITORIO!",
  [pairKey("tajani", "meloni")]: "ALLEATI IN AULA, RIVALI SUL TAPPETO!",
  [pairKey("meloni", "salvini")]: "VERTICE DI COALIZIONE A COLPI DI UPPERCUT!",
  [pairKey("conte", "renzi")]: "MOZIONE DI SFIDUCIA IN ARRIVO: ALZATE LE GUARDIE!",
  [pairKey("bonelli", "salvini")]: "ENERGIA RINNOVABILE CONTRO RUSPA A PIENO REGIME!",
  [pairKey("schlein", "conte")]: "CAMPO LARGO, MA IL RING È STRETTISSIMO!"
};

export const EXTENDED_RIVAL_QUOTES = {
  "meloni->schlein": "IN AULA O SUL RING, LA MAGGIORANZA NON SI SPOSTA DI UN MILLIMETRO.",
  "schlein->meloni": "L'ARMOCROMIA DEL K.O. NON TI DONA AFFATTO, PREMIER!",
  "renzi->calenda": "FIRST REACTION: SHOCK! IL TERZO POLO ORA È SOLO MIO!",
  "calenda->renzi": "HO LETTO IL TUO DOSSIER: TROPPE FINTE, ZERO SOSTANZA!",
  "salvini->conte": "ALTRO CHE DECRETI DI MEZZANOTTE: PASSA LA RUSPA!",
  "conte->salvini": "IL CONTRATTO È SCADUTO. E ANCHE LA TUA GUARDIA!",
  "bonelli->salvini": "LA RUSPA È FERMA AI BOX: VINCE LA TRANSIZIONE ECOLOGICA!",
  "salvini->bonelli": "TROPPO VERDE, POCA GUARDIA: K.O. AL PRIMO CANTIERE!"
};

export const WIN_QUOTE_EN = {
  // Default win quotes
  [DEFAULT_WIN_QUOTES.meloni]: "You challenged the Prime Minister. Your guard was weak.",
  [DEFAULT_WIN_QUOTES.salvini]: "All talk, zero combos. Back to the bench!",
  [DEFAULT_WIN_QUOTES.tajani]: "Protocol dictates your defeat. Next challenger, please.",
  [DEFAULT_WIN_QUOTES.renzi]: "Too slow! My footwork is already in the next legislature!",
  [DEFAULT_WIN_QUOTES.calenda]: "Your strategy lacks data. Read the dossier and try again.",
  [DEFAULT_WIN_QUOTES.schlein]: "They didn't see the uppercut coming. Neither did you.",
  [DEFAULT_WIN_QUOTES.conte]: "By midnight decree, this match is officially adjourned.",
  [DEFAULT_WIN_QUOTES.bonelli]: "100% renewable K.O. Zero emissions, maximum damage.",

  // Symmetric rival win quotes
  [RIVAL_WIN_QUOTES[pairKey("renzi", "calenda")]]: "The Third Pole was too cramped for two combos like these.",
  [RIVAL_WIN_QUOTES[pairKey("meloni", "schlein")]]: "Forget the TV debate: the ring made the call!",
  [RIVAL_WIN_QUOTES[pairKey("salvini", "conte")]]: "Coalition over. Final round begins!",
  [RIVAL_WIN_QUOTES[pairKey("tajani", "meloni")]]: "Majority summit decided on health points.",

  // Directed extended rival win quotes
  [EXTENDED_RIVAL_QUOTES["meloni->schlein"]]: "In the chamber or the ring, the majority doesn't budge an inch.",
  [EXTENDED_RIVAL_QUOTES["schlein->meloni"]]: "The color palette of a K.O. doesn't flatter you at all, Premier!",
  [EXTENDED_RIVAL_QUOTES["renzi->calenda"]]: "First reaction: shock! The Third Pole is all mine now!",
  [EXTENDED_RIVAL_QUOTES["calenda->renzi"]]: "I read your dossier: too many feints, zero substance!",
  [EXTENDED_RIVAL_QUOTES["salvini->conte"]]: "Forget midnight decrees: here comes the bulldozer!",
  [EXTENDED_RIVAL_QUOTES["conte->salvini"]]: "The coalition contract has expired. And so has your guard!",
  [EXTENDED_RIVAL_QUOTES["bonelli->salvini"]]: "The bulldozer is stalled in the pits: the green transition wins!",
  [EXTENDED_RIVAL_QUOTES["salvini->bonelli"]]: "Too much green, not enough guard: K.O. at the first construction site!"
};

const GENERIC_BANTER = "ORDINE IN AULA! CHE INIZI IL DIBATTITO SUL RING!";
const MIRROR_BANTER = "DUE CORRENTI, UN SOLO SEGGIO: DERBY IN EMICICLO!";

function extractFighterId(fighter) {
  if (!fighter) return "";
  return typeof fighter === "string" ? fighter : (fighter.id || "");
}

/**
 * Resolve the arcade victory quote for a finished match, preferring rival pair lines
 * when both fighters are a defined rival matchup.
 */
export function getWinQuote(winner, loser) {
  const winnerId = extractFighterId(winner);
  const loserId = extractFighterId(loser);
  if (winnerId && loserId && winnerId !== loserId) {
    const rivalQuote = RIVAL_WIN_QUOTES[pairKey(winnerId, loserId)];
    if (rivalQuote) return rivalQuote;
  }
  return DEFAULT_WIN_QUOTES[winnerId] || "";
}

/**
 * Resolve pre-fight parliamentary banter for a matchup, falling back to a clean generic line.
 */
export function getPreFightBanter(fighterA, fighterB) {
  const idA = extractFighterId(fighterA);
  const idB = extractFighterId(fighterB);
  if (idA && idB) {
    if (idA === idB) return MIRROR_BANTER;
    const banter = PRE_FIGHT_BANTER[pairKey(idA, idB)];
    if (banter) return banter;
  }
  return GENERIC_BANTER;
}

/**
 * Resolve a winner-specific rival quote when available, otherwise falling back to `getWinQuote`.
 */
export function getDirectedWinQuote(winner, loser) {
  const winnerId = extractFighterId(winner);
  const loserId = extractFighterId(loser);
  if (winnerId && loserId && winnerId !== loserId) {
    const directed = EXTENDED_RIVAL_QUOTES[`${winnerId}->${loserId}`];
    if (directed) return directed;
  }
  return getWinQuote(winner, loser);
}

/**
 * Look up the English translation for any known Italian victory quote.
 */
export function getWinQuoteTranslation(quoteText) {
  if (!quoteText) return "";
  return WIN_QUOTE_EN[String(quoteText)] || "";
}

/**
 * Reveal `quote` on `node` using an arcade cabinet typewriter effect and return a cancel callback.
 */
export function startQuoteTypewriter(node, quote, {
  charDelayMs = 26,
  setTimer = setInterval,
  clearTimer = clearInterval,
  onStep = null,
  onComplete = null
} = {}) {
  if (!node) return () => {};
  const text = String(quote || "");
  if (node.dataset) node.dataset.fullQuote = text;

  const reducedMotion = typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)")?.matches;

  if (!text || charDelayMs <= 0 || reducedMotion) {
    node.textContent = text;
    node.classList?.remove("is-typing");
    onComplete?.(text);
    return () => {};
  }

  let index = 0;
  node.textContent = "";
  node.classList?.add("is-typing");
  let timerId = null;

  const cancel = () => {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
    node.classList?.remove("is-typing");
  };

  timerId = setTimer(() => {
    index += 1;
    node.textContent = text.slice(0, index);
    onStep?.(index, node.textContent);
    if (index >= text.length) {
      cancel();
      onComplete?.(text);
    }
  }, charDelayMs);

  return cancel;
}
