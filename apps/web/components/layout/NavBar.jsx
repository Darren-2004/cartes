"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavBar({ session: initialSession = null, guest = false }) {
  const path = usePathname();
  const [user, setUser] = useState(initialSession);

  useEffect(() => {
    if (initialSession) {
      setUser(initialSession);
      return;
    }
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, [initialSession]);

  const links = [
    ["Jouer", "/lobby"],
    ["Solo", "/solo"],
    ["Amis", "/friends"],
    ["Profil", "/profile"],
  ];

  const displayName = user?.username || user?.name || "U";

  return (
    <>
      <header className="nav">
        <Link className="brand" href="/">
          CHECK
        </Link>
        <nav className="navlinks">
          {links.map(([label, href]) => (
            <Link key={href} className={path === href ? "active" : ""} href={href}>
              {label}
            </Link>
          ))}
        </nav>
        {user ? (
          <Link href="/profile" title={displayName}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                display: "grid",
                placeItems: "center",
                fontWeight: 700,
                fontSize: 16,
              }}
            >
              {user.image && user.image.length <= 4 ? user.image : displayName[0]?.toUpperCase() || "U"}
            </span>
          </Link>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {guest && <span style={{ fontSize: 11, color: "var(--color-ink-muted)" }}>Invité</span>}
            <Link
              href="/profile"
              style={{
                background: "var(--color-gold)",
                color: "var(--color-bg-deep)",
                fontSize: 14,
                fontWeight: 600,
                padding: "8px 16px",
                borderRadius: "var(--radius-button)",
              }}
            >
              Se connecter
            </Link>
          </div>
        )}
      </header>
      <nav className="mobile-nav">
        {links.map(([label, href]) => {
          const icon = { Jouer: "♠", Solo: "▶", Amis: "♥", Profil: "●" }[label];
          return (
            <Link className={path === href ? "active" : ""} key={href} href={href}>
              <span style={{ fontSize: 22 }}>{icon}</span>
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
