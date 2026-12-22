"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Table from "../../components/game/Table";
import {
  acceptAttack,
  drawCard,
  getPlayableCards,
  passTurn,
  playCards,
  startGame,
} from "../../lib/engineClient";

const TUTORIAL_TIPS = {
  normal: "Joue une carte qui correspond à la couleur ou à la valeur demandée sur la table.",
  "2": "Le 2 est un passe-partout : tu peux le poser sur n'importe quelle carte !",
  J: "Le Valet (J) te permet de commander la couleur suivante de ton choix.",
  "7": "Le 7 est une carte d'attaque : le joueur suivant doit piocher 2 cartes (ou contrer).",
  LION: "Le Lion est l'attaque ultime (+4) et impose la famille Rouge ou Noire !",
  A: "L'As (A) saute le tour du joueur suivant.",
};

function createTutorialState() {
  const players = [
    { id: "human", name: "Toi" },
    { id: "guide", name: "Maître" },
  ];
  const state = startGame(players, { sevenPenalty: 2, lionPenalty: 4, attackStacking: true, twoWild: true });
  state.referenceCard = { id: "tut-ref", rank: "5", suit: "hearts", lionColor: null };
  state.requestedSuit = "hearts";
  state.hands[0] = [
    { id: "tut-h1", rank: "8", suit: "hearts", lionColor: null },
    { id: "tut-h2", rank: "2", suit: "clubs", lionColor: null },
    { id: "tut-h3", rank: "J", suit: "spades", lionColor: null },
    { id: "tut-h4", rank: "7", suit: "diamonds", lionColor: null },
    { id: "tut-h5", rank: "LION", suit: null, lionColor: "red" },
    { id: "tut-h6", rank: "A", suit: "hearts", lionColor: null },
  ];
  state.hands[1] = [
    { id: "tut-a1", rank: "9", suit: "hearts", lionColor: null },
    { id: "tut-a2", rank: "4", suit: "clubs", lionColor: null },
    { id: "tut-a3", rank: "10", suit: "diamonds", lionColor: null },
    { id: "tut-a4", rank: "K", suit: "spades", lionColor: null },
  ];
  return state;
}

export default function TutorialPage() {
  const router = useRouter();
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createTutorialState();
  const state = stateRef.current;

  const [, setTick] = useState(0);
  const [selected, setSelected] = useState([]);
  const [suitPickerOpen, setSuitPickerOpen] = useState(false);
  const [seenTips, setSeenTips] = useState(new Set());
  const [activeTip, setActiveTip] = useState(TUTORIAL_TIPS.normal);
  const [toastText, setToastText] = useState("");
  const [canPass, setCanPass] = useState(false);

  const refresh = () => setTick((t) => t + 1);

  function maybeShowTip(card) {
    if (!card) return;
    const key = ["2", "J", "7", "LION", "A"].includes(card.rank) ? card.rank : "normal";
    if (!seenTips.has(key) && TUTORIAL_TIPS[key]) {
      setSeenTips((prev) => new Set(prev).add(key));
      setActiveTip(TUTORIAL_TIPS[key]);
    }
  }

  useEffect(() => {
    if (activeTip || state.gameOver || state.currentIndex === 0) return;
    const t = setTimeout(() => {
      if (state.pendingAttack) {
        acceptAttack(state, 1);
      } else {
        const playable = getPlayableCards(state, 1);
        if (playable.length) {
          const res = playCards(state, 1, [playable[0].cardIndex], "hearts");
          if (res.valid) maybeShowTip(res.cards[0]);
        } else {
          drawCard(state, 1);
          passTurn(state, 1);
        }
      }
      refresh();
    }, 800);
    return () => clearTimeout(t);
  }, [activeTip, state.currentIndex, state.moves.length, state.gameOver]);

  const playable = state.currentIndex === 0 ? getPlayableCards(state, 0) : [];
  const playableIds = playable.map((p) => p.card.id);

  function executePlay(suit = null) {
    const res = playCards(state, 0, selected, suit);
    if (res.valid) {
      maybeShowTip(res.cards[0]);
      setSelected([]);
      setCanPass(false);
      setSuitPickerOpen(false);
      refresh();
    } else {
      setToastText(res.reason || "Coup invalide");
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <a
        href="/lobby"
        style={{
          position: "fixed",
          top: 8,
          right: 56,
          zIndex: 60,
          background: "rgba(255,255,255,.12)",
          color: "var(--color-cream)",
          padding: "6px 12px",
          borderRadius: "var(--radius-button)",
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        Passer le tutoriel
      </a>

      <Table
        state={state}
        myIndex={0}
        playableIds={playableIds}
        selected={selected}
        canPass={canPass}
        statusText={
          state.gameOver
            ? "Bravo ! Tu as terminé le tutoriel !"
            : state.currentIndex === 0
            ? "À toi de jouer"
            : "Maître réfléchit…"
        }
        toastText={toastText}
        bannerText="Apprendre à jouer"
        suitPickerOpen={suitPickerOpen}
        onSelectCard={(i) => {
          if (activeTip || state.currentIndex !== 0) return;
          setSelected((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [i]));
        }}
        onClearSelection={() => setSelected([])}
        onPlay={() => {
          if (activeTip || !selected.length) return;
          const hand = state.hands[0];
          const card = hand[selected[selected.length - 1]];
          if (card?.rank === "J" && hand.length > selected.length) {
            setSuitPickerOpen(true);
            return;
          }
          executePlay(null);
        }}
        onDraw={() => {
          if (activeTip || state.currentIndex !== 0) return;
          drawCard(state, 0);
          passTurn(state, 0);
          setCanPass(false);
          refresh();
        }}
        onPass={() => {
          passTurn(state, 0);
          setCanPass(false);
          refresh();
        }}
        onAcceptAttack={() => {
          acceptAttack(state, 0);
          refresh();
        }}
        onChooseSuit={(suit) => executePlay(suit)}
        onQuit={() => router.push("/lobby")}
      />

      {activeTip && (
        <div
          style={{
            position: "fixed",
            bottom: 140,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 98,
            maxWidth: 260,
            background: "var(--color-surface)",
            color: "var(--color-ink)",
            padding: 16,
            borderRadius: "var(--radius-panel)",
            boxShadow: "var(--shadow-panel)",
            fontSize: 13,
            textAlign: "center",
          }}
        >
          <p style={{ margin: "0 0 12px", lineHeight: 1.4 }}>{activeTip}</p>
          <button
            type="button"
            onClick={() => setActiveTip(null)}
            style={{
              background: "var(--color-gold)",
              color: "var(--color-bg-deep)",
              border: "none",
              borderRadius: "var(--radius-button)",
              padding: "8px 16px",
              fontWeight: 700,
            }}
          >
            Compris
          </button>
        </div>
      )}
    </div>
  );
}
