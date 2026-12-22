"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import NavBar from "../../components/layout/NavBar";
import StatCard from "../../components/layout/StatCard";
import AchievementBadge from "../../components/layout/AchievementBadge";

const AVATAR_PRESETS = ["🦁", "🃏", "👑", "🔥", "♠️", "♥️", "♦️", "♣️"];

export default function ProfilePage() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [achievements, setAchievements] = useState({ unlocked: [], locked: [] });
  const [history, setHistory] = useState([]);
  const [pendingReceived, setPendingReceived] = useState([]);

  // Auth form state
  const [authMode, setAuthMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [editImage, setEditImage] = useState("🦁");
  const [editError, setEditError] = useState("");

  async function loadProfile() {
    setLoading(true);
    try {
      const res = await fetch("/api/profile/stats");
      if (res.status === 401) {
        setUser(null);
        setLoading(false);
        return;
      }
      const data = await res.json();
      setUser(data.user || { name: "Joueur" });
      setStats(data);
      setEditUsername(data.user?.username || "");
      setEditImage(data.user?.image || "🦁");

      const [achRes, histRes, friendsRes] = await Promise.all([
        fetch("/api/profile/achievements"),
        fetch("/api/profile/history?limit=10"),
        fetch("/api/friends/list"),
      ]);
      if (achRes.ok) setAchievements(await achRes.json());
      if (histRes.ok) {
        const h = await histRes.json();
        setHistory(h.entries || []);
      }
      if (friendsRes.ok) setPendingReceived((await friendsRes.json()).pendingReceived || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function respondFriend(friendshipId, action) {
    const res = await fetch("/api/friends/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendshipId, action }),
    });
    if (res.ok) setPendingReceived((current) => current.filter((request) => request.friendshipId !== friendshipId));
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      if (authMode === "register") {
        const reg = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, username, password }),
        });
        const regData = await reg.json();
        if (!reg.ok || !regData.ok) {
          setAuthError(regData.error || "Erreur lors de l'inscription.");
          setSubmitting(false);
          return;
        }
      }
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (res?.error) {
        setAuthError("Email ou mot de passe incorrect.");
      } else {
        const callbackUrl = searchParams.get("callbackUrl");
        if (callbackUrl?.startsWith("/")) {
          window.location.assign(callbackUrl);
        } else {
          await loadProfile();
        }
      }
    } catch {
      setAuthError("Une erreur est survenue, réessaie.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setEditError("");
    const res = await fetch("/api/profile/stats", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: editUsername, image: editImage }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setEditError(data.error || "Impossible de mettre à jour le profil.");
      return;
    }
    setUser((prev) => ({ ...prev, ...data.user }));
    setEditOpen(false);
  }

  if (loading) {
    return (
      <>
        <NavBar />
        <main className="panel">
          <div style={{ height: 140, borderRadius: "var(--radius-panel)", background: "rgba(0,0,0,.06)", marginBottom: 24 }} />
          <div style={{ height: 100, borderRadius: "var(--radius-panel)", background: "rgba(0,0,0,.06)" }} />
        </main>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <NavBar />
        <main className="panel" style={{ maxWidth: 420 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <button
              type="button"
              onClick={() => { setAuthMode("login"); setAuthError(""); }}
              style={{
                flex: 1,
                height: 44,
                borderRadius: "var(--radius-button)",
                fontWeight: 700,
                background: authMode === "login" ? "var(--color-gold)" : "transparent",
                color: authMode === "login" ? "var(--color-bg-deep)" : "var(--color-ink)",
                border: authMode === "login" ? "none" : "1px solid var(--color-line)",
              }}
            >
              Se connecter
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode("register"); setAuthError(""); }}
              style={{
                flex: 1,
                height: 44,
                borderRadius: "var(--radius-button)",
                fontWeight: 700,
                background: authMode === "register" ? "var(--color-gold)" : "transparent",
                color: authMode === "register" ? "var(--color-bg-deep)" : "var(--color-ink)",
                border: authMode === "register" ? "none" : "1px solid var(--color-line)",
              }}
            >
              Créer un compte
            </button>
          </div>

          {authError && (
            <div style={{ borderLeft: "3px solid var(--color-red)", background: "rgba(171,62,55,.15)", padding: 12, fontSize: 13, marginBottom: 16 }}>
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, fontWeight: 600 }}>
              Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="toi@exemple.com" />
            </label>

            {authMode === "register" && (
              <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, fontWeight: 600 }}>
                Nom d&apos;utilisateur (3-18 caractères, a-z, 0-9, _)
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="lion_check"
                />
              </label>
            )}

            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, fontWeight: 600 }}>
              Mot de passe
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />
            </label>

            <button
              type="submit"
              disabled={submitting}
              style={{
                height: 48,
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                border: "none",
                borderRadius: "var(--radius-button)",
                fontWeight: 700,
                fontSize: 15,
                marginTop: 8,
              }}
            >
              {submitting ? "Chargement…" : authMode === "login" ? "Se connecter" : "Créer mon compte"}
            </button>
          </form>
        </main>
      </>
    );
  }

  const displayName = user.username || user.name || "Joueur";

  return (
    <>
      <NavBar session={user} />
      <main className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ height: 140, background: "linear-gradient(135deg, var(--color-bg-mid), var(--color-bg-deep))" }} />

        <div style={{ padding: "0 24px 24px" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div
                style={{
                  width: 80,
                  height: 80,
                  marginTop: -40,
                  borderRadius: "50%",
                  border: "3px solid var(--color-gold)",
                  background: "var(--color-surface-raised)",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 34,
                  fontWeight: 700,
                }}
              >
                {user.image && user.image.length <= 4 ? user.image : displayName[0]?.toUpperCase()}
              </div>
              <div>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{displayName}</h1>
                <small style={{ color: "var(--color-ink-muted)" }}>{user.email}</small>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                style={{
                  padding: "8px 14px",
                  borderRadius: "var(--radius-button)",
                  border: "1px solid var(--color-line)",
                  background: "transparent",
                  fontWeight: 600,
                }}
              >
                Modifier le profil
              </button>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                style={{
                  padding: "8px 14px",
                  borderRadius: "var(--radius-button)",
                  border: "1px solid var(--color-red)",
                  color: "var(--color-red)",
                  background: "transparent",
                  fontWeight: 600,
                }}
              >
                Déconnexion
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16, marginBottom: 32 }}>
            <StatCard icon="🎮" label="Parties jouées" value={stats?.matchesPlayed ?? 0} />
            <StatCard icon="🏆" label="Parties gagnées" value={stats?.matchesWon ?? 0} />
            <StatCard icon="📈" label="Taux de victoire" value={`${Math.round((stats?.winRate ?? 0) * 100)}%`} />
            <StatCard icon="⚡" label="Meilleur combo" value={stats?.bestCombo ?? 0} />
            <StatCard icon="⭐" label="Points" value={stats?.points ?? 0} />
          </div>

          <div style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h2)", margin: 0 }}>Demandes d&apos;amis</h2>
              <a href="/friends">Voir les amis</a>
            </div>
            {pendingReceived.length === 0 ? (
              <div style={{ color: "var(--color-ink-muted)" }}>Aucune demande reçue.</div>
            ) : pendingReceived.map((request) => (
              <div key={request.friendshipId} style={{ display: "flex", gap: 8, alignItems: "center", padding: "8px 0" }}>
                <span style={{ flex: 1 }}>{request.username || request.name}</span>
                <button type="button" onClick={() => respondFriend(request.friendshipId, "accept")}>Accepter</button>
                <button type="button" onClick={() => respondFriend(request.friendshipId, "decline")}>Refuser</button>
              </div>
            ))}
          </div>

          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h2)", margin: "0 0 12px" }}>Succès</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, marginBottom: 32 }}>
            {achievements.unlocked.map((a) => (
              <AchievementBadge key={a.code} achievement={a} unlocked />
            ))}
            {achievements.locked.map((a) => (
              <AchievementBadge key={a.code} achievement={a} unlocked={false} />
            ))}
          </div>

          <h2 style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h2)", margin: "0 0 12px" }}>Historique récent</h2>
          {history.length === 0 ? (
            <div style={{ textAlign: "center", padding: 24, background: "var(--color-surface-raised)", borderRadius: "var(--radius-panel)" }}>
              <p style={{ color: "var(--color-ink-muted)", marginTop: 0 }}>Aucune partie pour l&apos;instant</p>
              <a href="/lobby" className="button primary" style={{ minHeight: 44 }}>
                Jouer maintenant
              </a>
            </div>
          ) : (
            <div>
              {history.map((h) => (
                <div
                  key={h.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 0",
                    borderBottom: "1px solid var(--color-line)",
                    fontSize: 14,
                  }}
                >
                  <span>
                    {h.won ? "🏆" : "💔"} Table {h.roomCode} contre {(h.opponentNames || []).join(", ") || "Adversaires"}
                  </span>
                  <strong style={{ color: h.won ? "#16a34a" : "var(--color-red)" }}>
                    {h.won ? "Gagné" : "Perdu"}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {editOpen && (
        <div
          onClick={() => setEditOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.5)", display: "grid", placeItems: "center", padding: 16 }}
        >
          <section
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 400, width: "100%", background: "var(--color-surface)", padding: 24, borderRadius: "var(--radius-panel)" }}
          >
            <h3 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>Modifier le profil</h3>
            {editError && (
              <div style={{ borderLeft: "3px solid var(--color-red)", background: "rgba(171,62,55,.15)", padding: 8, fontSize: 13, marginBottom: 12 }}>
                {editError}
              </div>
            )}
            <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label style={{ fontSize: 14, fontWeight: 600 }}>
                Avatar
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 8 }}>
                  {AVATAR_PRESETS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setEditImage(av)}
                      style={{
                        height: 44,
                        fontSize: 22,
                        borderRadius: "var(--radius-button)",
                        background: editImage === av ? "var(--color-gold)" : "var(--color-surface-raised)",
                        border: "1px solid var(--color-line)",
                      }}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14, fontWeight: 600 }}>
                Nom d&apos;utilisateur
                <input
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
                  required
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                <button type="button" onClick={() => setEditOpen(false)} style={{ padding: "8px 14px", borderRadius: "var(--radius-button)", border: "1px solid var(--color-line)", background: "transparent" }}>
                  Annuler
                </button>
                <button type="submit" style={{ padding: "8px 16px", borderRadius: "var(--radius-button)", border: "none", background: "var(--color-gold)", color: "var(--color-bg-deep)", fontWeight: 700 }}>
                  Enregistrer
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
