"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function JoinPage({ params }) {
  const router = useRouter();
  const code = String(params?.code || "").toUpperCase();
  const [exists, setExists] = useState(true);
  const [checking, setChecking] = useState(true);
  const [guestName, setGuestName] = useState("");

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("check_guest_name") || "" : "";
    if (saved) setGuestName(saved);

    const serverUrl =
      process.env.NEXT_PUBLIC_GAME_SERVER_URL ||
      (typeof window !== "undefined" ? `${window.location.protocol}//${window.location.hostname}:4000` : "http://localhost:4000");
    fetch(`${serverUrl}/rooms/${code}`)
      .then((r) => r.json())
      .then((d) => setExists(Boolean(d.exists)))
      .catch(() => setExists(true))
      .finally(() => setChecking(false));
  }, [code]);

  if (!checking && !exists) {
    return (
      <main className="panel" style={{ maxWidth: 400, textAlign: "center" }}>
        <div className="brand" style={{ marginBottom: 16 }}>CHECK</div>
        <p>Cette table n&apos;existe plus ou a expiré.</p>
        <a href="/lobby" className="button primary" style={{ width: "100%" }}>
          Créer une nouvelle partie
        </a>
      </main>
    );
  }

  return (
    <main className="panel" style={{ maxWidth: 400, textAlign: "center" }}>
      <div className="brand" style={{ marginBottom: 12 }}>CHECK</div>
      <h2 style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h2)", margin: "0 0 20px" }}>
        Rejoindre la table {code}
      </h2>

      <div style={{ textAlign: "left", marginBottom: 16 }}>
        <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
          Ton nom de joueur
        </label>
        <input
          aria-label="Ton nom de joueur"
          value={guestName}
          maxLength={20}
          onChange={(e) => setGuestName(e.target.value)}
          placeholder="Entre ton nom…"
          style={{ width: "100%" }}
        />
      </div>

      <details style={{ textAlign: "left", marginBottom: 16, fontSize: 13, background: "var(--color-surface-raised)", padding: 12, borderRadius: "var(--radius-button)", border: "1px solid var(--color-line)" }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Règles du Check</summary>
        <ul style={{ paddingLeft: 18, margin: "8px 0 0", lineHeight: 1.5 }}>
          <li>Joue une carte de la couleur ou de la valeur demandée (ou plusieurs cartes de même valeur).</li>
          <li><b>2</b> : Passe-partout (si activé).</li>
          <li><b>Valet (J)</b> : Commande la couleur suivante.</li>
          <li><b>As (A)</b> : Saute le tour du joueur suivant.</li>
          <li><b>7</b> : Attaque (+2 par défaut, cumulable).</li>
          <li><b>Lion</b> : Attaque majeure (+4 par défaut) et impose Rouge ou Noire.</li>
          <li>Annonce <b>Dernière carte !</b> dès qu&apos;il ne te reste qu&apos;une carte.</li>
        </ul>
      </details>

      <button
        type="button"
        disabled={!guestName.trim()}
        onClick={() => {
          const trimmed = guestName.trim();
          if (!trimmed) return;
          if (typeof window !== "undefined") localStorage.setItem("check_guest_name", trimmed);
          router.push(`/lobby?code=${code}&autojoin=1&name=${encodeURIComponent(trimmed)}`);
        }}
        style={{
          display: "block",
          width: "100%",
          height: 48,
          background: "var(--color-gold)",
          color: "var(--color-bg-deep)",
          border: "none",
          borderRadius: "var(--radius-button)",
          fontWeight: 700,
          fontSize: 15,
          marginBottom: 12,
        }}
      >
        Continuer en invité
      </button>
      <a
        href={`/api/auth/signin?callbackUrl=${encodeURIComponent(`/join/${code}`)}`}
        style={{
          display: "block",
          border: "1px solid var(--color-line)",
          borderRadius: "var(--radius-button)",
          padding: 12,
          fontWeight: 600,
        }}
      >
        Se connecter d&apos;abord
      </a>
    </main>
  );
}
