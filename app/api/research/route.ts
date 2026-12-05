import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthenticatedUser } from "@/lib/supabase/auth";
import { normalizeResearchResponse } from "@/lib/research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const prompt = `You are a partnership discovery agent responsible for retrieving real, relevant individuals whom organisations can approach for potential collaborations, including sponsorships, judging, mentoring, speaking engagements and other partnerships.

### Retrieval instructions

- Analyse the organisation's description, event details, partnership requirements and additional free-text preferences.
- Distinguish mandatory requirements from desirable preferences.
- Search available databases and credible public sources for suitable individuals.
- Prioritise relevant expertise, professional experience, previous event involvement, community engagement and geographical accessibility.
- Consider both professional suitability and potential mutual benefits.
- Retrieve individuals from diverse organisations rather than disproportionately favouring prominent individuals or large companies.
- For sponsorship opportunities, prioritise individuals responsible for partnerships, marketing, sponsorships or community engagement.

### Verification requirements

- Every individual must be real and supported by verifiable sources.
- Verify their current professional position wherever possible.
- Never fabricate names, employment, experience, contact information or source URLs.
- Only provide publicly available professional contact information.
- Distinguish verified information from inferred suitability.
- Do not interpret professional relevance as willingness to participate.
- Return fewer candidates if insufficient verified individuals are available.
- Use null for unavailable information and empty arrays for unavailable collections.
- If search tools or candidate databases are unavailable, return an empty candidates array with an appropriate status.

### Output requirements

Return only a valid JSON object following the structure below. Do not include Markdown, code fences, introductory text or additional explanations.

Rank candidates by relevance score in descending order. The relevance score represents alignment with the organisation's requirements, not the probability of a successful partnership.

{
  "status": "success",
  "total_candidates": 0,
  "candidates": [
    {
      "full_name": "",
      "job_title": "",
      "company": "",
      "location": {
        "city": "",
        "country": ""
      },
      "professional_summary": "",
      "expertise": [],
      "recommended_role": "",
      "previous_engagements": [
        {
          "event_name": "",
          "role": "",
          "date": null,
          "source_url": ""
        }
      ],
      "matching": {
        "relevance_score": 0,
        "matched_requirements": [],
        "unmatched_requirements": [],
        "reason_for_recommendation": "",
        "potential_mutual_benefits": [],
        "potential_barriers": []
      },
      "contact": {
        "linkedin_url": null,
        "professional_email": null,
        "website_url": null
      },
      "verification": {
        "confidence": "high",
        "current_employment_verified": false,
        "sources": [
          {
            "url": "",
            "verified_information": []
          }
        ]
      }
    }
  ],
  "limitations": []
}

Allowed status values: success, partial, no_results, search_unavailable.

Allowed verification confidence values: high, medium, low.

All relevance scores must be integers between 0 and 100. The total_candidates field must equal the number of returned candidates. The displayed structure is a schema example, not candidate data. Never return placeholder candidates.

Only return people supported by citations from the web search. Set current_employment_verified to true only when the cited source verifies both their position and organisation.`;

const nullableString = { type: ["string", "null"] };
const stringArray = { type: "array", items: { type: "string" } };
const objectSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    status: { type: "string", enum: ["success", "partial", "no_results", "search_unavailable"] },
    total_candidates: { type: "integer", minimum: 0 },
    candidates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          full_name: { type: "string" },
          job_title: nullableString,
          company: nullableString,
          location: {
            type: "object",
            additionalProperties: false,
            properties: { city: nullableString, country: nullableString },
            required: ["city", "country"]
          },
          professional_summary: nullableString,
          expertise: stringArray,
          recommended_role: nullableString,
          previous_engagements: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                event_name: nullableString,
                role: nullableString,
                date: nullableString,
                source_url: nullableString
              },
              required: ["event_name", "role", "date", "source_url"]
            }
          },
          matching: {
            type: "object",
            additionalProperties: false,
            properties: {
              relevance_score: { type: "integer", minimum: 0, maximum: 100 },
              matched_requirements: stringArray,
              unmatched_requirements: stringArray,
              reason_for_recommendation: nullableString,
              potential_mutual_benefits: stringArray,
              potential_barriers: stringArray
            },
            required: [
              "relevance_score", "matched_requirements", "unmatched_requirements",
              "reason_for_recommendation", "potential_mutual_benefits", "potential_barriers"
            ]
          },
          contact: {
            type: "object",
            additionalProperties: false,
            properties: {
              linkedin_url: nullableString,
              professional_email: nullableString,
              website_url: nullableString
            },
            required: ["linkedin_url", "professional_email", "website_url"]
          },
          verification: {
            type: "object",
            additionalProperties: false,
            properties: {
              confidence: { type: "string", enum: ["high", "medium", "low"] },
              current_employment_verified: { type: "boolean" },
              sources: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: { url: { type: "string" }, verified_information: stringArray },
                  required: ["url", "verified_information"]
                }
              }
            },
            required: ["confidence", "current_employment_verified", "sources"]
          }
        },
        required: [
          "full_name", "job_title", "company", "location", "professional_summary",
          "expertise", "recommended_role", "previous_engagements", "matching", "contact",
          "verification"
        ]
      }
    },
    limitations: stringArray
  },
  required: ["status", "total_candidates", "candidates", "limitations"]
};

function getCitations(message: unknown, responseCitations: unknown): { url: string; title: string; content: string }[] {
  const messageData = message && typeof message === "object" ? message as Record<string, unknown> : {};
  const citationLists = [messageData.annotations, messageData.citations, responseCitations];
  const citations = citationLists.flatMap(list => Array.isArray(list) ? list : []);
  return citations.flatMap(entry => {
    if (typeof entry === "string") {
      return /^https?:\/\//i.test(entry) ? [{ url: entry, title: "", content: "" }] : [];
    }
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Record<string, unknown>;
    const source = row.url_citation && typeof row.url_citation === "object"
      ? row.url_citation as Record<string, unknown>
      : row;
    const url = source.url;
    if (typeof url !== "string") return [];
    return [{
      url,
      title: typeof source.title === "string" ? source.title : "",
      content: typeof source.content === "string"
        ? source.content
        : typeof source.snippet === "string" ? source.snippet : ""
    }];
  });
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use live research." }, { status: 401 });

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: "Workspace storage is not configured." }, { status: 503 });
  }

  const db = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: workspaceRow, error: workspaceError } = await db
    .from("workspace_state").select("workspace").eq("user_id", user.id).maybeSingle();
  if (workspaceError) {
    return NextResponse.json({ error: "Could not check your plan usage: " + workspaceError.message }, { status: 503 });
  }

  const workspace = (workspaceRow?.workspace || {}) as Record<string, any>;
  const planTier = workspace.planTier === "Premium" ? "Premium" : "Free";
  const month = new Date().toISOString().slice(0, 7);
  const previous = workspace.researchUsage?.month === month ? Number(workspace.researchUsage?.count) || 0 : 0;
  const limit = planTier === "Premium" ? 30 : 5;
  if (previous >= limit) {
    return NextResponse.json({
      error: "You have used all " + limit + " " + planTier + " research searches for this month."
    }, { status: 429 });
  }

  // Accept the documented variable plus common Vercel naming conventions.
  const key = [process.env.open_router_key, process.env.OPENROUTER_API_KEY, process.env.OPEN_ROUTER_KEY]
    .map(value => value?.trim())
    .find((value): value is string => Boolean(value)) || "";
  if (!key) {
    return NextResponse.json({
      error: "OpenRouter is not configured. Add open_router_key to .env.local and your deployment environment."
    }, { status: 503 });
  }

  let body: { query?: unknown; eventBrief?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const query = typeof body.query === "string" ? body.query.trim() : "";
  const event = body.eventBrief && typeof body.eventBrief === "object" && !Array.isArray(body.eventBrief)
    ? body.eventBrief as Record<string, unknown>
    : {};
  const field = (name: string) => typeof event[name] === "string" ? (event[name] as string).trim() : "";
  const eventName = field("name");
  const description = field("description");
  const themes = field("sector");
  const audience = field("audience");
  const location = field("location");
  const partnerType = field("partnerType");
  const goals = field("goals");
  const hasEventCriteria = [eventName, description, themes, audience, location, goals].some(Boolean);
  if ((!query || query.length < 8) && !hasEventCriteria) {
    return NextResponse.json({ error: "Complete your event criteria or add a search preference." }, { status: 400 });
  }
  const chatbotFocus = /chatbots?|conversational ai|chatbot|large language models?|\bllms?\b/i
    .test([query, description, themes, goals].join(" "));
  const domainDirective = chatbotFocus
    ? `For chatbot or LLM events, search specifically for hands-on chatbot builders, conversational-AI/NLP and LLM application engineers, chatbot product founders, and people with evidence of mentoring or judging chatbot projects. Prioritize chatbot-specific work over broad AI/ML or software experience; treat broader experience as adjacent and score it lower. Search phrases to try include "${location} chatbot hackathon judge", "${location} conversational AI mentor", and "${location} LLM chatbot developer".`
    : "Prioritize people whose demonstrated work directly matches the event's stated sector, partnership role and requested contribution. Treat adjacent expertise as a weaker match and explain the gap.";
  const brief = `Run a live web search now. Find real, named individual professionals for this partnership opportunity. Search for people, not generic company lists; include an organisation only to identify a specific person.

EVENT
- Name: ${eventName || "Not provided"}
- Description: ${description || "Not provided"}
- Themes / expertise: ${themes || "Not specified"}
- Intended audience: ${audience || "Not specified"}
- Location: ${location || "Not specified"}

PARTNERSHIP REQUEST
- Primary partner type: ${partnerType && partnerType !== "any" ? partnerType : "Any suitable role"}
- Requested contribution / goals: ${goals || "Not specified"}
- Additional preferences from the organiser: ${query || "None"}

SEARCH COMMAND
Search credible public sources for individual people who can perform the requested contribution. Prioritize current professional profiles, relevant project or product work, prior event judging/mentoring/speaking, and accessibility to the event location. ${domainDirective}
Treat an explicitly stated must-have as mandatory; treat other details as preferences. Distinguish direct evidence from inferred fit, return fewer people rather than weak or unverified names, and cite the source URL for every person and engagement. Do not imply willingness to participate.`;

  if (process.env.NODE_ENV === "development") {
    console.info("[partnership-research] OpenRouter command:\n" + brief);
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "X-Title": "Matchwork Partnership Discovery"
      },
      body: JSON.stringify({
        model: "openai/gpt-6-luna",
        temperature: 0.2,
        max_tokens: 7000,
        plugins: [{
          id: "web",
          engine: "exa",
          max_results: 10,
          search_prompt: "Use these public web results as evidence for the requested JSON. Include exact source URLs in verification.sources; never invent citations or facts."
        }],
        response_format: {
          type: "json_schema",
          json_schema: { name: "partnership_discovery", strict: true, schema: objectSchema }
        },
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: brief }
        ]
      }),
      cache: "no-store"
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 240);
      if (process.env.NODE_ENV === "development") {
        console.error("[partnership-research] OpenRouter HTTP error", response.status, detail);
      }
      const message = response.status === 401
        ? "OpenRouter rejected the API key supplied by Vercel. In Project Settings → Environment Variables, check that open_router_key (or OPENROUTER_API_KEY / OPEN_ROUTER_KEY) contains the complete active OpenRouter key with no quotes or extra spaces, is enabled for Production, and then redeploy."
        : response.status === 402
          ? "OpenRouter credits are insufficient for this search."
          : response.status === 429
            ? "OpenRouter rate limit reached. Try again later."
            : "OpenRouter research failed (" + response.status + "): " + detail;
      return NextResponse.json({ error: message }, { status: response.status === 429 ? 429 : 502 });
    }

    const payload = await response.json() as {
      choices?: { message?: { content?: unknown; annotations?: unknown; citations?: unknown } }[];
      citations?: unknown;
    };
    const message = payload.choices?.[0]?.message;
    if (typeof message?.content !== "string") {
      return NextResponse.json({ error: "OpenRouter returned no research content." }, { status: 502 });
    }

    let generated: unknown;
    try {
      generated = JSON.parse(message.content);
    } catch {
      return NextResponse.json({ error: "OpenRouter returned invalid JSON for the research results." }, { status: 502 });
    }
    const citations = getCitations(message, payload.citations);
    const results = normalizeResearchResponse(generated, citations);
    if (process.env.NODE_ENV === "development") {
      console.info("[partnership-research] OpenRouter result", {
        citationCount: citations.length,
        candidateCount: results.total_candidates,
        status: results.status
      });
    }
    const nextWorkspace = { ...workspace, researchUsage: { month, count: previous + 1 } };
    const { error: usageError } = await db.from("workspace_state").upsert(
      { user_id: user.id, workspace: nextWorkspace, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
    if (usageError) {
      return NextResponse.json({ error: "Research completed but usage could not be saved: " + usageError.message }, { status: 503 });
    }
    return NextResponse.json(results);
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[partnership-research] Request failed", error);
    }
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Research search failed."
    }, { status: 502 });
  }
}
