import Card from "./Card";

const SUIT_LABELS = {
  clubs: "Trèfle ♣",
  hearts: "Cœur ♥",
  diamonds: "Carreau ♦",
  spades: "Pique ♠",
};

export default function DiscardPile({ card, requestedSuit, requiredFamily }) {
  let demand = null;
  if (requiredFamily) {
    demand = requiredFamily === "red" ? "Rouge (♥/♦)" : "Noir (♣/♠)";
  } else if (requestedSuit && card && requestedSuit !== card.suit) {
    demand = SUIT_LABELS[requestedSuit] || requestedSuit;
  }

  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <Card card={card} readOnly />
      {demand && (
        <small
          style={{
            position: "absolute",
            bottom: -22,
            whiteSpace: "nowrap",
            fontSize: 10,
            fontWeight: 700,
            color: "var(--color-gold-light)",
            background: "rgba(0,0,0,.45)",
            padding: "2px 6px",
            borderRadius: 4,
          }}
        >
          Demande : {demand}
        </small>
      )}
    </div>
  );
}
