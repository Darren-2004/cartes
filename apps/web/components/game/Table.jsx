"use client";
import { useEffect, useRef, useState } from "react";
import ConfirmModal from "../ConfirmModal";
import Hand from "./Hand";
import StockPile from "./StockPile";
import DiscardPile from "./DiscardPile";
import PlayerBadge from "./PlayerBadge";
import LastCardButton from "./LastCardButton";
import EmoteBar from "./EmoteBar";
import SuitPicker from "./SuitPicker";
import PowerCardEffect from "./PowerCardEffect";
import EmoteBubble from "./EmoteBubble";

export default function Table({
  state,
  myIndex = 0,
  myId = null,
  playableIds = [],
  selected = [],
  invalidIndex = null,
  canPass = false,
  statusText = "",
  toastText = "",
  roundLabel = "",
  bannerText = "",
  suitPickerOpen = false,
  powerEffect = null,
  activeEmote = null,
  onClearEmote,
  onSelectCard,
  onClearSelection,
  onPlay,
  onDraw,
  onPass,
  onAcceptAttack,
  onChooseSuit,
  onAnnounceLastCard,
  onCatchMissed,
  onEmote,
  onQuit,
  stockShake = false,
  turnDeadline = null,
  socket = null,
  roomCode = null,
  recommendedIds = [],
  onAdvice,
  hintText = "",
}) {
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [musicOn, setMusicOn] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [activeSpeakerId, setActiveSpeakerId] = useState(null);
  const [voiceCountdown, setVoiceCountdown] = useState(0);
  const [voiceError, setVoiceError] = useState("");
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const voiceTimerRef = useRef(null);
  const tickRef = useRef(null);

  useEffect(() => {
    if (!socket) return;
    const onSpeaking = ({ playerId, speaking }) => setActiveSpeakerId(speaking ? playerId : null);
    const onChunk = async ({ chunk, mimeType }) => {
      if (!chunk) return;
      const binary = atob(chunk);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: mimeType || "audio/webm" }));
      const audio = new Audio(url);
      audio.play().catch(() => {});
      audio.onended = () => URL.revokeObjectURL(url);
    };
    socket.on("voice:speaking", onSpeaking);
    socket.on("voice:chunk", onChunk);
    return () => {
      socket.off("voice:speaking", onSpeaking);
      socket.off("voice:chunk", onChunk);
    };
  }, [socket]);

  async function stopVoice() {
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    clearInterval(voiceTimerRef.current);
    setVoiceCountdown(0);
    socket?.emit("voice:stop", { code: roomCode });
  }

  async function startVoice() {
    if (!socket || !roomCode || activeSpeakerId) return;
    setVoiceError("");
    socket.emit("voice:start", { code: roomCode }, async (result) => {
      if (!result?.ok) {
        setVoiceError(result?.error || "Micro indisponible.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported("audio/webm") ? { mimeType: "audio/webm" } : undefined);
        recorderRef.current = recorder;
        recorder.ondataavailable = async (event) => {
          if (!event.data?.size) return;
          const bytes = new Uint8Array(await event.data.arrayBuffer());
          let binary = "";
          bytes.forEach((value) => { binary += String.fromCharCode(value); });
          socket.emit("voice:chunk", { code: roomCode, chunk: btoa(binary), mimeType: event.data.type || "audio/webm" });
        };
        recorder.start(250);
        let elapsed = 0;
        setVoiceCountdown(10);
        voiceTimerRef.current = setInterval(() => {
          elapsed += 1;
          setVoiceCountdown(Math.max(0, 10 - elapsed));
          if (elapsed >= 10) stopVoice();
        }, 1000);
      } catch (error) {
        setVoiceError(error?.message || "Autorisation microphone refusée.");
        socket.emit("voice:stop", { code: roomCode });
      }
    });
  }

  useEffect(() => {
    if (!turnDeadline || state?.gameOver) {
      setRemainingSeconds(null);
      return;
    }
    const update = () => {
      const secs = Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000));
      setRemainingSeconds(secs);
    };
    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [turnDeadline, state?.gameOver]);

  const players = state?.players || [];
  const myHand = Array.isArray(state?.hands?.[myIndex]) ? state.hands[myIndex] : [];
  const isMyTurn = state?.currentIndex === myIndex && !state?.gameOver && !players[myIndex]?.spectating;
  const isSpectating = Boolean(players[myIndex]?.spectating);
  useEffect(() => {
    if (!isMyTurn || !soundOn || remainingSeconds == null || remainingSeconds <= 0 || remainingSeconds >= 10) {
      tickRef.current = null;
      return;
    }
    if (tickRef.current === remainingSeconds) return;
    tickRef.current = remainingSeconds;
    try {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.035;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.045);
      oscillator.onended = () => context.close();
    } catch {}
  }, [remainingSeconds, isMyTurn, soundOn]);
  const announcedSet = new Set(
    Array.isArray(state?.lastCardAnnounced)
      ? state.lastCardAnnounced
      : state?.lastCardAnnounced instanceof Set
      ? Array.from(state.lastCardAnnounced)
      : []
  );

  // Order opponents starting from the seat after myIndex
  const opponents = [];
  for (let offset = 1; offset < players.length; offset += 1) {
    const idx = (myIndex + offset) % players.length;
    const rawHand = state?.hands?.[idx];
    const cardCount = Array.isArray(rawHand) ? rawHand.length : Number(rawHand || 0);
    const canCatch =
      !isSpectating &&
      cardCount === 1 &&
      state?.currentIndex !== idx &&
      !announcedSet.has(idx) &&
      !players[idx]?.spectating;
    opponents.push({ player: players[idx], idx, cardCount, canCatch });
  }

  const pendingAmount = state?.pendingAttack?.amount || 0;

  return (
    <main
      className={powerEffect === "lion-red" || powerEffect === "lion-black" ? "shake-screen" : ""}
      style={{
        height: "100dvh",
        background: "radial-gradient(circle at 50% 45%, var(--color-bg-mid) 0%, var(--color-bg-deep) 75%)",
        color: "var(--color-cream)",
        display: "grid",
        gridTemplateRows: "48px 98px 1fr 116px 56px",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* ZONE 1: Top bar */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "0 8px",
          borderBottom: "1px solid rgba(255,255,255,.08)",
        }}
      >
        <button
          type="button"
          aria-label="Quitter"
          onClick={() => (state?.gameOver ? onQuit?.() : setConfirmQuit(true))}
          style={{
            width: 44,
            height: 44,
            background: "transparent",
            border: "none",
            color: "var(--color-cream)",
            fontSize: 20,
          }}
        >
          ←
        </button>

        <div style={{ textAlign: "center", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
          {roundLabel && <span>{roundLabel}</span>}
          {bannerText && <span style={{ color: "var(--color-ink-muted)", fontSize: 12 }}>{bannerText}</span>}
          {remainingSeconds !== null && (
            <span
              style={{
                padding: "2px 8px",
                borderRadius: 12,
                fontSize: 12,
                fontWeight: 700,
                background: remainingSeconds <= 5 ? "var(--color-red)" : "rgba(214,170,89,.2)",
                color: remainingSeconds <= 5 ? "#fff" : "var(--color-gold-light)",
                border: remainingSeconds <= 5 ? "none" : "1px solid rgba(214,170,89,.4)",
              }}
            >
              ⏱ {remainingSeconds}s
            </span>
          )}
        </div>

        <button
          type="button"
          aria-label="Paramètres"
          onClick={() => setSettingsOpen(true)}
          style={{
            width: 44,
            height: 44,
            background: "transparent",
            border: "none",
            color: "var(--color-cream)",
            fontSize: 20,
          }}
        >
          ⚙
        </button>
      </header>

      {/* ZONE 2: Opponents */}
      <section
        style={{
          display: "flex",
          justifyContent: "space-around",
          alignItems: "flex-start",
          paddingTop: 6,
          paddingInline: 8,
        }}
      >
        {opponents.map(({ player, idx, cardCount, canCatch }) => (
          <PlayerBadge
            key={player?.id || idx}
            player={player}
            isTurn={state?.currentIndex === idx && !state?.gameOver}
            cardCount={cardCount}
            stats={state?.playerStats?.[idx]}
            canCatch={canCatch}
            speaking={activeSpeakerId === player?.id}
            emote={activeEmote?.playerId === player?.id ? activeEmote : null}
            onClearEmote={onClearEmote}
            onCatch={() => onCatchMissed?.(idx, player)}
          />
        ))}
      </section>

      {/* ZONE 3: Center of table */}
      <section
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          paddingInline: 16,
        }}
      >
        <div
          style={{
            minHeight: 24,
            fontSize: 13,
            textAlign: "center",
            color: isSpectating ? "var(--color-gold-light)" : "var(--color-cream)",
            fontWeight: 600,
          }}
        >
          {isSpectating
            ? "Tu es éliminé de cette manche — tu peux regarder la suite"
            : toastText || statusText}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 28 }}>
          <StockPile
            count={state?.stockCount ?? state?.stock?.length ?? 0}
            onDraw={onDraw}
            shake={stockShake}
          />
          <DiscardPile
            card={state?.referenceCard}
            requestedSuit={state?.requestedSuit}
            requiredFamily={state?.requiredFamily}
          />
        </div>

        {pendingAmount > 0 && (
          <div
            style={{
              marginTop: 8,
              background: "rgba(171, 62, 55, 0.9)",
              color: "#fff",
              padding: "4px 12px",
              borderRadius: 16,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Attaque en cours : +{pendingAmount} cartes
          </div>
        )}
      </section>

      {/* ZONE 4: Player's hand */}
      <section style={{ position: "relative", paddingInline: 8 }}>
        {activeEmote?.playerId === myId && (
          <EmoteBubble emote={activeEmote.emote} senderName={activeEmote.senderName} onDone={onClearEmote} anchored />
        )}
        <LastCardButton
          visible={!isSpectating && myHand.length === 1 && !announcedSet.has(myIndex)}
          onClick={onAnnounceLastCard}
        />
        {!isSpectating && (
          <Hand
            cards={myHand}
            playableIds={isMyTurn ? playableIds : []}
            recommendedIds={recommendedIds}
            selected={selected}
            invalidIndex={invalidIndex}
            onSelect={onSelectCard}
          />
        )}
      </section>

      {/* ZONE 5: Action bar */}
      <section
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
          padding: "0 12px",
          borderTop: "1px solid rgba(255,255,255,.08)",
        }}
      >
        {isMyTurn && pendingAmount > 0 && (
          <button
            type="button"
            onClick={onAcceptAttack}
            style={{
              height: 44,
              padding: "0 16px",
              background: "var(--color-red)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--radius-button)",
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            Accepter (+{pendingAmount})
          </button>
        )}

        {isMyTurn && canPass && (
          <button
            type="button"
            onClick={onPass}
            style={{
              height: 44,
              padding: "0 16px",
              background: "transparent",
              color: "var(--color-cream)",
              border: "1px solid rgba(255,255,255,.3)",
              borderRadius: "var(--radius-button)",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            Passer
          </button>
        )}

        {!isSpectating && (
          <button
            type="button"
            disabled={!isMyTurn || selected.length === 0}
            onClick={onPlay}
            style={{
              height: 44,
              padding: "0 24px",
              background: "var(--color-gold)",
              color: "var(--color-bg-deep)",
              border: "none",
              borderRadius: "var(--radius-button)",
              fontWeight: 700,
              fontSize: 15,
            }}
          >
            Jouer
          </button>
        )}

        {selected.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            style={{
              height: 44,
              padding: "0 12px",
              background: "transparent",
              color: "var(--color-cream)",
              border: "1px solid var(--color-line)",
              borderRadius: "var(--radius-button)",
              fontSize: 13,
            }}
          >
            Annuler la sélection
          </button>
        )}

        {onEmote && <EmoteBar onEmote={onEmote} />}
        {isMyTurn && (
          <button type="button" onClick={onAdvice} style={{ height: 44, padding: "0 12px" }}>Conseil</button>
        )}
        <button
          type="button"
          disabled={Boolean(activeSpeakerId && activeSpeakerId !== myId)}
          onPointerDown={startVoice}
          onPointerUp={stopVoice}
          onPointerLeave={stopVoice}
          onPointerCancel={stopVoice}
          style={{ height: 44, padding: "0 12px", touchAction: "none" }}
        >
          {voiceCountdown ? `🎙 ${voiceCountdown}s` : "🎙 Parler"}
        </button>
        {(hintText || voiceError || activeSpeakerId) && (
          <span style={{ fontSize: 12 }}>{voiceError || (activeSpeakerId ? "Quelqu'un parle…" : hintText)}</span>
        )}
      </section>

      {/* Overlays */}
      <SuitPicker open={suitPickerOpen} onChoose={onChooseSuit} />
      <PowerCardEffect type={powerEffect} />
      <ConfirmModal
        open={confirmQuit}
        title="Quitter la partie ?"
        body="Ta progression sur cette manche sera perdue."
        confirmLabel="Quitter"
        destructive
        onCancel={() => setConfirmQuit(false)}
        onConfirm={() => {
          setConfirmQuit(false);
          onQuit?.();
        }}
      />

      {/* Settings Drawer */}
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.5)" }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              width: "min(320px, 100%)",
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)" }}>Paramètres</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                style={{ background: "transparent", border: "none", fontSize: 20 }}
              >
                ✕
              </button>
            </div>
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 15 }}>
              <span>Son</span>
              <input type="checkbox" checked={soundOn} onChange={(e) => setSoundOn(e.target.checked)} />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 15 }}>
              <span>Musique</span>
              <input type="checkbox" checked={musicOn} onChange={(e) => setMusicOn(e.target.checked)} />
            </label>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setRulesOpen(true);
              }}
              style={{
                padding: 12,
                background: "transparent",
                border: "1px solid var(--color-line)",
                borderRadius: "var(--radius-button)",
                textAlign: "left",
                fontWeight: 600,
              }}
            >
              Voir les règles
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setConfirmQuit(true);
              }}
              style={{
                marginTop: "auto",
                padding: 12,
                background: "var(--color-red)",
                color: "#fff",
                border: "none",
                borderRadius: "var(--radius-button)",
                fontWeight: 700,
              }}
            >
              Quitter la partie
            </button>
          </aside>
        </div>
      )}

      {/* Rules Modal */}
      {rulesOpen && (
        <div
          onClick={() => setRulesOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 101,
            background: "rgba(0,0,0,.6)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <section
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 480,
              width: "100%",
              background: "var(--color-surface)",
              color: "var(--color-ink)",
              padding: 24,
              borderRadius: "var(--radius-panel)",
            }}
          >
            <h3 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>Règles du Check</h3>
            <ul style={{ paddingLeft: 20, lineHeight: 1.6, fontSize: 14 }}>
              <li>Joue une carte de la couleur ou de la valeur demandée (ou plusieurs cartes de même valeur).</li>
              <li><b>2</b> : Passe-partout (si activé).</li>
              <li><b>Valet (J)</b> : Commande la couleur suivante.</li>
              <li><b>As (A)</b> : Saute le tour du joueur suivant.</li>
              <li><b>7</b> : Attaque (+2 par défaut, cumulable).</li>
              <li><b>Lion</b> : Attaque majeure (+4 par défaut) et impose la famille Rouge ou Noire.</li>
              <li>Annonce <b>Dernière carte !</b> dès qu&apos;il ne te reste plus qu&apos;une carte.</li>
            </ul>
            <div style={{ textAlign: "right" }}>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                style={{
                  background: "var(--color-gold)",
                  color: "var(--color-bg-deep)",
                  border: "none",
                  borderRadius: "var(--radius-button)",
                  padding: "8px 16px",
                  fontWeight: 700,
                }}
              >
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
