"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import NavBar from "../../components/layout/NavBar";
import Table from "../../components/game/Table";
import MatchSummary from "../../components/game/MatchSummary";
import ReplayViewer from "../../components/game/ReplayViewer";
import {
  acceptAttack,
  announceLastCard,
  catchMissedAnnouncement,
  drawCard,
  getPlayableCards,
  passTurn,
  playCards,
} from "../../lib/engineClient";
import { createMatch, onRoundEnd, startNextRound } from "@check/game-engine/match";
import { chooseAIMove } from "@check/game-engine/ai";

const DIFFICULTY_MAP = {
  Facile: "easy",
  Moyen: "medium",
  Difficile: "hard",
};

const SUIT_LABELS = {
  clubs: "Trèfle ♣",
  hearts: "Cœur ♥",
  diamonds: "Carreau ♦",
  spades: "Pique ♠",
};

export default function SoloPage() {
  const router = useRouter();
  const [difficulty, setDifficulty] = useState("Moyen");
  const [sevenPenalty, setSevenPenalty] = useState(2);
  const [lionPenalty, setLionPenalty] = useState(4);
  const [attackStacking, setAttackStacking] = useState(true);
  const [twoWild, setTwoWild] = useState(true);
  const [bestOf, setBestOf] = useState(3);

  const matchRef = useRef(null);
  const [launched, setLaunched] = useState(false);
  const [, setTick] = useState(0);
  const [selected, setSelected] = useState([]);
  const [invalidIndex, setInvalidIndex] = useState(null);
  const [canPass, setCanPass] = useState(false);
  const [suitPickerOpen, setSuitPickerOpen] = useState(false);
  const [powerEffect, setPowerEffect] = useState(null);
  const [toastText, setToastText] = useState("");
  const [stockShake, setStockShake] = useState(false);
  const [activeEmote, setActiveEmote] = useState(null);
  const [recommendedIds, setRecommendedIds] = useState([]);
  const [hintText, setHintText] = useState("");
  const [roundSummary, setRoundSummary] = useState(null);
  const [replayOpen, setReplayOpen] = useState(false);
  const [turnDeadline, setTurnDeadline] = useState(null);

  const refresh = () => setTick((t) => t + 1);

  function showToast(msg, duration = 1400) {
    setToastText(msg);
    setTimeout(() => setToastText((cur) => (cur === msg ? "" : cur)), duration);
  }

  function triggerPowerEffect(cards) {
    if (!cards?.length) return;
    const last = cards[cards.length - 1];
    let type = null;
    if (last.rank === "A") type = "ace";
    else if (last.rank === "7") type = "seven";
    else if (last.rank === "LION") type = last.lionColor === "red" ? "lion-red" : "lion-black";
    if (type) {
      setPowerEffect(type);
      setTimeout(() => setPowerEffect(null), 480);
    }
  }

  function startSoloMatch() {
    const players = [
      { id: "human", name: "Toi" },
      { id: "ai-1", name: "Kofi" },
      { id: "ai-2", name: "Amina" },
      { id: "ai-3", name: "Bello" },
    ];
    const match = createMatch(players, {
      sevenPenalty,
      lionPenalty,
      attackStacking,
      twoWild,
      difficulty: DIFFICULTY_MAP[difficulty] || "medium",
      bestOf,
    });
    startNextRound(match);
    matchRef.current = match;
    setSelected([]);
    setCanPass(false);
    setRoundSummary(null);
    setReplayOpen(false);
    setLaunched(true);
    refresh();
  }

  const match = matchRef.current;
  const state = match?.currentRound || null;
  const humanIndex = state ? state.players.findIndex((p) => p.id === "human") : -1;
  const humanSpectating = humanIndex < 0;
  const myIndex = humanIndex >= 0 ? humanIndex : 0;

  // Check round end
  useEffect(() => {
    if (!launched || !match || !state || !state.gameOver || roundSummary) return;
    const res = onRoundEnd(match, state);
    const lastRound = match.rounds[match.rounds.length - 1];
    const loser = match.players.find((p) => p.id === lastRound?.loserId);
    const winner = match.players.find((p) => p.id === match.matchWinnerId);
    const scores = [...match.players]
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: match.cumulativeScores[p.id] || 0,
        eliminated: match.eliminated.includes(p.id),
      }))
      .sort((a, b) => a.score - b.score);

    const title = res.matchOver
      ? `🏆 ${winner?.name || "Joueur"} remporte la partie`
      : loser?.id === "human"
      ? "Tu es éliminé — regarde la suite"
      : `${loser?.name || "Un joueur"} est éliminé de la partie`;

    setRoundSummary({
      title,
      scores,
      matchOver: res.matchOver,
      history: [...state.history],
      players: [...state.players],
    });
  }, [launched, match, state?.gameOver, roundSummary]);

  // Human 30s turn timer
  useEffect(() => {
    if (!launched || !state || state.gameOver || roundSummary || humanSpectating || state.currentIndex !== myIndex) {
      setTurnDeadline(null);
      return;
    }
    const deadline = Date.now() + 30000;
    setTurnDeadline(deadline);
    const t = setTimeout(() => {
      if (state.gameOver || state.currentIndex !== myIndex) return;
      if (state.pendingAttack) acceptAttack(state, myIndex);
      else passTurn(state, myIndex);
      setSelected([]);
      setCanPass(false);
      refresh();
    }, 30000);
    return () => clearTimeout(t);
  }, [launched, state, state?.currentIndex, state?.moves?.length, state?.gameOver, roundSummary, humanSpectating, myIndex]);

  // AI turn loop
  useEffect(() => {
    if (!launched || !state || state.gameOver || roundSummary) return;
    const curIdx = state.currentIndex;
    const curPlayer = state.players[curIdx];
    if (!curPlayer || curPlayer.id === "human") return;

    const timer = setTimeout(() => {
      if (state.gameOver) return;
      if (state.pendingAttack) {
        const move = chooseAIMove(state, curIdx);
        if (move) {
          const res = playCards(state, curIdx, move.indexes, move.suit);
          if (res.valid) triggerPowerEffect(res.cards);
        } else {
          acceptAttack(state, curIdx);
        }
      } else {
        const move = chooseAIMove(state, curIdx);
        if (move) {
          const res = playCards(state, curIdx, move.indexes, move.suit);
          if (res.valid) {
            triggerPowerEffect(res.cards);
            if (state.hands[curIdx]?.length === 1) {
              const prob = state.config.difficulty === "hard" ? 0.95 : 0.7;
              if (Math.random() < prob) announceLastCard(state, curIdx);
            }
          }
        } else {
          drawCard(state, curIdx);
          passTurn(state, curIdx);
        }
      }
      refresh();
    }, 750);

    return () => clearTimeout(timer);
  }, [launched, state, state?.currentIndex, state?.moves?.length, state?.gameOver, roundSummary]);

  if (!launched || !state) {
    return (
      <>
        <NavBar />
        <main className="panel" style={{ maxWidth: 420 }}>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h1)", margin: "0 0 8px" }}>
            Mode solo
          </h1>
          <p style={{ fontSize: 14, color: "var(--color-ink-muted)", margin: "0 0 24px" }}>
            Affrontez 3 adversaires contrôlés par l&apos;IA.
          </p>

          <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
            {["Facile", "Moyen", "Difficile"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDifficulty(d)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: "var(--radius-button)",
                  fontWeight: 600,
                  background: d === difficulty ? "var(--color-gold)" : "transparent",
                  color: d === difficulty ? "var(--color-bg-deep)" : "var(--color-ink)",
                  border: d === difficulty ? "none" : "1px solid var(--color-line)",
                }}
              >
                {d}
              </button>
            ))}
          </div>

          <details style={{ marginBottom: 16 }}>
            <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14, padding: "8px 0" }}>
              Réglages avancés ▾
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 12, fontSize: 14 }}>
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Pénalité du 7</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setSevenPenalty((v) => Math.max(1, v - 1))}>-</button>
                  <b>{sevenPenalty}</b>
                  <button type="button" onClick={() => setSevenPenalty((v) => Math.min(5, v + 1))}>+</button>
                </span>
              </label>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Pénalité du Lion</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setLionPenalty((v) => Math.max(1, v - 1))}>-</button>
                  <b>{lionPenalty}</b>
                  <button type="button" onClick={() => setLionPenalty((v) => Math.min(8, v + 1))}>+</button>
                </span>
              </label>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Cumul des attaques</span>
                <input type="checkbox" checked={attackStacking} onChange={(e) => setAttackStacking(e.target.checked)} />
              </label>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Le 2 est passe-partout</span>
                <input type="checkbox" checked={twoWild} onChange={(e) => setTwoWild(e.target.checked)} />
              </label>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Format du match</span>
                <select value={bestOf} onChange={(e) => setBestOf(Number(e.target.value))}>
                  <option value={1}>Manche unique</option>
                  <option value={3}>Meilleur de 3</option>
                  <option value={5}>Meilleur de 5</option>
                </select>
              </label>
            </div>
          </details>

          <button
            type="button"
            onClick={startSoloMatch}
            style={{
              width: "100%",
              height: 52,
              background: "var(--color-gold)",
              color: "var(--color-bg-deep)",
              border: "none",
              borderRadius: "var(--radius-button)",
              fontWeight: 700,
              fontSize: 16,
            }}
          >
            Lancer la partie
          </button>
        </main>
      </>
    );
  }

  const playable = !humanSpectating && state.currentIndex === myIndex ? getPlayableCards(state, myIndex) : [];
  const playableIds = playable.map((p) => p.card.id);
  const currentPlayer = state.players[state.currentIndex];
  const statusText =
    state.currentIndex === myIndex && !humanSpectating
      ? `À toi de jouer — demandé : ${
          state.requiredFamily
            ? state.requiredFamily === "red"
              ? "Rouge"
              : "Noir"
            : SUIT_LABELS[state.requestedSuit] || state.requestedSuit
        }`
      : `${currentPlayer?.name || "Adversaire"} réfléchit…`;

  const displayState = humanSpectating
    ? {
        ...state,
        players: state.players.map((p, i) => (i === 0 ? { ...p, spectating: true } : p)),
      }
    : state;

  function handleSelectCard(cardIndex) {
    if (humanSpectating || state.currentIndex !== myIndex) return;
    const hand = state.hands[myIndex];
    const card = hand[cardIndex];
    const matchesSelectedRank = selected.length > 0 && hand[selected[0]]?.rank === card.rank;
    if (!playableIds.includes(card.id) && !matchesSelectedRank) {
      setInvalidIndex(cardIndex);
      setTimeout(() => setInvalidIndex(null), 300);
      return;
    }
    setSelected((prev) => {
      if (prev.includes(cardIndex)) return prev.filter((i) => i !== cardIndex);
      if (prev.length > 0 && hand[prev[0]]?.rank !== card.rank) {
        return playableIds.includes(card.id) ? [cardIndex] : prev;
      }
      return [...prev, cardIndex];
    });
  }

  function executePlay(suit = null) {
    const res = playCards(state, myIndex, selected, suit);
    if (!res.valid) {
      showToast(res.reason || "Coup invalide");
      return;
    }
    triggerPowerEffect(res.cards);
    setSelected([]);
    setCanPass(false);
    setSuitPickerOpen(false);
    refresh();
  }

  function handlePlay() {
    if (!selected.length || humanSpectating) return;
    const hand = state.hands[myIndex];
    const lastCard = hand[selected[selected.length - 1]];
    if (lastCard?.rank === "J" && hand.length > selected.length) {
      setSuitPickerOpen(true);
      return;
    }
    executePlay(null);
  }

  function handleDraw() {
    if (humanSpectating || state.currentIndex !== myIndex) return;
    if (state.pendingAttack) {
      showToast("Accepte ou contre l'attaque !");
      return;
    }
    const res = drawCard(state, myIndex);
    if (!res.valid) {
      showToast(res.reason);
      return;
    }
    setSelected([]);
    passTurn(state, myIndex);
    setCanPass(false);
    refresh();
  }

  function handlePass() {
    if (humanSpectating || state.currentIndex !== myIndex) return;
    passTurn(state, myIndex);
    setSelected([]);
    setCanPass(false);
    refresh();
  }

  function handleAcceptAttack() {
    if (humanSpectating || state.currentIndex !== myIndex) return;
    acceptAttack(state, myIndex);
    setSelected([]);
    setCanPass(false);
    refresh();
  }

  function handleAnnounceLastCard() {
    if (humanSpectating) return;
    const res = announceLastCard(state, myIndex);
    if (res.ok) showToast("Dernière carte annoncée !");
    refresh();
  }

  function handleCatchMissed(targetIdx, player) {
    if (humanSpectating) return;
    const res = catchMissedAnnouncement(state, myIndex, targetIdx);
    if (res.ok) {
      showToast(`${player.name} a oublié d'annoncer et pioche 2 cartes.`, 2200);
      refresh();
    }
  }

  function handleNextRound() {
    if (!match || match.matchOver) return;
    startNextRound(match);
    setSelected([]);
    setCanPass(false);
    setRoundSummary(null);
    refresh();
  }

  return (
    <>
      <Table
        state={displayState}
        myIndex={myIndex}
        playableIds={playableIds}
        selected={selected}
        invalidIndex={invalidIndex}
        canPass={canPass}
        statusText={statusText}
        toastText={toastText}
        roundLabel={match.bestOf > 1 ? `Manche ${match.rounds.length + 1}/${match.bestOf}` : ""}
        bannerText={`Mode solo · Difficulté : ${difficulty}`}
        suitPickerOpen={suitPickerOpen}
        powerEffect={powerEffect}
        activeEmote={activeEmote}
        stockShake={stockShake}
        turnDeadline={turnDeadline}
        recommendedIds={recommendedIds}
        hintText={hintText}
        onAdvice={() => {
          const move = chooseAIMove(state, myIndex);
          if (!move) {
            setHintText("Aucune carte jouable : piochez.");
            setRecommendedIds([]);
          } else {
            setRecommendedIds(move.indexes.map((index) => state.hands?.[myIndex]?.[index]?.id).filter(Boolean));
            setHintText("Conseil : jouez la carte mise en évidence.");
          }
        }}
        onClearEmote={() => setActiveEmote(null)}
        onSelectCard={handleSelectCard}
        onClearSelection={() => setSelected([])}
        onPlay={handlePlay}
        onDraw={handleDraw}
        onPass={handlePass}
        onAcceptAttack={handleAcceptAttack}
        onChooseSuit={(suit) => executePlay(suit)}
        onAnnounceLastCard={handleAnnounceLastCard}
        onCatchMissed={handleCatchMissed}
        onEmote={(emote) => setActiveEmote({ emote, senderName: "Toi" })}
        onQuit={() => {
          matchRef.current = null;
          setLaunched(false);
          setRoundSummary(null);
        }}
      />

      {roundSummary && (
        <MatchSummary
          open
          title={roundSummary.title}
          scores={roundSummary.scores}
          matchOver={roundSummary.matchOver}
          isHost
          onNext={roundSummary.matchOver ? undefined : handleNextRound}
          onRematch={startSoloMatch}
          onReplay={() => setReplayOpen(true)}
          onHome={() => router.push("/")}
        />
      )}

      <ReplayViewer
        open={replayOpen}
        history={roundSummary?.history || []}
        players={roundSummary?.players || []}
        onClose={() => setReplayOpen(false)}
      />
    </>
  );
}
