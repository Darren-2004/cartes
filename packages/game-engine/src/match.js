import { RANKS, startGame } from "./engine.js";

export function createMatch(players, config = {}) {
  const resolvedConfig = { ...config };
  return {
    players,
    config: resolvedConfig,
    rounds: [],
    eliminated: [],
    currentRound: null,
    cumulativeScores: Object.fromEntries(players.map((player) => [player.id, 0])),
    matchOver: false,
    matchWinnerId: null,
    bestOf: resolvedConfig.bestOf || 3,
    roundsWon: Object.fromEntries(players.map((player) => [player.id, 0]))
  };
}

export function startNextRound(match, random = Math.random) {
  if (match.matchOver) return match;
  const remainingPlayers = match.players.filter((player) => !match.eliminated.includes(player.id));
  match.currentRound = startGame(remainingPlayers, match.config, random);
  match.currentRound.matchRef = match;
  return match;
}

function cardPenalty(card) {
  if (card.rank === "LION") return 15;
  const rankIndex = RANKS.indexOf(card.rank);
  return rankIndex >= 0 ? rankIndex + 1 : 0;
}

export function onRoundEnd(match, roundState) {
  const loserIndex = roundState.finishOrder.at(-1);
  const loser = roundState.players[loserIndex];
  if (!loser) return { match, roundOver: true, matchOver: match.matchOver };

  const scores = Object.fromEntries(roundState.players.map((player, index) => [
    player.id,
    (roundState.hands[index] || []).reduce((sum, card) => sum + cardPenalty(card), 0)
  ]));
  match.rounds.push({ loserId: loser.id, scores });
  match.cumulativeScores[loser.id] = (match.cumulativeScores[loser.id] || 0) + scores[loser.id];

  const roundWinner = roundState.players[roundState.finishOrder[0]];
  if (roundWinner) match.roundsWon[roundWinner.id] = (match.roundsWon[roundWinner.id] || 0) + 1;

  const activeBeforeElimination = match.players.filter((player) => !match.eliminated.includes(player.id));
  if (activeBeforeElimination.length > 2 && !match.eliminated.includes(loser.id)) {
    match.eliminated.push(loser.id);
  }

  const requiredWins = Math.ceil(match.bestOf / 2);
  const winnerByWins = Object.entries(match.roundsWon).find(([, wins]) => wins >= requiredWins)?.[0] || null;
  if (winnerByWins) {
    match.matchOver = true;
    match.matchWinnerId = winnerByWins;
    return { match, roundOver: true, matchOver: true };
  }

  const activeAfterElimination = match.players.filter((player) => !match.eliminated.includes(player.id));
  if (activeAfterElimination.length === 2 && activeBeforeElimination.length === 2 && roundWinner) {
    match.matchOver = true;
    match.matchWinnerId = roundWinner.id;
  } else if (activeAfterElimination.length === 1) {
    match.matchOver = true;
    match.matchWinnerId = activeAfterElimination[0].id;
  }
  return { match, roundOver: true, matchOver: match.matchOver };
}
