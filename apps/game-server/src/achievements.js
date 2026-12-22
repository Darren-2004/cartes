export const ACHIEVEMENT_DEFINITIONS = [
  { code: "WIN_WITH_LION", label: "Rugissement final", description: "Gagner une manche en ayant encore un Lion en main au moment de la victoire", check: (s, p) => s.gameOver && s.finishOrder[0] === p && s.hands[p].some(c => c.rank === "LION") },
  { code: "NO_DRAW_WIN", label: "Main parfaite", description: "Gagner une manche sans avoir pioché une seule fois", check: (s, p) => s.gameOver && s.finishOrder[0] === p && s.playerStats[p].cardsDrawn === 0 },
  { code: "TRIPLE_ATTACK", label: "Triple enchaînement", description: "Enchaîner 3 cartes d'attaque consécutives dans une même séquence de pénalité", check: (s, p) => {
    let run = 0;
    for (const h of s.history || []) {
      if (h.player !== p) { run = 0; continue; }
      if (h.effect === "7" || h.effect === "LION") { run += 1; if (run >= 3) return true; }
      else run = 0;
    }
    return false;
  } }
];
export function evaluateAchievements(state, playerIndex) {
  return ACHIEVEMENT_DEFINITIONS.filter(d => d.check(state, playerIndex)).map(d => d.code);
}
