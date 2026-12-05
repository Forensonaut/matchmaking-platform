"use client";

import { useMemo, useState } from "react";
import { rankPartners, type EventBrief } from "@/lib/matching";

const initial: EventBrief = {
  name: "Manchester Tech & Innovation Summit",
  description: "A student-led event bringing together people building software, AI and technology ventures.",
  sector: "Technology, AI and entrepreneurship",
  audience: "University students, developers and startup founders",
  location: "Manchester, UK",
  partnerType: "sponsorship",
  goals: "Find sponsors who can support the event financially and contribute useful expertise."
};

const fields: { key: keyof EventBrief; label: string; hint: string; multiline?: boolean }[] = [
  { key: "name", label: "Event name", hint: "e.g. Manchester Tech Summit" },
  { key: "description", label: "What is the event about?", hint: "Describe the event and what makes it relevant.", multiline: true },
  { key: "sector", label: "Sector / themes", hint: "e.g. AI, cybersecurity, climate tech" },
  { key: "audience", label: "Who will attend?", hint: "e.g. students, founders, researchers" },
  { key: "location", label: "Location", hint: "e.g. Manchester, UK" },
  { key: "goals", label: "What would make this partnership valuable?", hint: "Describe the outcome you want.", multiline: true }
];

export default function Home() {
  const [brief, setBrief] = useState<EventBrief>(initial);
  const [saved, setSaved] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const matches = useMemo(() => rankPartners(brief), [brief]);

  function update(key: keyof EventBrief, value: string) {
    setBrief((current) => ({ ...current, [key]: value }));
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-[#e5e9e6] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173f32] font-bold text-white">M</div>
            <div><p className="font-semibold">matchmaking</p><p className="text-xs text-gray-500">Partnership intelligence</p></div>
          </div>
          <span className="rounded-full border border-[#d9e5dd] bg-[#f2f7f3] px-3 py-1 text-xs text-[#285d45]">MVP · Demo data</span>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-10">
        <section className="mb-9 max-w-3xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[.18em] text-[#4b8067]">Find the right people to build with</p>
          <h1 className="text-4xl font-semibold tracking-tight text-[#173f32] md:text-5xl">Better events start with better partnerships.</h1>
          <p className="mt-4 leading-7 text-gray-600">Describe your event. Discover potential sponsors, mentors, judges and speakers ranked by estimated fit.</p>
        </section>

        <div className="grid gap-7 lg:grid-cols-[minmax(320px,.85fr)_minmax(0,1.15fr)]">
          <section className="h-fit rounded-2xl border border-[#e4e9e5] bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Your event brief</h2>
            <p className="mb-5 mt-1 text-sm text-gray-500">The better the brief, the better the shortlist.</p>
            <div className="space-y-4">
              {fields.map((field) => (
                <label key={field.key} className="block">
                  <span className="mb-1.5 block text-sm font-medium text-gray-700">{field.label}</span>
                  {field.multiline ? (
                    <textarea rows={3} value={brief[field.key]} onChange={(e) => update(field.key, e.target.value)} placeholder={field.hint} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#5b9274]" />
                  ) : (
                    <input value={brief[field.key]} onChange={(e) => update(field.key, e.target.value)} placeholder={field.hint} className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#5b9274]" />
                  )}
                </label>
              ))}
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">Partner type</span>
                <select value={brief.partnerType} onChange={(e) => update("partnerType", e.target.value)} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm">
                  <option value="sponsorship">Sponsor</option><option value="mentors">Mentor</option><option value="judges">Judge</option><option value="speakers">Speaker</option><option value="partners">Strategic partner</option><option value="any">Any partner</option>
                </select>
              </label>
            </div>
            <div className="mt-5 rounded-xl bg-[#f4f7f4] p-4 text-xs leading-5 text-gray-600">Prototype ranking uses transparent keyword and fit signals. Profiles are illustrative; availability, contacts and willingness are not verified.</div>
          </section>

          <section>
            <div className="mb-4"><h2 className="text-xl font-semibold">Recommended matches</h2><p className="mt-1 text-sm text-gray-500">{matches.length} potential partners · ranked by estimated fit</p></div>
            <div className="space-y-4">
              {matches.map((partner, index) => (
                <article key={partner.id} className="rounded-2xl border border-[#e4e9e5] bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div><span className="text-xs text-gray-400">0{index + 1} · {partner.category}</span><h3 className="mt-1 text-lg font-semibold">{partner.name}</h3></div>
                    <div className="text-right"><p className="text-2xl font-semibold text-[#285d45]">{partner.score}</p><p className="text-[10px] uppercase tracking-wide text-gray-400">Fit score</p></div>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-gray-600">{partner.description}</p>
                  <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-gray-500">Why this match?</p>
                  <ul className="grid gap-1.5 sm:grid-cols-2">{partner.reasons.map((reason) => <li key={reason} className="text-xs text-gray-600">✓ {reason}</li>)}</ul>
                  <p className="mt-3 border-t border-gray-100 pt-3 text-[11px] text-gray-400">Illustrative demo profile. Verify the organisation and its interests before outreach.</p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button onClick={() => setSaved((current) => current.includes(partner.id) ? current.filter((id) => id !== partner.id) : [...current, partner.id])} className={`rounded-lg px-3 py-2 text-xs font-medium ${saved.includes(partner.id) ? "bg-[#173f32] text-white" : "border border-gray-200 text-gray-700"}`}>{saved.includes(partner.id) ? "✓ Saved" : "Save match"}</button>
                    <button onClick={() => setFeedback((current) => ({ ...current, [partner.id]: "Good fit" }))} className="rounded-lg border border-gray-200 px-3 py-2 text-xs">Good fit</button>
                    <button onClick={() => setFeedback((current) => ({ ...current, [partner.id]: "Not a fit" }))} className="rounded-lg border border-gray-200 px-3 py-2 text-xs">Not a fit</button>
                    {feedback[partner.id] && <span className="text-xs text-[#397457]">{feedback[partner.id]} · local demo only</span>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
        <footer className="mt-12 border-t border-gray-200 pt-5 text-xs text-gray-400">Matchmaking MVP · Illustrative profiles · Heuristic scores, not verified partner commitments.</footer>
      </div>
    </main>
  );
}
