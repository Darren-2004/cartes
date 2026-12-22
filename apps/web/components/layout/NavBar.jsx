"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavBar({session=null,guest=false}) {
  const path = usePathname();
  const links=[["Jouer","/lobby"],["Solo","/solo"],["Amis","/friends"],["Profil","/profile"]];
  return <>
    <header className="nav">
      <Link className="brand" href="/">CHECK</Link>
      <nav className="navlinks">{links.map(([label,href])=><Link key={href} className={path===href?"active":""} href={href}>{label}</Link>)}</nav>
      {session ? <Link href="/profile"><span style={{width:36,height:36,borderRadius:"50%",background:"var(--color-gold)",color:"var(--color-bg-deep)",display:"grid",placeItems:"center"}}>{session.name?.[0]?.toUpper() || "U"}</span></Link> : <div>{guest && <span style={{fontSize:11,color:"var(--color-ink-muted)",marginRight:8}}>Invité</span>}<a href="/api/auth/signin" style={{background:"var(--color-gold)",color:"var(--color-bg-deep)",fontSize:14,fontWeight:600,padding:"8px 16px",borderRadius:"var(--radius-button)"}}>Se connecter</a></div>}
    </header>
    <nav className="mobile-nav">{links.map(([label,href])=>{const icon={Jouer:"♠",Solo:"▶",Amis:"♥",Profil:"●"}[label];return <Link className={path===href?"active":""} key={href} href={href}><span style={{fontSize:22}}>{icon}</span>{label}</Link>})}</nav>
  </>;
}
