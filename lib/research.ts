export type PartnershipSource = {
  url: string;
  verified_information: string[];
};

export type PartnershipCandidate = {
  entity_type?: "person" | "organisation";
  full_name: string;
  job_title: string | null;
  company: string | null;
  location: { city: string | null; country: string | null };
  professional_summary: string | null;
  expertise: string[];
  recommended_role: string | null;
  previous_engagements: {
    event_name: string | null;
    role: string | null;
    date: string | null;
    source_url: string | null;
  }[];
  matching: {
    relevance_score: number;
    matched_requirements: string[];
    unmatched_requirements: string[];
    reason_for_recommendation: string | null;
    potential_mutual_benefits: string[];
    potential_barriers: string[];
  };
  contact: {
    linkedin_url: string | null;
    professional_email: string | null;
    website_url: string | null;
  };
  verification: {
    confidence: "high" | "medium" | "low";
    current_employment_verified: boolean;
    sources: PartnershipSource[];
  };
};

export type PartnershipResearchResponse = {
  status: "success" | "partial" | "no_results" | "search_unavailable";
  total_candidates: number;
  candidates: PartnershipCandidate[];
  limitations: string[];
};

type WebCitation = { url: string; title: string; content: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return null;
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function normalizeResearchResponse(
  value: unknown,
  citations: WebCitation[]
): PartnershipResearchResponse {
  if (!isRecord(value) || !Array.isArray(value.candidates) || !Array.isArray(value.limitations)) {
    throw new Error("OpenRouter returned an invalid partnership-research response.");
  }

  const status = value.status;
  if (!["success", "partial", "no_results", "search_unavailable"].includes(String(status))) {
    throw new Error("OpenRouter returned an invalid research status.");
  }

  const citedPages = new Map<string, WebCitation>();
  for (const citation of citations) {
    const key = canonicalUrl(citation.url);
    if (key) citedPages.set(key, citation);
  }

  const candidates = value.candidates.flatMap((item): PartnershipCandidate[] => {
    if (!isRecord(item) || !isRecord(item.location) || !isRecord(item.matching) ||
        !isRecord(item.contact) || !isRecord(item.verification)) return [];

    const location = item.location;
    const matching = item.matching;
    const contact = item.contact;
    const verification = item.verification;
    const citedSources = (Array.isArray(verification.sources) ? verification.sources : [])
      .filter(isRecord)
      .flatMap((source): PartnershipSource[] => {
        const key = canonicalUrl(source.url);
        const citation = key ? citedPages.get(key) : undefined;
        if (!citation) return [];
        return [{ url: citation.url, verified_information: citation.content.trim() ? [citation.content.trim().slice(0, 750)] : [] }];
      });

    const score = matching.relevance_score;
    if (typeof item.full_name !== "string" || !item.full_name.trim() ||
        !Number.isInteger(score) || Number(score) < 0 || Number(score) > 100 ||
        citedSources.length === 0) return [];
    const name = item.full_name.trim().toLowerCase();
    const nameIsCited = citedSources.some(source => {
      const citation = citedPages.get(canonicalUrl(source.url) || "");
      return citation && `${citation.title} ${citation.content}`.toLowerCase().includes(name);
    });
    if (!nameIsCited) return [];

    const validContactUrl = (key: string) => {
      const url = contact[key];
      const normalized = canonicalUrl(url);
      return normalized && citedPages.has(normalized) && typeof url === "string" ? url : null;
    };
    const email = contact.professional_email;
    const candidateCitations = citations.filter(citation => `${citation.title} ${citation.content}`.toLowerCase().includes(name));
    const citedText = candidateCitations.map(citation => citation.content).join("\n").toLowerCase();
    const verifiedEmail = typeof email === "string" &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      citedText.includes(email.toLowerCase()) ? email : null;
    const currentEmploymentVerified = verification.current_employment_verified === true &&
      citedSources.some(source => {
        const citation = citedPages.get(canonicalUrl(source.url) || "");
        const content = `${citation?.title || ""} ${citation?.content || ""}`.toLowerCase();
        const title = typeof item.job_title === "string" ? item.job_title.toLowerCase() : "";
        const company = typeof item.company === "string" ? item.company.toLowerCase() : "";
        return Boolean(title && company && content.includes(name) && content.includes(title) && content.includes(company));
      });

    const previousEngagements = (Array.isArray(item.previous_engagements) ? item.previous_engagements : [])
      .filter(isRecord)
      .flatMap((engagement) => {
        const citation = citedPages.get(canonicalUrl(engagement.source_url) || "");
        const eventName = nullableText(engagement.event_name);
        if (!citation || !eventName) return [];
        const sourceText = `${citation.title} ${citation.content}`.toLowerCase();
        if (!sourceText.includes(eventName.toLowerCase())) return [];
        const role = nullableText(engagement.role);
        const date = nullableText(engagement.date);
        return [{
          event_name: eventName,
          role: role && sourceText.includes(role.toLowerCase()) ? role : null,
          date: date && sourceText.includes(date.toLowerCase()) ? date : null,
          source_url: citation.url
        }];
      });

    return [{
      entity_type: item.entity_type === "organisation" ? "organisation" : "person",
      full_name: item.full_name.trim(),
      job_title: item.entity_type === "organisation" ? null : nullableText(item.job_title),
      company: nullableText(item.company),
      location: {
        city: nullableText(location.city),
        country: nullableText(location.country)
      },
      professional_summary: nullableText(item.professional_summary),
      expertise: strings(item.expertise),
      recommended_role: nullableText(item.recommended_role),
      previous_engagements: previousEngagements,
      matching: {
        relevance_score: Number(score),
        matched_requirements: strings(matching.matched_requirements),
        unmatched_requirements: strings(matching.unmatched_requirements),
        reason_for_recommendation: nullableText(matching.reason_for_recommendation),
        potential_mutual_benefits: strings(matching.potential_mutual_benefits),
        potential_barriers: strings(matching.potential_barriers)
      },
      contact: {
        linkedin_url: validContactUrl("linkedin_url"),
        professional_email: verifiedEmail,
        website_url: validContactUrl("website_url")
      },
      verification: {
        confidence: verification.confidence === "high" || verification.confidence === "medium"
          ? verification.confidence : "low",
        current_employment_verified: item.entity_type !== "organisation" && currentEmploymentVerified,
        sources: citedSources
      }
    }];
  });

  candidates.sort((first, second) =>
    second.matching.relevance_score - first.matching.relevance_score
  );
  const seen = new Set<string>();
  const uniqueCandidates = candidates.filter(candidate => {
    const key = `${candidate.full_name.trim().toLowerCase()}|${(candidate.company || "").trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const limitations = strings(value.limitations);
  if (candidates.length === 0 && citedPages.size === 0) {
    limitations.push("OpenRouter did not include web-search citation metadata. Candidates were withheld to avoid unsupported identities; retry, and check model or web-search availability if this continues.");
    return { status: "search_unavailable", total_candidates: 0, candidates, limitations };
  }
  return {
    status: uniqueCandidates.length
      ? (status === "partial" ? "partial" : "success")
      : status === "search_unavailable" ? "search_unavailable" : "no_results",
    total_candidates: uniqueCandidates.length,
    candidates: uniqueCandidates,
    limitations
  };
}
