import Link from "next/link";

export default function HomePage() {
  return <main className="landing">
    <header className="site-header"><Link className="brand" href="/"><span className="brand-mark">✿</span><span>FocusPair</span></Link><Link className="btn btn-primary" href="/login">Enter your circle →</Link></header>
    <section className="hero">
      <div><p className="eyebrow">Private accountability for friends</p><h1>Small wins feel <em>lovelier together.</em></h1><p>Share goals, keep a photo diary, grow good habits and sit in the same focus room—even when you are miles apart.</p><div className="hero-actions"><Link className="btn btn-primary" href="/login">Start your study circle</Link><Link className="btn btn-soft" href="#features">See what lives inside</Link></div></div>
      <div className="desk-preview" aria-label="FocusPair app preview"><p className="eyebrow">Rahul and Mira are focusing</p><h2>Dynamic programming · shared room</h2><div className="mini-clock"><span>2</span><span>5</span><i>:</i><span>0</span><span>0</span></div><div className="preview-note"><strong>Today I’m proud that…</strong><br/><span className="muted">I solved my first medium DP problem! 🌷</span></div><div className="preview-people"><span className="avatar">AN</span><span className="avatar">RA</span><span className="avatar">MI</span></div></div>
    </section>
    <section className="feature-band" id="features"><article className="feature"><p className="eyebrow">01 · Focus</p><h2>A clock your friends can see</h2><p className="muted">Synchronized sessions, honest presence and gentle accountability without surveillance.</p></article><article className="feature"><p className="eyebrow">02 · Remember</p><h2>A diary of what went right</h2><p className="muted">Keep photos, moods, stickers, notes and the quiet achievements that deserve remembering.</p></article><article className="feature"><p className="eyebrow">03 · Grow</p><h2>Habits without leaderboards</h2><p className="muted">Track consistency as a circle and celebrate promises kept—never rank people.</p></article></section>
  </main>;
}
