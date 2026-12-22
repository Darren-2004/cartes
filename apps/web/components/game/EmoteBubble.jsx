"use client";
import { useEffect } from "react";

export default function EmoteBubble({ emote, senderName, onDone, anchored = false }) {
  useEffect(() => {
    if (!emote) return;
    const t = setTimeout(() => onDone?.(), 2000);
    return () => clearTimeout(t);
  }, [emote, onDone]);

  if (!emote) return null;
  return (
    <div
      style={{
        position: anchored ? "absolute" : "fixed",
        top: anchored ? -38 : 96,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 92,
        background: "#fff",
        color: "#1c2a23",
        borderRadius: "20px 20px 20px 4px",
        padding: "8px 14px",
        fontSize: 22,
        boxShadow: "var(--shadow-panel)",
        animation: "emote 2s ease forwards",
        display: "flex",
        alignItems: "center",
        gap: 8,
        pointerEvents: "none",
      }}
    >
      <span>{emote}</span>
      {senderName && <span style={{ fontSize: 12, fontWeight: 700 }}>{senderName}</span>}
    </div>
  );
}
