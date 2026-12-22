export default function StockPile({ count = 0, onDraw, shake = false }) {
  return (
    <button
      type="button"
      onClick={onDraw}
      aria-label="Pioche"
      className={shake ? "card--invalid" : ""}
      style={{
        width: 64,
        height: 90,
        position: "relative",
        background: "var(--color-bg-mid)",
        border: "2px solid var(--color-gold-light)",
        borderRadius: "var(--radius-card)",
        color: "var(--color-cream)",
        fontWeight: 700,
        fontSize: 11,
        letterSpacing: "0.08em",
        boxShadow: "var(--shadow-card)",
      }}
    >
      CHECK
      <span
        style={{
          position: "absolute",
          right: -8,
          bottom: -8,
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: "var(--color-gold)",
          color: "var(--color-bg-deep)",
          fontSize: 11,
          fontWeight: 700,
          display: "grid",
          placeItems: "center",
        }}
      >
        {count}
      </span>
    </button>
  );
}
