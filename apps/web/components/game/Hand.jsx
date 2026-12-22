import Card from "./Card";

export default function Hand({ cards = [], playableIds = [], recommendedIds = [], selected = [], invalidIndex = null, onSelect }) {
  const overlap = cards.length > 7 ? -20 : -14;
  return (
    <div
      style={{
        height: 110,
        display: "flex",
        justifyContent: "center",
        alignItems: "flex-end",
        overflow: "visible",
        paddingBottom: 4,
      }}
    >
      {cards.map((card, i) => {
        const isSelected = selected.includes(i);
        return (
          <div
            key={card.id || i}
            style={{
              marginLeft: i ? overlap : 0,
              transform: isSelected ? "translateY(-14px)" : undefined,
              transition: "transform 150ms var(--ease-standard)",
              zIndex: isSelected ? 20 + i : i,
              animation: isSelected
                ? "cardSlideToTable var(--duration-play) var(--ease-standard)"
                : `dealCard var(--duration-deal) var(--ease-bounce) ${Math.min(i, 8) * 90}ms backwards`,
              outline: recommendedIds.includes(card.id) ? "3px solid var(--color-gold)" : undefined,
              outlineOffset: 3,
              borderRadius: 6,
            }}
          >
            <Card
              card={card}
              playable={playableIds.includes(card.id)}
              invalid={invalidIndex === i}
              selected={isSelected}
              onClick={() => onSelect?.(i)}
            />
          </div>
        );
      })}
    </div>
  );
}
