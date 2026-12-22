export const SUITS = [
  { id: "clubs", label: "Trèfle", symbol: "♣", family: "black" },
  { id: "hearts", label: "Cœur", symbol: "♥", family: "red" },
  { id: "diamonds", label: "Carreau", symbol: "♦", family: "red" },
  { id: "spades", label: "Pique", symbol: "♠", family: "black" }
];

export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const SUIT_MAP = Object.fromEntries(SUITS.map((suit) => [suit.id, suit]));
let nextCardId = 0;

export const DEFAULT_CONFIG = Object.freeze({
  sevenPenalty: 2,
  lionPenalty: 4,
  attackStacking: true,
  twoWild: true,
  turnTimerSeconds: 30,
  difficulty: "medium"
});

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `c${++nextCardId}`, rank, suit: suit.id, lionColor: null });
    }
  }
  deck.push({ id: `c${++nextCardId}`, rank: "LION", suit: null, lionColor: "red" });
  deck.push({ id: `c${++nextCardId}`, rank: "LION", suit: null, lionColor: "black" });
  return deck;
}

export function shuffle(cards, random = Math.random) {
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function isPowerCard(card) {
  return ["A", "2", "J", "7", "LION"].includes(card?.rank);
}

export function startGame(players, config = {}, random = Math.random) {
  const resolvedConfig = { ...DEFAULT_CONFIG, ...config };
  const deckCards = players.length > 4 ? [...createDeck(), ...createDeck()] : createDeck();
  const deck = shuffle(deckCards, random);
  const hands = players.map(() => []);
  for (let round = 0; round < 4; round += 1) {
    for (const hand of hands) hand.push(deck.pop());
  }
  let referenceCard = deck.pop();
  while (isPowerCard(referenceCard)) {
    deck.unshift(referenceCard);
    referenceCard = deck.pop();
  }
  return {
    id: resolvedConfig.id || null,
    players: players.map((player) => ({ ...player, disconnected: false, spectating: false })),
    hands,
    stock: deck,
    discard: [],
    underCards: [],
    referenceCard,
    requestedSuit: referenceCard.suit,
    requiredFamily: null,
    freePlay: false,
    currentIndex: 0,
    finished: [],
    finishOrder: [],
    pendingAttack: null,
    replayOwner: null,
    skipRemaining: 0,
    gameOver: false,
    moves: [],
    history: [],
    playerStats: players.map(() => ({ cardsPlayed: 0, cardsDrawn: 0, bestCombo: 0 })),
    config: resolvedConfig,
    lastCardAnnounced: new Set(),
    lastCardDeadlinePlayer: null
  };
}

export function nextActiveIndex(state, index) {
  for (let step = 1; step <= state.players.length; step += 1) {
    const candidate = (index + step) % state.players.length;
    if (!state.finished.includes(candidate) && !state.players[candidate]?.spectating) return candidate;
  }
  return index;
}

export function canPlayCard(state, index, card) {
  if (!card || state.finished.includes(index) || state.gameOver) return false;
  if (state.pendingAttack) {
    if (!state.config.attackStacking) return false;
    return card.rank === "7" || card.rank === "LION";
  }
  if (state.freePlay) return true;
  if (card.rank === "2") {
    if (!state.config.twoWild) {
      if (state.requiredFamily) return SUIT_MAP[card.suit]?.family === state.requiredFamily;
      if (card.suit === state.requestedSuit) return true;
      return card.rank === state.referenceCard.rank;
    }
    return true;
  }
  if (card.rank === "J") return true;
  if (card.rank === "LION") {
    const lionFamily = card.lionColor;
    if (lionFamily === "red") {
      if (state.requiredFamily) return state.requiredFamily === "red";
      if (state.requestedSuit) return SUIT_MAP[state.requestedSuit]?.family === "red";
      return SUIT_MAP[state.referenceCard?.suit]?.family === "red";
    }
    if (lionFamily === "black") {
      if (state.requiredFamily) return state.requiredFamily === "black";
      if (state.requestedSuit) return SUIT_MAP[state.requestedSuit]?.family === "black";
      return SUIT_MAP[state.referenceCard?.suit]?.family === "black";
    }
  }
  if (state.requiredFamily) return SUIT_MAP[card.suit]?.family === state.requiredFamily;
  if (card.suit === state.requestedSuit) return true;
  return card.rank === state.referenceCard.rank;
}

export function getPlayableCards(state, index = state.currentIndex) {
  return (state.hands[index] || []).map((card, cardIndex) => ({ card, cardIndex }))
    .filter(({ card }) => canPlayCard(state, index, card));
}

export function validatePlay(state, index, indexes) {
  if (index !== state.currentIndex) return { valid: false, reason: "Ce n'est pas votre tour." };
  if (!Array.isArray(indexes) || indexes.length === 0) return { valid: false, reason: "Sélectionnez une carte." };
  const hand = state.hands[index] || [];
  if (new Set(indexes).size !== indexes.length || indexes.some((i) => !Number.isInteger(i) || i < 0 || i >= hand.length)) {
    return { valid: false, reason: "Sélection invalide." };
  }
  const cards = indexes.map((i) => hand[i]);
  if (cards.some((card) => card.rank !== cards[0].rank)) return { valid: false, reason: "Une série doit avoir la même valeur." };
  if (!cards.some((card) => canPlayCard(state, index, card))) return { valid: false, reason: "Carte non jouable." };
  return { valid: true, cards };
}

function registerFinish(state, index) {
  if (state.hands[index].length || state.finished.includes(index) || state.replayOwner === index) return;
  state.finished.push(index);
  state.finishOrder.push(index);
  if (state.finished.length === state.players.length - 1) {
    state.gameOver = true;
    const loser = state.players.findIndex((_, i) => !state.finished.includes(i));
    if (loser >= 0) state.finishOrder.push(loser);
  }
}

function appendHistory(state, index, effect, card = null) {
  state.history.push({ player: index, effect, card });
}

export function playCards(state, index, indexes, commandSuit = null) {
  const checked = validatePlay(state, index, indexes);
  if (!checked.valid) return checked;
  const cards = checked.cards;
  const hand = state.hands[index];
  const finalCard = cards[cards.length - 1];
  if (finalCard.rank === "J" && hand.length > cards.length && !SUIT_MAP[commandSuit]) {
    return { valid: false, reason: "Choisissez une couleur pour le Valet." };
  }

  const playedAceCount = cards.filter((card) => card.rank === "A").length;
  const wasAttacked = Boolean(state.pendingAttack);
  const lionCount = cards.filter((card) => card.rank === "LION").length;
  const sevenCount = cards.filter((card) => card.rank === "7").length;
  const addedPenalty = lionCount * state.config.lionPenalty + sevenCount * state.config.sevenPenalty;

  for (const card of cards) {
    const location = hand.indexOf(card);
    if (location >= 0) hand.splice(location, 1);
    if (card.rank === "2") state.underCards.push(card);
    else {
      if (state.referenceCard) state.discard.push(state.referenceCard);
      state.referenceCard = card;
    }
    appendHistory(state, index, card.rank, card);
  }

  if (finalCard.rank === "LION") {
    state.requiredFamily = finalCard.lionColor === "red" ? "red" : "black";
    state.freePlay = false;
    const family = state.requiredFamily;
    if (!state.config.attackStacking && state.pendingAttack) {
      state.pendingAttack = { amount: addedPenalty, family };
    } else {
      state.pendingAttack = { amount: (state.pendingAttack?.amount || 0) + addedPenalty, family };
    }
  } else if (finalCard.rank === "7") {
    const family = state.requiredFamily;
    if (!state.config.attackStacking && state.pendingAttack) {
      state.pendingAttack = { amount: addedPenalty, family };
    } else {
      state.pendingAttack = { amount: (state.pendingAttack?.amount || 0) + addedPenalty, family };
    }
    state.requestedSuit = finalCard.suit;
  } else if (finalCard.rank === "J") {
    state.pendingAttack = null;
    if (hand.length && SUIT_MAP[commandSuit]) {
      state.requestedSuit = commandSuit;
      state.requiredFamily = null;
      state.freePlay = false;
    } else if (!hand.length) {
      state.requiredFamily = null;
      state.freePlay = true;
    }
  } else if (finalCard.rank !== "2") {
    state.pendingAttack = null;
    state.requestedSuit = finalCard.suit;
    state.requiredFamily = null;
    state.freePlay = false;
  }

  if (playedAceCount && !wasAttacked) {
    state.replayOwner = index;
    state.skipRemaining = playedAceCount;
  }
  if (state.skipRemaining > 0) {
    let next = nextActiveIndex(state, index);
    while (state.skipRemaining > 0 && next !== state.replayOwner) {
      state.skipRemaining -= 1;
      next = nextActiveIndex(state, next);
    }
    state.currentIndex = next;
  } else {
    state.currentIndex = nextActiveIndex(state, index);
  }

  state.moves.push({ playerId: state.players[index].id, action: "play", cards: cards.map((card) => card.id), at: Date.now() });
  state.playerStats[index].cardsPlayed += cards.length;
  state.playerStats[index].bestCombo = Math.max(state.playerStats[index].bestCombo, cards.length);
  if (hand.length === 1) state.lastCardDeadlinePlayer = index;
  registerFinish(state, index);
  return { valid: true, cards };
}

export function replenishStock(state) {
  if (state.stock.length !== 0) return;
  const recycle = [...state.discard, ...state.underCards];
  state.discard = [];
  state.underCards = [];
  if (recycle.length) state.stock = shuffle(recycle);
}

export function drawCard(state, index = state.currentIndex) {
  if (index !== state.currentIndex) return { valid: false, reason: "Ce n'est pas votre tour." };
  replenishStock(state);
  const card = state.stock.pop();
  if (!card) return { valid: false, reason: "La banque est vide." };
  state.hands[index].push(card);
  state.playerStats[index].cardsDrawn += 1;
  state.moves.push({ playerId: state.players[index].id, action: "draw", cardId: card.id, at: Date.now() });
  appendHistory(state, index, "draw", card);
  return { valid: true, card, playable: canPlayCard(state, index, card) };
}

export function passTurn(state, index = state.currentIndex) {
  if (index !== state.currentIndex) return false;
  state.currentIndex = nextActiveIndex(state, index);
  registerFinish(state, index);
  return true;
}

export function acceptAttack(state, index = state.currentIndex) {
  if (!state.pendingAttack || index !== state.currentIndex) return { valid: false, reason: "Aucune attaque à accepter." };
  const penalty = state.pendingAttack.amount;
  state.pendingAttack = null;
  let drawn = 0;
  for (let i = 0; i < penalty; i += 1) {
    replenishStock(state);
    const card = state.stock.pop();
    if (!card) break;
    state.hands[index].push(card);
    state.playerStats[index].cardsDrawn += 1;
    drawn += 1;
  }
  state.currentIndex = nextActiveIndex(state, index);
  state.moves.push({ playerId: state.players[index].id, action: "acceptAttack", drawn, at: Date.now() });
  registerFinish(state, index);
  return { valid: true, drawn };
}

export function announceLastCard(state, index) {
  if (state.hands[index]?.length !== 1) return { ok: false, reason: "Vous n'avez pas exactement une carte." };
  state.lastCardAnnounced = state.lastCardAnnounced || new Set();
  state.lastCardAnnounced.add(index);
  return { ok: true };
}

export function catchMissedAnnouncement(state, accuserIndex, targetIndex) {
  void accuserIndex;
  if (state.hands[targetIndex]?.length !== 1) return { ok: false, reason: "Rien à signaler." };
  if (targetIndex === state.currentIndex) return { ok: false, reason: "Rien à signaler." };
  if (state.lastCardAnnounced?.has(targetIndex)) return { ok: false, reason: "Rien à signaler." };
  let drawn = 0;
  for (let i = 0; i < 2; i += 1) {
    replenishStock(state);
    const card = state.stock.pop();
    if (!card) break;
    state.hands[targetIndex].push(card);
    state.playerStats[targetIndex].cardsDrawn += 1;
    drawn += 1;
  }
  return { ok: true, penalized: targetIndex, drawn };
}

export function suitById(id) {
  return SUIT_MAP[id] || null;
}
