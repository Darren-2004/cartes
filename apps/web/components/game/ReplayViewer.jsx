export default function ReplayViewer({ open = true, history = [], players = [], onClose }) {
  if (!open) return null;
  const suitSymbols = { clubs: "♣", hearts: "♥", diamonds: "♦", spades: "♠" };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 96,
        display: "grid",
        placeItems: "center",
        background: "rgba(0,0,0,.55)",
        padding: 16,
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 480,
          maxHeight: "70vh",
          overflow: "auto",
          background: "var(--color-surface)",
          color: "var(--color-ink)",
          padding: 24,
          borderRadius: "var(--radius-panel)",
          boxShadow: "var(--shadow-panel)",
        }}
      >
        <h3 style={{ margin: "0 0 12px", fontFamily: "var(--font-display)" }}>Replay de la manche</h3>
        {history.length === 0 ? (
          <p style={{ color: "var(--color-ink-muted)", fontSize: 14 }}>Aucune action enregistrée.</p>
        ) : (
          history.map((h, i) => {
            const playerName = h.name || players[h.player]?.name || `Joueur ${Number(h.player) + 1}`;
            const cardLabel = h.card
              ? h.card.rank === "LION"
                ? `Lion ${h.card.lionColor === "red" ? "rouge" : "noir"}`
                : `${h.card.rank}${suitSymbols[h.card.suit] || ""}`
              : h.effect || "";
            return (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--color-line)", fontSize: 14 }}>
                {h.effect === "draw" ? "📥" : h.effect === "penalty" ? "⚡" : "🃏"} {playerName}{" "}
                {h.effect === "penalty"
                  ? `subit une pénalité de ${h.amount || 2} cartes`
                  : h.effect === "draw"
                  ? "pioche"
                  : `joue ${cardLabel}`}
              </div>
            );
          })
        )}
        <div style={{ marginTop: 16, textAlign: "right" }}>
          <button
            type="button"
            onClick={onClose}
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
  );
}
