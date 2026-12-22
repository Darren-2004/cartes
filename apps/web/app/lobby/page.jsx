"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import NavBar from "../../components/layout/NavBar";
import QRCodeBox from "../../components/QRCodeBox";
import Table from "../../components/game/Table";
import MatchSummary from "../../components/game/MatchSummary";
import ReplayViewer from "../../components/game/ReplayViewer";
import { connectSocket, getMyUserId } from "../../lib/socketClient";
import { canPlayCard } from "../../lib/engineClient";
import { chooseAIMove } from "@check/game-engine/ai";

const SUIT_LABELS = {
  clubs: "Trèfle ♣",
  hearts: "Cœur ♥",
  diamonds: "Carreau ♦",
  spades: "Pique ♠",
};

function LobbyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState(null);
  const [gameView, setGameView] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [myId, setMyId] = useState(null);
  const [guestName, setGuestName] = useState("");

  // Settings
  const [turnTimerSeconds, setTurnTimerSeconds] = useState(30);
  const [sevenPenalty, setSevenPenalty] = useState(2);
  const [lionPenalty, setLionPenalty] = useState(4);
  const [attackStacking, setAttackStacking] = useState(true);
  const [twoWild, setTwoWild] = useState(true);
  const [bestOf, setBestOf] = useState(3);
  const [maxPlayers, setMaxPlayers] = useState(4);

  // In-game UI states
  const [selected, setSelected] = useState([]);
  const [invalidIndex, setInvalidIndex] = useState(null);
  const [canPass, setCanPass] = useState(false);
  const [suitPickerOpen, setSuitPickerOpen] = useState(false);
  const [powerEffect, setPowerEffect] = useState(null);
  const [toastText, setToastText] = useState("");
  const [stockShake, setStockShake] = useState(false);
  const [activeEmote, setActiveEmote] = useState(null);
  const [roundEndInfo, setRoundEndInfo] = useState(null);
  const [replayHistory, setReplayHistory] = useState(null);
  const [recommendedIds, setRecommendedIds] = useState([]);
  const [hintText, setHintText] = useState("");

  const socketRef = useRef(null);
  const autoJoinedRef = useRef(false);

  function showToast(msg, duration = 1600) {
    setToastText(msg);
    setTimeout(() => setToastText((cur) => (cur === msg ? "" : cur)), duration);
  }

  useEffect(() => {
    const paramName = searchParams.get("name");
    const saved = typeof window !== "undefined" ? localStorage.getItem("check_guest_name") || "" : "";
    if (paramName) {
      setGuestName(paramName);
      if (typeof window !== "undefined") localStorage.setItem("check_guest_name", paramName);
    } else if (saved) {
      setGuestName(saved);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    connectSocket().then((s) => {
      if (!active) return;
      socketRef.current = s;
      setMyId(getMyUserId());
      const onConnect = () => {
        setMyId(getMyUserId());
        setConnected(true);
        const paramCode = searchParams.get("code");
        const autojoin = searchParams.get("autojoin");
        if (paramCode && autojoin === "1" && !autoJoinedRef.current) {
          autoJoinedRef.current = true;
          const upper = paramCode.toUpperCase();
          const nameToUse =
            searchParams.get("name") ||
            (typeof window !== "undefined" ? localStorage.getItem("check_guest_name") || "" : "");
          setCode(upper);
          s.emit("room:join", { code: upper, name: nameToUse }, (r) => {
            if (r?.ok) {
              if (r.myId) setMyId(r.myId);
              setRoom(r.room);
            }
            else setError(r?.error || "Impossible de rejoindre la table.");
          });
        }
      };
      const onRoomState = (r) => setRoom(r);
      const onGameState = (view) => {
        setGameView(view);
        if (view?.room) setRoom(view.room);
        if (!view?.game?.gameOver) setRoundEndInfo(null);
      };
      const onEmote = ({ playerId, emote }) => {
        const sender = room?.players?.find((p) => p.id === playerId)?.name || "";
        setActiveEmote({ playerId, emote, senderName: sender });
      };
      const onPenalty = ({ targetPlayerId, amount }) => {
        showToast(`Un joueur a oublié d'annoncer et pioche ${amount} cartes.`, 2200);
        void targetPlayerId;
      };
      const onRoundEnd = (info) => setRoundEndInfo(info);
      const onRematchReady = ({ newCode }) => {
        setGameView(null);
        setRoundEndInfo(null);
        setReplayHistory(null);
        setCode(newCode);
        s.emit("room:join", { code: newCode }, (r) => {
          if (r?.ok) setRoom(r.room);
        });
      };

      if (s.connected) onConnect();
      s.on("connect", onConnect);
      s.on("room-state", onRoomState);
      s.on("game-state", onGameState);
      s.on("game:emote", onEmote);
      s.on("game:penaltyApplied", onPenalty);
      s.on("game:roundEnd", onRoundEnd);
      s.on("game:rematchReady", onRematchReady);

      return () => {
        s.off("connect", onConnect);
        s.off("room-state", onRoomState);
        s.off("game-state", onGameState);
        s.off("game:emote", onEmote);
        s.off("game:penaltyApplied", onPenalty);
        s.off("game:roundEnd", onRoundEnd);
        s.off("game:rematchReady", onRematchReady);
      };
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  function create() {
    setError("");
    const trimmed = guestName.trim();
    if (!trimmed) {
      setError("Entre ton nom avant de créer une table.");
      return;
    }
    if (typeof window !== "undefined") localStorage.setItem("check_guest_name", trimmed);
    const s = socketRef.current;
    if (!s) return;
    s.emit(
      "room:create",
      {
        name: trimmed,
        visibility: "private",
        maxPlayers,
        settings: { turnTimerSeconds, sevenPenalty, lionPenalty, attackStacking, twoWild, bestOf, maxPlayers },
      },
      (r) => {
        if (r?.ok) {
          if (r.myId) setMyId(r.myId);
          setCode(r.code);
          setRoom(r.room);
        } else {
          setError(r?.error || "Une erreur est survenue, réessaie.");
        }
      }
    );
  }

  function join() {
    setError("");
    const trimmed = guestName.trim();
    if (!trimmed) {
      setError("Entre ton nom avant de rejoindre une table.");
      return;
    }
    if (typeof window !== "undefined") localStorage.setItem("check_guest_name", trimmed);
    const s = socketRef.current;
    if (!s) return;
    s.emit("room:join", { code: code.toUpperCase(), name: trimmed }, (r) => {
      if (r?.ok) {
        if (r.myId) setMyId(r.myId);
        setRoom(r.room);
      } else {
        setError(r?.error || "Impossible de rejoindre cette table.");
      }
    });
  }

  function startMatch() {
    const s = socketRef.current;
    if (!s || !room) return;
    s.emit("room:start", { code: room.code }, (r) => {
      if (!r?.ok) setError(r?.error || "Impossible de lancer la partie.");
    });
  }

  // If game is active, render Table.jsx
  if (gameView?.game) {
    const s = socketRef.current;
    const state = gameView.game;
    const myId = getMyUserId();
    const myRoundIdx = state.players.findIndex((p) => p.id === myId);
    const isSpectating = gameView.spectating || myRoundIdx < 0;
    const myIndex = myRoundIdx >= 0 ? myRoundIdx : 0;
    const myHand = Array.isArray(state.hands?.[myIndex]) ? state.hands[myIndex] : [];

    const playableIds =
      !isSpectating && state.currentIndex === myIndex
        ? myHand.filter((c) => canPlayCard(state, myIndex, c)).map((c) => c.id)
        : [];

    const currentPlayer = state.players[state.currentIndex];
    const statusText =
      state.currentIndex === myIndex && !isSpectating
        ? `À toi de jouer — demandé : ${
            state.requiredFamily
              ? state.requiredFamily === "red"
                ? "Rouge"
                : "Noir"
              : SUIT_LABELS[state.requestedSuit] || state.requestedSuit
          }`
        : `${currentPlayer?.name || "Adversaire"} réfléchit…`;

    const displayState = {
      ...state,
      players: state.players.map((p, i) => ({
        ...p,
        spectating: isSpectating && i === 0 ? true : p.spectating,
      })),
    };

    const handleSelectCard = (cardIdx) => {
      if (isSpectating || state.currentIndex !== myIndex) return;
      const card = myHand[cardIdx];
      const matchesSelectedRank = selected.length > 0 && myHand[selected[0]]?.rank === card.rank;
      if (!playableIds.includes(card.id) && !matchesSelectedRank) {
        setInvalidIndex(cardIdx);
        setTimeout(() => setInvalidIndex(null), 300);
        return;
      }
      setSelected((prev) => {
        if (prev.includes(cardIdx)) return prev.filter((i) => i !== cardIdx);
        if (prev.length > 0 && myHand[prev[0]]?.rank !== card.rank) {
          return playableIds.includes(card.id) ? [cardIdx] : prev;
        }
        return [...prev, cardIdx];
      });
    };

    const executePlay = (suit = null) => {
      s?.emit("game:play", { code: room.code, indexes: selected, suit }, (r) => {
        if (!r?.ok) showToast(r?.error || "Coup invalide");
        else {
          const last = myHand[selected[selected.length - 1]];
          if (last?.rank === "A") setPowerEffect("ace");
          else if (last?.rank === "7") setPowerEffect("seven");
          else if (last?.rank === "LION") setPowerEffect(last.lionColor === "red" ? "lion-red" : "lion-black");
          setTimeout(() => setPowerEffect(null), 480);
          setSelected([]);
          setCanPass(false);
          setSuitPickerOpen(false);
        }
      });
    };

    const handlePlay = () => {
      if (!selected.length || isSpectating) return;
      const lastCard = myHand[selected[selected.length - 1]];
      if (lastCard?.rank === "J" && myHand.length > selected.length) {
        setSuitPickerOpen(true);
        return;
      }
      executePlay(null);
    };

    const handleDraw = () => {
      if (isSpectating || state.currentIndex !== myIndex) return;
      if (state.pendingAttack) {
        showToast("Accepte ou contre l'attaque !");
        return;
      }
      s?.emit("game:draw", { code: room.code }, (r) => {
        if (!r?.ok) showToast(r?.error || "Impossible de piocher");
        else {
          s.emit("game:pass", { code: room.code });
          setCanPass(false);
        }
        setSelected([]);
      });
    };

    const isHost = room?.hostId === myId;
    const hostName = room?.players?.find((p) => p.id === room.hostId)?.name || "L'hôte";
    const summaryScores = roundEndInfo
      ? [...(room?.players || [])]
          .map((p) => ({
            id: p.id,
            name: p.name,
            score: roundEndInfo.cumulativeScores?.[p.id] || 0,
            eliminated: roundEndInfo.eliminated?.includes(p.id),
          }))
          .sort((a, b) => a.score - b.score)
      : [];
    const winnerName = room?.players?.find((p) => p.id === roundEndInfo?.matchWinnerId)?.name || "Joueur";

    return (
      <>
        <Table
          state={displayState}
          myIndex={myIndex}
          myId={myId}
          playableIds={playableIds}
          selected={selected}
          invalidIndex={invalidIndex}
          canPass={canPass}
          statusText={statusText}
          toastText={toastText}
          roundLabel={
            gameView.match?.bestOf > 1
              ? `Manche ${(gameView.match.roundsPlayed || 0) + 1}/${gameView.match.bestOf}`
              : ""
          }
          bannerText={`Table ${room?.code || ""}`}
          suitPickerOpen={suitPickerOpen}
          powerEffect={powerEffect}
          activeEmote={activeEmote}
          stockShake={stockShake}
          turnDeadline={gameView.turnDeadline || null}
          socket={s}
          roomCode={room?.code}
          recommendedIds={recommendedIds}
          onAdvice={() => {
            const move = chooseAIMove(displayState, myIndex);
            if (!move) {
              setHintText("Aucune carte jouable : piochez.");
              setRecommendedIds([]);
            } else {
              const ids = move.indexes.map((index) => displayState.hands?.[myIndex]?.[index]?.id).filter(Boolean);
              setRecommendedIds(ids);
              setHintText(ids.length ? "Conseil : jouez la carte mise en évidence." : "Piochez.");
            }
          }}
          hintText={hintText}
          onClearEmote={() => setActiveEmote(null)}
          onSelectCard={handleSelectCard}
          onClearSelection={() => setSelected([])}
          onPlay={handlePlay}
          onDraw={handleDraw}
          onPass={() => {
            s?.emit("game:pass", { code: room.code });
            setCanPass(false);
          }}
          onAcceptAttack={() => s?.emit("game:acceptAttack", { code: room.code })}
          onChooseSuit={(suit) => executePlay(suit)}
          onAnnounceLastCard={() => s?.emit("game:announceLastCard", { code: room.code })}
          onCatchMissed={(idx, player) =>
            s?.emit("game:catchMissedAnnouncement", { code: room.code, targetPlayerId: player.id })
          }
          onEmote={(emote) => s?.emit("game:emote", { code: room.code, emote })}
          onQuit={() => {
            setGameView(null);
            setRoom(null);
          }}
        />

        {roundEndInfo && (
          <MatchSummary
            open
            title={
              roundEndInfo.matchOver
                ? `🏆 ${winnerName} remporte la partie`
                : "Fin de manche"
            }
            scores={summaryScores}
            matchOver={roundEndInfo.matchOver}
            isHost={isHost}
            hostName={hostName}
            onNext={
              roundEndInfo.matchOver
                ? undefined
                : () => s?.emit("game:nextRound", { code: room.code })
            }
            onRematch={() => s?.emit("game:rematch", { code: room.code })}
            onReplay={() =>
              s?.emit("game:requestReplay", { code: room.code }, (r) => {
                if (r?.ok) setReplayHistory(r.history || []);
              })
            }
            onHome={() => router.push("/")}
          />
        )}

        <ReplayViewer
          open={Boolean(replayHistory)}
          history={replayHistory || []}
          players={state.players}
          onClose={() => setReplayHistory(null)}
        />
      </>
    );
  }

  const shareUrl = typeof window !== "undefined" && room ? `${window.location.origin}/join/${room.code}` : "";
  const resolvedMyId = myId || getMyUserId();
  const isHost = Boolean(room && resolvedMyId && room.hostId === resolvedMyId);

  return (
    <>
      <NavBar />
      <main className="panel">
        <h1 style={{ textAlign: "center", fontFamily: "var(--font-display)", fontSize: "var(--fs-h1)", margin: "0 0 24px" }}>
          Créer ou rejoindre une table
        </h1>

        {error && (
          <div
            style={{
              borderLeft: "3px solid var(--color-red)",
              background: "rgba(171,62,55,.15)",
              padding: 12,
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        {!room ? (
          <>
            <div style={{ maxWidth: 420, margin: "0 auto 24px" }}>
              <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                Ton nom de joueur
              </label>
              <input
                aria-label="Ton nom de joueur"
                value={guestName}
                maxLength={20}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Entre ton nom…"
                style={{ width: "100%" }}
              />
            </div>
            <div className="grid">
            <section className="lobby-card">
              <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 0 }}>Nouvelle partie</h2>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                  Minuteur par tour : {turnTimerSeconds === 0 ? "Désactivé" : `${turnTimerSeconds}s`}
                </label>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={turnTimerSeconds}
                  onChange={(e) => setTurnTimerSeconds(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                  Nombre de joueurs : {maxPlayers}
                </label>
                <input
                  type="range"
                  min={2}
                  max={8}
                  step={1}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Pénalité du 7</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setSevenPenalty((v) => Math.max(1, v - 1))}>-</button>
                  <b>{sevenPenalty}</b>
                  <button type="button" onClick={() => setSevenPenalty((v) => Math.min(5, v + 1))}>+</button>
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Pénalité du Lion</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button type="button" onClick={() => setLionPenalty((v) => Math.max(1, v - 1))}>-</button>
                  <b>{lionPenalty}</b>
                  <button type="button" onClick={() => setLionPenalty((v) => Math.min(8, v + 1))}>+</button>
                </span>
              </div>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, fontSize: 14, fontWeight: 600 }}>
                <span>Cumul des attaques</span>
                <input type="checkbox" checked={attackStacking} onChange={(e) => setAttackStacking(e.target.checked)} />
              </label>

              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, fontSize: 14, fontWeight: 600 }}>
                <span>Le 2 est passe-partout</span>
                <input type="checkbox" checked={twoWild} onChange={(e) => setTwoWild(e.target.checked)} />
              </label>

              <div style={{ marginBottom: 16 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>Format du match</span>
                <div style={{ display: "flex", gap: 4 }}>
                  {[
                    { label: "Manche unique", val: 1 },
                    { label: "Meilleur de 3", val: 3 },
                    { label: "Meilleur de 5", val: 5 },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setBestOf(opt.val)}
                      style={{
                        flex: 1,
                        padding: "8px 6px",
                        fontSize: 12,
                        fontWeight: 600,
                        borderRadius: "var(--radius-button)",
                        background: bestOf === opt.val ? "var(--color-gold)" : "transparent",
                        color: bestOf === opt.val ? "var(--color-bg-deep)" : "var(--color-ink)",
                        border: "1px solid var(--color-line)",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!connected || !guestName.trim()}
                onClick={create}
                style={{
                  width: "100%",
                  height: 48,
                  background: "var(--color-gold)",
                  color: "var(--color-bg-deep)",
                  border: "none",
                  borderRadius: "var(--radius-button)",
                  fontWeight: 700,
                }}
              >
                {connected ? "Créer la table" : "Connexion…"}
              </button>
            </section>

            <section className="lobby-card">
              <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 0 }}>Rejoindre une table</h2>
              <input
                aria-label="Code de la table"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="AB3X"
                style={{
                  width: "100%",
                  textAlign: "center",
                  letterSpacing: "0.3em",
                  fontSize: 24,
                  marginBottom: 16,
                }}
              />
              <button
                type="button"
                disabled={!connected || code.length < 4 || !guestName.trim()}
                onClick={join}
                style={{
                  width: "100%",
                  height: 48,
                  background: "var(--color-gold)",
                  color: "var(--color-bg-deep)",
                  border: "none",
                  borderRadius: "var(--radius-button)",
                  fontWeight: 700,
                }}
              >
                Rejoindre
              </button>
            </section>
          </div>
          </>
        ) : (
          <section className="lobby-card" style={{ textAlign: "center" }}>
            <h2 style={{ marginTop: 0 }}>Table {room.code}</h2>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <span style={{ fontSize: 32, letterSpacing: "0.2em", fontWeight: 700, color: "var(--color-gold)" }}>
                {room.code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                style={{ width: 36, height: 36, borderRadius: 8, border: "1px solid var(--color-line)" }}
              >
                {copied ? "✓" : "📋"}
              </button>
            </div>
            {copied && <div style={{ fontSize: 12, color: "var(--color-gold)", marginBottom: 8 }}>Copié !</div>}

            {shareUrl && (
              <div style={{ marginBottom: 16 }}>
                <QRCodeBox value={shareUrl} />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (navigator.share) navigator.share({ title: "Rejoins ma table Check", url: shareUrl });
                else {
                  navigator.clipboard?.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }
              }}
              style={{
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                border: "none",
                borderRadius: "var(--radius-button)",
                padding: "10px 20px",
                fontWeight: 700,
                marginBottom: 24,
              }}
            >
              Partager le lien
            </button>

            <div style={{ maxWidth: 400, margin: "0 auto 24px", textAlign: "left" }}>
              {Array.from({ length: room.settings?.maxPlayers || 4 }, (_, seat) => {
                const p = room.players[seat];
                return (
                  <div
                    key={seat}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      borderBottom: "1px solid var(--color-line)",
                    }}
                  >
                    {p ? (
                      <>
                        <span style={{ fontWeight: 600 }}>
                          {p.name}
                          {p.id === resolvedMyId ? " (Toi)" : ""}
                          {p.id === room.hostId ? " · Hôte" : ""}
                        </span>
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            background: p.connected ? "#22c55e" : "#9ca3af",
                          }}
                        />
                      </>
                    ) : (
                      <span style={{ fontStyle: "italic", color: "var(--color-ink-muted)" }}>
                        {room.players.length >= 2 ? "Siège libre (optionnel)" : "En attente d'un joueur…"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={room.players.length < 2}
                onClick={startMatch}
                style={{
                  height: 48,
                  padding: "0 28px",
                  background: "var(--color-gold)",
                  color: "var(--color-bg-deep)",
                  border: "none",
                  borderRadius: "var(--radius-button)",
                  fontWeight: 700,
                }}
              >
                {room.players.length >= 2 ? `Lancer avec ${room.players.length} joueurs` : "Lancer la partie"}
              </button>
            ) : (
              <p style={{ color: "var(--color-ink-muted)", fontSize: 14 }}>
                En attente que {room.players.find((p) => p.id === room.hostId)?.name || "l'hôte"} lance la partie…
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}

export default function LobbyPage() {
  return (
    <Suspense fallback={<div style={{ padding: 32, textAlign: "center" }}>Chargement…</div>}>
      <LobbyContent />
    </Suspense>
  );
}
