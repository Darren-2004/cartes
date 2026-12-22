import Link from "next/link";
import NavBar from "../components/layout/NavBar";

export default function HomePage() {
  return <>
    <NavBar guest />
    <main>
      <section className="hero">
        <div><p className="eyebrow">LE JEU DE CARTES CAMEROUNAIS</p><h1>Une carte.<br/><em>Une stratégie.</em></h1><p>Affrontez trois adversaires, invitez vos amis sur une table privée, ou jouez hors ligne où que vous soyez.</p><div className="actions"><Link className="button primary" href="/lobby">Créer une partie <span style={{marginLeft:8}}>→</span></Link><Link className="button secondary" href="/solo">Mode solo hors ligne</Link></div></div>
        <div className="visual" aria-label="Cartes Check">🂮 🦁 🂱</div>
      </section>
      <section className="feature-band"><h2>Pourquoi Check ?</h2><div className="features"><article className="feature"><div>🎮</div><h3>Multijoueur en direct</h3><p>Créez une table et jouez en temps réel avec vos amis, où qu'ils soient.</p></article><article className="feature"><div>📴</div><h3>Fonctionne hors ligne</h3><p>Entraînez-vous contre l'IA même sans connexion internet.</p></article><article className="feature"><div>🦁</div><h3>Règles authentiques</h3><p>Toutes les règles du Check traditionnel camerounais, Lion compris.</p></article></div></section>
    </main>
    <footer>Check — un jeu de cartes camerounais. Fait avec 🦁 au Cameroun.</footer>
  </>;
}
