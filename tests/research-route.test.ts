import { strict as assert } from "node:assert";
import { test } from "node:test";
import { normalizeResearchResponse } from "../lib/research";

const candidate = (full_name: string, relevance_score: number) => ({
  full_name,
  job_title: "Partnerships Director",
  company: "Example Foundation",
  location: { city: "London", country: "United Kingdom" },
  professional_summary: "Leads community partnerships.",
  expertise: ["Partnerships"],
  recommended_role: "Speaker",
  previous_engagements: [{
    event_name: "Example Summit",
    role: "Speaker",
    date: "2025-05-01",
    source_url: "https://example.org/events"
  }],
  matching: {
    relevance_score,
    matched_requirements: ["Partnerships"],
    unmatched_requirements: [],
    reason_for_recommendation: "Relevant experience.",
    potential_mutual_benefits: [],
    potential_barriers: []
  },
  contact: {
    linkedin_url: "https://linkedin.com/in/example",
    professional_email: "person@example.org",
    website_url: "https://example.org"
  },
  verification: {
    confidence: "high",
    current_employment_verified: true,
    sources: [{
      url: "https://example.org/about",
      verified_information: ["Current Partnerships Director at Example Foundation."]
    }]
  }
});

test("research only returns citation-backed candidates, ranks them, and preserves the schema", () => {
  const uncited = candidate("Uncited candidate", 99);
  uncited.verification.sources[0].url = "https://uncited.example.net/profile";
  const response = normalizeResearchResponse({
    status: "success",
    total_candidates: 3,
    candidates: [
      candidate("Lower relevance", 48),
      uncited,
      candidate("Higher relevance", 85)
    ],
    limitations: []
  }, [
    { url: "https://example.org/about", title: "", content: "Higher relevance and Lower relevance are current Partnerships Directors at Example Foundation. person@example.org" },
    { url: "https://example.org/events", title: "", content: "Example Summit featured the candidate as a Speaker on 2025-05-01." },
    { url: "https://example.org", title: "", content: "Official professional website." }
  ]);

  assert.equal(response.status, "success");
  assert.equal(response.total_candidates, 2);
  assert.deepEqual(response.candidates.map(item => item.full_name), ["Higher relevance", "Lower relevance"]);
  assert.equal(response.candidates[0].contact.professional_email, "person@example.org");
  assert.equal(response.candidates[0].verification.current_employment_verified, true);
  assert.equal(response.candidates[0].previous_engagements[0].source_url, "https://example.org/events");
});

test("research removes unreferenced contacts and downgrades unsupported employment verification", () => {
  const result = normalizeResearchResponse({
    status: "success",
    total_candidates: 1,
    candidates: [candidate("Jane Example", 72)],
    limitations: []
  }, [{ url: "https://example.org/about", title: "", content: "Jane Example has a public biography without contact or employment details." }]);

  assert.equal(result.candidates[0].contact.linkedin_url, null);
  assert.equal(result.candidates[0].contact.professional_email, null);
  assert.equal(result.candidates[0].contact.website_url, null);
  assert.equal(result.candidates[0].verification.current_employment_verified, false);
  assert.deepEqual(result.candidates[0].previous_engagements, []);
});

test("research omits names not present in the cited source content", () => {
  const result = normalizeResearchResponse({
    status: "success",
    total_candidates: 1,
    candidates: [candidate("Invented Name", 72)],
    limitations: []
  }, [{ url: "https://example.org/about", title: "Example Foundation", content: "A public organization profile." }]);

  assert.equal(result.status, "no_results");
  assert.equal(result.total_candidates, 0);
  assert.deepEqual(result.candidates, []);
});

test("missing web citations produce an unavailable response without placeholder candidates", () => {
  const result = normalizeResearchResponse({
    status: "success",
    total_candidates: 0,
    candidates: [],
    limitations: []
  }, []);

  assert.equal(result.status, "search_unavailable");
  assert.equal(result.total_candidates, 0);
  assert.deepEqual(result.candidates, []);
  assert.match(result.limitations[0], /citation metadata/i);
});

test("organisation candidates retain their entity type without an invented employment claim",()=>{
  const org={...candidate("Example Foundation",83),entity_type:"organisation",job_title:"Director",company:"Example Foundation"};
  const result=normalizeResearchResponse({status:"success",total_candidates:1,candidates:[org],limitations:[]},[{url:"https://example.org/about",title:"Example Foundation",content:"Example Foundation sponsored the Example Summit."}]);
  assert.equal(result.total_candidates,1);
  assert.equal(result.candidates[0].entity_type,"organisation");
  assert.equal(result.candidates[0].job_title,null);
  assert.equal(result.candidates[0].verification.current_employment_verified,false);
});
