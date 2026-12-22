"use client";
import { useState } from "react";
import EmoteBubble from "./EmoteBubble";

export default function PlayerBadge({ player = {}, isTurn = false, cardCount = 0, stats = null, canCatch = false, onCatch, speaking = false, emote = null, onClearEmote }) {
  const [showStats, setShowStats] = useState(false);
  const fanCount = Math.min(cardCount, 8);

  return (
    <div style={{ position: "relative", textAlign: "center", minWidth: 72 }}>
      <button
        type="button"
        onClick={() => setShowStats((v) => !v)}
        style={{
          background: "transparent",
          border: "none",
          color: "inherit",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 4,
          padding: 4,
          margin: "0 auto",
        }}
      >
        <div
          className={`${isTurn ? "pulse-turn" : ""} ${speaking ? "speaking-pulse" : ""}`}
          style={{
            position: "relative",
            width: 40,
            height: 40,
            borderRadius: "50%",
            border: isTurn ? "2px solid var(--color-gold)" : "1px solid rgba(255,255,255,.2)",
            background: "var(--color-bg-mid)",
            display: "grid",
            placeItems: "center",
            fontWeight: 700,
            fontSize: 15,
            filter: player.spectating ? "grayscale(100%)" : undefined,
            opacity: player.spectating ? 0.5 : 1,
          }}
        >
          {player.name?.[0]?.toUpperCase() || "?"}
          {player.disconnected && (
            <span
              title="Déconnecté"
              style={{
                position: "absolute",
                top: -2,
                right: -2,
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#9ca3af",
              }}
            />
          )}
        </div>

        {!player.spectating && fanCount > 0 && (
          <div style={{ display: "flex", justifyContent: "center", height: 36 }}>
            {Array.from({ length: fanCount }).map((_, i) => (
              <span
                key={i}
                style={{
                  width: 24,
                  height: 36,
                  borderRadius: 2,
                  background: "var(--color-bg-mid)",
                  border: "1px solid var(--color-gold-light)",
                  marginLeft: i ? -6 : 0,
                  display: "inline-block",
                }}
              />
            ))}
          </div>
        )}

        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-cream)" }}>
          {player.spectating ? `${player.name} · éliminé` : `${player.name} (${cardCount})`}
          {isTurn && !player.spectating && <span style={{ color: "var(--color-gold)" }}> ▸</span>}
        </div>
        {player.disconnected && (
          <div style={{ fontSize: 10, fontStyle: "italic", color: "var(--color-ink-muted)" }}>(déconnecté)</div>
        )}
      </button>

      {canCatch && (
        <button
          type="button"
          onClick={onCatch}
          style={{
            marginTop: 2,
            background: "var(--color-red)",
            color: "#fff",
            border: "none",
            borderRadius: 12,
            padding: "2px 8px",
            fontSize: 10,
            fontWeight: 700,
          }}
        >
          Signaler
        </button>
      )}

      {emote && (
        <EmoteBubble emote={emote.emote} senderName={emote.senderName} onDone={onClearEmote} anchored />
      )}

      {showStats && (
        <div
          onClick={() => setShowStats(false)}
          style={{
            position: "absolute",
            top: "100%",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 40,
            background: "var(--color-surface)",
            color: "var(--color-ink)",
            padding: "8px 12px",
            borderRadius: "var(--radius-button)",
            boxShadow: "var(--shadow-panel)",
            fontSize: 11,
            whiteSpace: "nowrap",
          }}
        >
          <div>Cartes jouées : {stats?.cardsPlayed ?? 0}</div>
          <div>Cartes piochées : {stats?.cardsDrawn ?? 0}</div>
        </div>
      )}
    </div>
  );
}
