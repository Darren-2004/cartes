"use client";
import { useEffect, useState } from "react";

export default function MatchSummary({
  open = true,
  title,
  scores = [],
  matchOver = false,
  isHost = true,
  hostName = "L'hôte",
  onNext,
  onRematch,
  onReplay,
  onHome,
}) {
  const [countdown, setCountdown] = useState(4);

  useEffect(() => {
    if (!open || matchOver || !onNext) return;
    setCountdown(4);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onNext();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [open, matchOver, onNext]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 95,
        background: "rgba(5,25,15,.92)",
        backdropFilter: "blur(4px)",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <section
        style={{
          maxWidth: 480,
          width: "100%",
          background: "var(--color-surface)",
          color: "var(--color-ink)",
          padding: 24,
          borderRadius: "var(--radius-panel)",
          boxShadow: "var(--shadow-panel)",
        }}
      >
        <h2 style={{ margin: "0 0 16px", fontFamily: "var(--font-display)", fontSize: "var(--fs-h2)", textAlign: "center" }}>
          {title}
        </h2>

        <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 20, fontSize: 14 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--color-line)", textAlign: "left", color: "var(--color-ink-muted)" }}>
              <th style={{ padding: "8px 4px" }}>Rang</th>
              <th style={{ padding: "8px 4px" }}>Joueur</th>
              <th style={{ padding: "8px 4px", textAlign: "right" }}>Score cumulé</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s, i) => (
              <tr key={s.id || i} style={{ borderBottom: "1px solid var(--color-line)" }}>
                <td style={{ padding: "8px 4px", fontWeight: 700 }}>{i + 1}</td>
                <td style={{ padding: "8px 4px" }}>
                  {s.name} {s.eliminated ? "· éliminé" : ""}
                </td>
                <td style={{ padding: "8px 4px", textAlign: "right", fontWeight: 700 }}>{s.score} pts</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
          {!matchOver && onNext && (
            <button
              type="button"
              onClick={onNext}
              style={{
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                border: "none",
                borderRadius: "var(--radius-button)",
                padding: "10px 18px",
                fontWeight: 700,
              }}
            >
              Manche suivante ({countdown}s)
            </button>
          )}

          {matchOver && onRematch && isHost && (
            <button
              type="button"
              onClick={onRematch}
              style={{
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                border: "none",
                borderRadius: "var(--radius-button)",
                padding: "10px 18px",
                fontWeight: 700,
              }}
            >
              Revanche
            </button>
          )}

          {matchOver && !isHost && (
            <span style={{ fontSize: 13, color: "var(--color-ink-muted)", alignSelf: "center" }}>
              {hostName} peut relancer une revanche
            </span>
          )}

          {matchOver && onReplay && (
            <button
              type="button"
              onClick={onReplay}
              style={{
                background: "transparent",
                color: "var(--color-ink)",
                border: "1px solid var(--color-line)",
                borderRadius: "var(--radius-button)",
                padding: "10px 18px",
                fontWeight: 600,
              }}
            >
              Voir le replay
            </button>
          )}

          {onHome && (
            <button
              type="button"
              onClick={onHome}
              style={{
                background: "transparent",
                color: "var(--color-ink)",
                border: "1px solid var(--color-line)",
                borderRadius: "var(--radius-button)",
                padding: "10px 18px",
                fontWeight: 600,
              }}
            >
              Retour à l&apos;accueil
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
