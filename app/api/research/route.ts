import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TavilyResult = { title?: string; url?: string; content?: string; score?: number; published_date?: string; raw_content?: string | null };

export async function POST(request: NextRequest) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return NextResponse.json({ error: "Tavily is not configured. Add TAVILY_API_KEY to .env.local and your deployment environment." }, { status: 503 });

  let body: { query?: string; location?: string; roles?: string[]; depth?: "basic" | "advanced" };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const query = String(body.query || "").trim();
  if (query.length < 8) return NextResponse.json({ error: "Enter a more specific research brief (at least 8 characters)." }, { status: 400 });
  if (query.length > 700) return NextResponse.json({ error: "Research brief is too long (700 character maximum)." }, { status: 400 });

  const location = String(body.location || "").trim();
  const roles = Array.isArray(body.roles) ? body.roles.slice(0, 6).join(", ") : "";
  const searches = [
    query + (location ? " " + location : "") + (roles ? " " + roles : "") + " people organisations official websites",
    query + (location ? " " + location : "") + " previous events sponsors judges speakers mentors",
    query + (location ? " " + location : "") + " university research groups academics companies professional contact"
  ];

  try {
    const responses = await Promise.all(searches.map(async q => {
      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({ query: q, search_depth: body.depth === "advanced" ? "advanced" : "basic", max_results: 8, include_answer: false, include_raw_content: false, include_favicon: true }),
        cache: "no-store"
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(response.status === 401 ? "Tavily rejected the API key. Check TAVILY_API_KEY." : response.status === 429 ? "Tavily rate limit or credit limit reached. Try again later." : "Tavily search failed (" + response.status + "): " + detail.slice(0, 180));
      }
      return response.json() as Promise<{ results?: TavilyResult[]; response_time?: number }>;
    }));
    const seen = new Set<string>();
    const results = responses.flatMap(r => r.results || []).filter(item => {
      if (!item.url) return false;
      try {
        const url = new URL(item.url);
        if (!["http:", "https:"].includes(url.protocol)) return false;
        const canonical = url.hostname.replace(/^www\./, "") + url.pathname.replace(/\/$/, "");
        if (seen.has(canonical)) return false;
        seen.add(canonical); return true;
      } catch { return false; }
    }).sort((a,b) => (b.score || 0) - (a.score || 0)).slice(0, 24).map(item => ({
      title: item.title || item.url, url: item.url, excerpt: item.content || "", score: item.score ?? null, publishedDate: item.published_date || null,
      domain: (() => { try { return new URL(item.url!).hostname.replace(/^www\./, ""); } catch { return ""; } })()
    }));
    return NextResponse.json({ query, results, searchedAt: new Date().toISOString(), searchCount: searches.length, resultCount: results.length });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Research search failed." }, { status: 502 });
  }
}
