"use client";
import { useEffect, useState } from "react";
import NavBar from "../../components/layout/NavBar";
import ConfirmModal from "../../components/ConfirmModal";
import { connectSocket } from "../../lib/socketClient";

export default function FriendsPage() {
  const [authorized, setAuthorized] = useState(true);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [friends, setFriends] = useState([]);
  const [pendingReceived, setPendingReceived] = useState([]);
  const [pendingSent, setPendingSent] = useState([]);
  const [error, setError] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
  const [friendStatuses, setFriendStatuses] = useState({});

  async function loadFriends() {
    try {
      const res = await fetch("/api/friends/list");
      if (res.status === 401) {
        setAuthorized(false);
        setLoading(false);
        return;
      }
      const data = await res.json();
      setFriends(data.friends || []);
      setPendingReceived(data.pendingReceived || []);
      setPendingSent(data.pendingSent || []);
    } catch {
      setError("Une erreur est survenue, réessaie.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFriends();
  }, []);

  useEffect(() => {
    if (!friends.length) return;
    let active = true;
    connectSocket().then((socket) => {
      if (!socket || !active) return;
      socket.emit("friends:status", { userIds: friends.map((friend) => friend.id) }, (result) => {
        if (active && result?.ok) setFriendStatuses(result.statuses || {});
      });
    });
    return () => { active = false; };
  }, [friends]);

  useEffect(() => {
    if (!authorized || !query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/friends/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.users || []);
        }
      } catch {
        // ignore
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, authorized]);

  async function sendRequest(targetUserId) {
    setError("");
    const res = await fetch("/api/friends/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await res.json();
    if (!data.ok) setError(data.error || "Impossible d'envoyer la demande.");
    else {
      setResults((prev) => prev.map((u) => (u.id === targetUserId ? { ...u, pending: true } : u)));
      await loadFriends();
    }
  }

  async function respond(friendshipId, accept) {
    setError("");
    const res = await fetch("/api/friends/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendshipId, accept }),
    });
    if (res.ok) await loadFriends();
  }

  async function cancelRequest(friendshipId) {
    setError("");
    const res = await fetch("/api/friends/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendshipId, cancel: true }),
    });
    if (res.ok) await loadFriends();
  }

  if (!authorized) {
    return (
      <>
        <NavBar />
        <main className="panel" style={{ maxWidth: 480, textAlign: "center" }}>
          <h1 style={{ fontFamily: "var(--font-display)", marginTop: 0 }}>Amis</h1>
          <p style={{ color: "var(--color-ink-muted)" }}>
            Connecte-toi ou crée un compte pour ajouter des amis et suivre leurs parties.
          </p>
          <a href="/profile" className="button primary">
            Se connecter / Créer un compte
          </a>
        </main>
      </>
    );
  }

  return (
    <>
      <NavBar />
      <main className="panel">
        <h1 style={{ fontFamily: "var(--font-display)", marginTop: 0 }}>Amis</h1>

        {error && (
          <div style={{ borderLeft: "3px solid var(--color-red)", background: "rgba(171,62,55,.15)", padding: 12, fontSize: 13, marginBottom: 16 }}>
            {error}
          </div>
        )}

        <div style={{ position: "relative", marginBottom: 24 }}>
          <input
            aria-label="Rechercher par nom d'utilisateur"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom d'utilisateur…"
            style={{ width: "100%" }}
          />
          {results.length > 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                zIndex: 30,
                background: "var(--color-surface)",
                border: "1px solid var(--color-line)",
                borderRadius: "var(--radius-button)",
                boxShadow: "var(--shadow-panel)",
                marginTop: 4,
              }}
            >
              {results.map((u) => (
                <div
                  key={u.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 12px",
                    borderBottom: "1px solid var(--color-line)",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{u.username || u.name}</span>
                  <button
                    type="button"
                    disabled={u.pending}
                    onClick={() => sendRequest(u.id)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "var(--radius-button)",
                      border: "none",
                      background: "var(--color-gold)",
                      color: "var(--color-bg-deep)",
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    {u.pending ? "Demande envoyée" : "Ajouter"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {pendingReceived.length > 0 && (
          <section style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "24px 0 12px" }}>Demandes reçues</h2>
            {pendingReceived.map((p) => (
              <div
                key={p.friendshipId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 0",
                  borderBottom: "1px solid var(--color-line)",
                }}
              >
                <span style={{ fontWeight: 600 }}>{p.username || p.name}</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => respond(p.friendshipId, true)}
                    style={{ padding: "6px 12px", background: "var(--color-gold)", color: "var(--color-bg-deep)", border: "none", borderRadius: "var(--radius-button)", fontWeight: 700 }}
                  >
                    Accepter
                  </button>
                  <button
                    type="button"
                    onClick={() => respond(p.friendshipId, false)}
                    style={{ padding: "6px 12px", background: "transparent", border: "1px solid var(--color-line)", borderRadius: "var(--radius-button)" }}
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {pendingSent.length > 0 && (
          <section style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "24px 0 12px" }}>Demandes envoyées</h2>
            {pendingSent.map((p) => (
              <div
                key={p.friendshipId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 0",
                  borderBottom: "1px solid var(--color-line)",
                }}
              >
                <span style={{ fontWeight: 600 }}>{p.username || p.name}</span>
                <button
                  type="button"
                  onClick={() => setCancelTarget(p)}
                  style={{ padding: "6px 12px", background: "transparent", border: "1px solid var(--color-line)", borderRadius: "var(--radius-button)" }}
                >
                  Annuler
                </button>
              </div>
            ))}
          </section>
        )}

        <section>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: "24px 0 12px" }}>Mes amis</h2>
          {loading ? (
            <div style={{ height: 48, background: "rgba(0,0,0,.06)", borderRadius: "var(--radius-button)" }} />
          ) : friends.length === 0 ? (
            <p style={{ color: "var(--color-ink-muted)" }}>Pas encore d&apos;amis — utilisez la recherche ci-dessus</p>
          ) : (
            friends.map((f) => (
              <div
                key={f.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 0",
                  borderBottom: "1px solid var(--color-line)",
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  {f.image && f.image.length <= 4 ? `${f.image} ` : ""}
                  {f.username || f.name}
                </span>
                {friendStatuses[f.id]?.roomCode ? (
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "var(--color-gold)" }}>En partie</span>
                    <a href={`/join/${friendStatuses[f.id].roomCode}`}>Rejoindre</a>
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: "var(--color-ink-muted)" }}>{friendStatuses[f.id]?.online ? "En ligne" : "Ami"}</span>
                )}
              </div>
            ))
          )}
        </section>
      </main>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Annuler la demande ?"
        body={`Annuler la demande d'ami envoyée à ${cancelTarget?.username || cancelTarget?.name || ""} ?`}
        confirmLabel="Annuler la demande"
        destructive
        onCancel={() => setCancelTarget(null)}
        onConfirm={async () => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target) await cancelRequest(target.friendshipId);
        }}
      />
    </>
  );
}
