export default function LastCardButton({ visible, onClick }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="pulse-last-card"
      style={{
        position: "absolute",
        top: -36,
        right: 16,
        background: "var(--color-red)",
        color: "#fff",
        border: "none",
        fontSize: 13,
        fontWeight: 700,
        padding: "8px 14px",
        borderRadius: 20,
        zIndex: 30,
      }}
    >
      Dernière carte !
    </button>
  );
}
