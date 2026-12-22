export default function Card({ card, onClick, readOnly = false, playable = false, invalid = false, selected = false }) {
  if (!card) return null;
  const lion = card.rank === "LION";
  const suit = card.suit;
  const symbol = { clubs: "♣", hearts: "♥", diamonds: "♦", spades: "♠" }[suit] || "♛";
  const red = lion ? card.lionColor === "red" : suit === "hearts" || suit === "diamonds";

  return (
    <button
      type="button"
      onClick={readOnly ? undefined : onClick}
      aria-disabled={readOnly || undefined}
      className={`game-card ${playable ? "card--playable" : ""} ${invalid ? "card--invalid" : ""}`}
      style={{
        width: 52,
        height: 76,
        background: "var(--color-surface)",
        color: red ? "var(--color-red)" : "var(--color-ink)",
        borderRadius: "var(--radius-card)",
        boxShadow: selected ? "0 0 0 2px var(--color-gold-light), var(--shadow-card)" : "var(--shadow-card)",
        border: "1px solid var(--color-line)",
        fontFamily: "Georgia, serif",
        padding: 4,
        cursor: readOnly ? "default" : "pointer",
      }}
    >
      {lion ? (
        <>
          <b style={{ fontSize: "var(--fs-card-rank)", lineHeight: 1 }}>L</b>
          <span style={{ fontSize: 22, lineHeight: 1 }}>♛</span>
          <small style={{ fontSize: 9, fontWeight: 700 }}>{card.lionColor === "red" ? "ROUGE" : "NOIR"}</small>
        </>
      ) : (
        <>
          <b style={{ fontSize: "var(--fs-card-rank)", lineHeight: 1 }}>{card.rank}</b>
          <span style={{ fontSize: "var(--fs-card-suit)", lineHeight: 1 }}>{symbol}</span>
        </>
      )}
    </button>
  );
}
