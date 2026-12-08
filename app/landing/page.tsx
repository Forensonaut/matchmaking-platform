"use client";

import Link from "next/link";
import { useState } from "react";

const steps = [
  { title: "Describe your event", label: "01 / Brief", icon: "01", text: "Tell Matchwork your audience, themes, location and what you need from a partner.", preview: "AI & technology hackathon", detail: "Manchester · University students", rows: [["Audience", "Student developers"], ["Partner role", "Sponsor"], ["Goal", "Funding & technical support"]] },
  { title: "Discover relevant prospects", label: "02 / Discover", icon: "02", text: "Search the live public web and review source-backed professional leads. No fixed directory.", preview: "Find a potential sponsor", detail: "Illustrative research result", rows: [["Example organisation", "Potential sponsorship fit"], ["Evidence", "Previous event involvement"], ["Next step", "Review original sources"]] },
  { title: "Move relationships forward", label: "03 / Pipeline", icon: "03", text: "Save promising leads, prepare an introduction and track the next step in your partnership pipeline.", preview: "Your partnership pipeline", detail: "Illustrative workspace", rows: [["Shortlisted", "Review prospect"], ["Contacted", "Awaiting response"], ["Confirmed", "Record agreement"]] }
];

const roles = [
  ["01", "Sponsors", "Find potential funding, in-kind support and relevant partnership contacts."],
  ["02", "Mentors & judges", "Discover people with relevant expertise and previous event involvement."],
  ["03", "Speakers & collaborators", "Identify professionals who could contribute knowledge, connections or strategic support."]
];

export default function LandingPage() {
  const [active, setActive] = useState(1);
  const step = steps[active];
  return <main className="mw-launch">
    <a className="mw-skip" href="#main-content">Skip to content</a>
    <nav className="mw-nav" aria-label="Main navigation">
      <Link href="/" className="mw-brand"><span className="mw-logo">m<span>.</span></span><span>matchwork<span className="mw-brand-dot">.</span></span></Link>
      <div className="mw-navlinks"><a href="#how-it-works">How it works</a><a href="#use-cases">Use cases</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a></div>
      <Link className="mw-btn mw-btn-primary" href="/dashboard">Open workspace <span aria-hidden="true">↗</span></Link>
    </nav>
    <section id="main-content" className="mw-hero">
      <div className="mw-hero-copy">
        <div className="mw-eyebrow"><span className="mw-status-dot"/> Early access · Partnership discovery</div>
        <h1>Find the right<br/>partners.<br/><em>Make it happen.</em></h1>
        <p>Discover potential sponsors, mentors, judges and speakers for your next event. Research with evidence, build a shortlist and keep every introduction moving.</p>
        <div className="mw-actions"><Link className="mw-btn mw-btn-primary mw-btn-big" href="/dashboard">Start researching <span aria-hidden="true">↗</span></Link><a className="mw-btn mw-btn-secondary mw-btn-big" href="#how-it-works">See how it works <span aria-hidden="true">↓</span></a></div>
        <div className="mw-trust"><span>✓ Live web research</span><span>✓ Source links</span><span>✓ Private workspace</span></div>
      </div>
      <div className="mw-hero-art">
        <div className="mw-orbit mw-orbit-one"/><div className="mw-orbit mw-orbit-two"/><div className="mw-orbit mw-orbit-three"/>
        <div className="mw-preview">
          <div className="mw-preview-top"><span className="mw-window-dots"><i/><i/><i/></span><span>WORKSPACE / DISCOVERY</span><span className="mw-sample">Example</span></div>
          <div className="mw-preview-body">
            <div className="mw-preview-kicker">PARTNERSHIP INTELLIGENCE <span>✳</span></div>
            <h2>{step.preview}</h2><p>{step.detail}</p>
            <div className="mw-preview-rows" key={active}>{step.rows.map(([title,description],i)=><div className="mw-preview-row" key={title}><span className={"mw-row-icon mw-row-"+i}>{i===0?"↗":i===1?"◎":"✓"}</span><div><strong>{title}</strong><small>{description}</small></div><span className="mw-row-check" aria-hidden="true">→</span></div>)}</div>
            <div className="mw-preview-foot"><span className="mw-status-dot"/> Illustrative preview · not live results</div>
          </div>
          <div className="mw-preview-tabs" aria-label="Preview workflow">{steps.map((s,i)=><button key={s.label} type="button" aria-pressed={active===i} onClick={()=>setActive(i)}>{s.label}</button>)}</div>
        </div>
        <div className="mw-float"><span>↗</span><div><strong>From research to action</strong><small>One connected workflow</small></div></div>
      </div>
    </section>
    <div className="mw-audience"><span>BUILT FOR EVENT TEAMS</span><div>Hackathons <i/> University societies <i/> Conferences <i/> Communities</div></div>
    <section className="mw-section" id="how-it-works">
      <div className="mw-section-head"><span className="mw-overline">THE WORKFLOW</span><h2>Less searching.<br/><em>More connecting.</em></h2><p>From the first brief to a potential partnership, keep the context and next steps together.</p></div>
      <div className="mw-three">{steps.map(s=><article className="mw-feature" key={s.title}><span className="mw-feature-number">{s.icon}</span><h3>{s.title}</h3><p>{s.text}</p></article>)}</div>
    </section>
    <section className="mw-section mw-use" id="use-cases"><div className="mw-section-head"><span className="mw-overline">MADE FOR YOUR NEXT EVENT</span><h2>Different roles.<br/><em>One workspace.</em></h2><p>Start with the partnership you need, rather than an endless list of contacts.</p></div><div className="mw-three">{roles.map(([n,title,desc])=><article className="mw-feature" key={title}><span className="mw-feature-number">{n}</span><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
    <section className="mw-section mw-pricing" id="pricing"><div className="mw-section-head"><span className="mw-overline">SIMPLE PLANS</span><h2>Start free.<br/><em>Scale when ready.</em></h2></div><div className="mw-three"><article className="mw-feature"><span className="mw-overline">FREE</span><h3>£0 / month</h3><p>5 research attempts, 25 saved prospects and a private pipeline.</p><Link href="/dashboard" className="mw-btn mw-btn-secondary">Get started ↗</Link></article><article className="mw-feature mw-pricing-premium"><span className="mw-overline">PREMIUM</span><h3>3 months free</h3><p>Then £5/month. 30 research attempts, unlimited saved prospects and CSV export. Billing availability depends on configuration.</p><Link href="/dashboard" className="mw-btn mw-btn-primary">Explore Premium ↗</Link></article></div></section>
    <section className="mw-section mw-faq" id="faq"><div className="mw-section-head"><span className="mw-overline">GOOD TO KNOW</span><h2>Frequently asked<br/><em>questions.</em></h2></div><div>{[
      ["Is Matchwork free to try?", "Yes. The early-access workspace includes a limited live research allowance. Premium offers three months free for eligible new subscribers, then £5/month when billing is enabled."],
      ["Are recommendations guaranteed partnerships?", "No. Matchwork provides research leads and source links. Relevance scores are estimates of alignment, not predictions of acceptance. Always review the original sources before reaching out."],
      ["Does Matchwork contact anyone for me?", "No. You can prepare introductions and copy them manually. You decide who to contact and when."],
      ["Can I search outside the UK?", "Yes. Research uses public web sources worldwide. Specify a location when it matters to your event."]
    ].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
    <section className="mw-final"><div><span className="mw-overline">YOUR NEXT EVENT STARTS HERE</span><h2>Make the right<br/>introduction.</h2><p>Start with an event brief. Build a shortlist worth pursuing.</p></div><Link className="mw-btn mw-btn-light mw-btn-big" href="/dashboard">Open your workspace ↗</Link></section>
    <footer className="mw-footer"><Link href="/" className="mw-brand"><span className="mw-logo">m<span>.</span></span><span>matchwork<span className="mw-brand-dot">.</span></span></Link><span>Early access · No automatic outreach</span><Link href="/privacy">Privacy</Link><span>© {new Date().getFullYear()} Matchwork</span></footer>
  </main>;
}
