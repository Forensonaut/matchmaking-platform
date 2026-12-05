import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type SourceInput = { url: string; title?: string; score?:number; matchLevel?:string; matchedTerms?:string[]; excerpt?:string };
type Extracted = { url?: string; raw_content?: string; content?: string };
const expertiseTerms = ["cybersecurity","artificial intelligence","machine learning","privacy","digital trust","cloud","developer tools","software","research","university","hackathon","startup","entrepreneurship","sustainability","data science","robotics","engineering","fintech","healthtech","climate","open source","education","infrastructure","semiconductors","space"];
const roleTerms = ["sponsor","sponsorship","judge","judging","mentor","mentorship","speaker","keynote","partner","partnership","hackathon","conference","competition","workshop"];
const clean = (s:string) => s.replace(/\s+/g," ").trim();
const hostOf = (u:string) => { try { return new URL(u).hostname.replace(/^www\./,""); } catch { return ""; } };
function sentences(s:string) { return (s.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]).map(clean).filter(x=>x.length>45); }
function classify(title:string,text:string):"Person"|"Organisation"|"Source" { const t=(title+" "+text.slice(0,1200)).toLowerCase(); if (/\b(professor|dr\.?|researcher|founder|chief executive|ceo|director|lecturer|principal investigator|head of)\b/.test(t)) return "Person"; if (/\b(company|organisation|organization|university|institute|laboratory|lab|foundation|corporation|inc|ltd|limited|plc|association|society)\b/.test(t)) return "Organisation"; return "Source"; }
function limitSummary(value:string,maxWords=45) { const cleaned=clean(value); const parts=sentences(cleaned); const chosen=parts.slice(0,2).join(" ")||cleaned; const words=chosen.split(/\s+/); return words.length>maxWords?words.slice(0,maxWords).join(" ")+"…":chosen; }
function makeSummary(text:string,brief:string) { const ss=sentences(text).filter(x=>!/(cookie|privacy policy|subscribe|all rights reserved|skip to content|menu|javascript)/i.test(x)).slice(0,80); const tokens=[...new Set(brief.toLowerCase().split(/[^a-z0-9+#]+/).filter(x=>x.length>3))].slice(0,60); const ranked=ss.map((s,i)=>({s,i,score:tokens.reduce((n,t)=>n+(s.toLowerCase().includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score||a.i-b.i); const chosen=ranked.slice(0,2).sort((a,b)=>a.i-b.i).map(x=>x.s).join(" ") || ss.slice(0,2).join(" "); return limitSummary(chosen,45); }
async function generateAiSummary(text:string,brief:string,title:string) {
 const key=process.env.GEMINI_API_KEY;
 if(!key) return null;
 const prompt="Write a concise, factual overview of this source for a partnership-intelligence product. Use no more than 45 words. Explain what the organisation, person, document or webpage is and include only facts relevant to the user's event brief. Ignore navigation, OCR debris, cookie text, unrelated links and boilerplate. Do not infer sponsorship willingness, partnership history, identity, contact validity or unsupported claims. If the source is irrelevant, say so briefly. Return only the overview.\n\nEvent brief: "+brief+"\nSource title: "+title+"\nSource text:\n"+text.slice(0,14000);
 let available:string[]=[];
 const listResponse=await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",{headers:{"x-goog-api-key":key},cache:"no-store"});
 if(listResponse.ok) {
  const listing=await listResponse.json();
  available=(listing.models||[]).filter((m:any)=>(m.supportedGenerationMethods||[]).includes("generateContent")).map((m:any)=>String(m.name||"").replace(/^models\\//,""));
 } else {
  const detail=(await listResponse.text()).slice(0,180);
  if(listResponse.status===401||listResponse.status===403) throw new Error("Gemini rejected GEMINI_API_KEY. Create a Gemini Developer API key in Google AI Studio and check that the Generative Language API is enabled.");
  if(listResponse.status===429) throw new Error("Gemini model discovery hit a quota limit. Check the Google AI Studio quota for this key.");
  throw new Error("Gemini could not list models ("+listResponse.status+"): "+detail);
 }
 const preferred=["gemini-2.5-flash","gemini-2.5-flash-lite","gemini-2.0-flash","gemini-2.0-flash-lite"];
 const candidates=preferred.filter(m=>available.includes(m));
 if(!candidates.length) throw new Error("This Gemini API key has no supported Flash model available. Check the models listed for this key in Google AI Studio and enable the Gemini Developer API.");
 let lastError="Gemini returned no summary text.";
 for(const model of candidates) {
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.2,maxOutputTokens:120}}),cache:"no-store"});
  if(response.ok) {
   const payload=await response.json();
   const summary=payload.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join(" ").trim();
   if(summary) return limitSummary(summary,45);
   lastError=model+" returned no summary text.";
   continue;
  }
  const detail=await response.text();
  if(response.status===404) { lastError=model+" was listed but returned 404. It may not be enabled for this key."; continue; }
  if(response.status===401||response.status===403) throw new Error("Gemini rejected the API key or permissions. Replace GEMINI_API_KEY with a valid Google AI Studio Gemini Developer API key.");
  if(response.status===429) throw new Error("Gemini quota or rate limit reached. Check the Google AI Studio quota and billing settings for this key.");
  throw new Error("Gemini summary request failed ("+response.status+"): "+detail.slice(0,180));
 }
 throw new Error(lastError+" Try creating a new Gemini Developer API key in Google AI Studio.");
}
function evidenceExcerpt(value:string,maxWords=18) { const cleaned=clean(value).replace(/https?:\/\/\S+/g,"[link]").replace(/\s*#\s*/g," ").replace(/\s+/g," ").trim(); const words=cleaned.split(" "); return words.length>maxWords?words.slice(0,maxWords).join(" ")+"…":cleaned; }
function relevantEvidence(text:string,brief:string) { const tokens=[...new Set(brief.toLowerCase().split(/[^a-z0-9+#]+/).filter(x=>x.length>4))].slice(0,60); return sentences(text).map((s,i)=>({text:s,index:i,score:tokens.reduce((n,t)=>n+(s.toLowerCase().includes(t)?1:0),0)})).filter(x=>x.score>0&&!/(cookie|privacy policy|subscribe|all rights reserved|skip to content|javascript)/i.test(x.text)).sort((a,b)=>b.score-a.score).slice(0,2).map(x=>({...x,text:evidenceExcerpt(x.text)})); }
export async function POST(request:NextRequest) {
 const user = await getAuthenticatedUser(request);
 if (!user) return NextResponse.json({error:"Sign in to extract research."},{status:401});
 const key=process.env.TAVILY_API_KEY;
 if(!key) return NextResponse.json({error:"Tavily is not configured. Add TAVILY_API_KEY to .env.local."},{status:503});
 let body:{sources?:SourceInput[];brief?:string;aiEnabled?:boolean};
 try { body=await request.json(); } catch { return NextResponse.json({error:"Invalid extraction request."},{status:400}); }
 const sources=(Array.isArray(body.sources)?body.sources:[]).filter(s=>s&&typeof s.url==="string"&&/^https?:\/\//i.test(s.url)).slice(0,12);
 const urls=[...new Set(sources.map(s=>s.url))];
 if(!urls.length) return NextResponse.json({error:"No valid source URLs were provided."},{status:400});
 try {
  const response=await fetch("https://api.tavily.com/extract",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify({urls,extract_depth:"advanced",include_images:false}),cache:"no-store"});
  if(!response.ok) { const detail=(await response.text()).slice(0,240); return NextResponse.json({error:response.status===401?"Tavily rejected the API key.":response.status===429?"Tavily extraction rate or credit limit reached.":"Tavily extraction failed ("+response.status+"): "+detail},{status:response.status===429?429:502}); }
  const payload=await response.json() as {results?:Extracted[];failed_results?:{url?:string;error?:string}[]};
  const grouped=new Map<string,any>();
  for(const item of payload.results||[]) {
   if(!item.url) continue; const text=clean(item.raw_content||item.content||""); if(text.length<120) continue;
   const domain=hostOf(item.url); const sourceTitle=sources.find(s=>s.url===item.url)?.title||domain; const titleName=clean(sourceTitle.split(/\s+[|–—-]\s+|\s*:\s*/)[0]||domain); const name=(/^https?:\/\//i.test(titleName)||titleName.toLowerCase()==="https"||titleName.length<3?domain:titleName).slice(0,140);
   const kind=classify(name,text); const identityKey=name.toLowerCase().replace(/[^a-z0-9]/g,"")||domain; const source={url:item.url,title:sourceTitle,domain};
   let overview:string|null=null; let summaryMethod="Short extract"; let summaryError=""; if(body.aiEnabled) { try { overview=await generateAiSummary(text,body.brief||"",sourceTitle); if(overview) { overview=limitSummary(overview,45); summaryMethod="Gemini AI"; } } catch(error) { summaryError=error instanceof Error?error.message:"AI summary unavailable"; } } if(!overview) overview=makeSummary(text,body.brief||""); const evidence=relevantEvidence(text,body.brief||"").map(c=>({text:c.text,sourceUrl:item.url,sourceTitle}));
   const expertise=expertiseTerms.filter(t=>text.toLowerCase().includes(t)).slice(0,8);
   const contributionSignals=sentences(text).filter(s=>roleTerms.some(t=>s.toLowerCase().includes(t))).slice(0,3);
   const contacts=[...new Set([...(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]),...(text.match(/https?:\/\/(?:www\.)?(?:linkedin\.com\/(?:in|company)\/|[^\s)"<>]*contact[^\s)"<>]*)/gi)||[])])].slice(0,6);
   const existing=grouped.get(identityKey);
   if(existing) { existing.sources.push(source); existing.evidence=[...existing.evidence,...evidence].slice(0,12); existing.expertise=[...new Set([...existing.expertise,...expertise])].slice(0,10); existing.contributionSignals=[...new Set([...existing.contributionSignals,...contributionSignals])].slice(0,6); existing.contacts=[...new Set([...existing.contacts,...contacts])].slice(0,8); existing.confidence="Same display name appears across multiple pages; identity not independently confirmed"; }
   else grouped.set(identityKey,{id:identityKey,name,kind,domain,overview:overview||"The extracted page did not contain enough descriptive text for a concise overview.",summaryMethod,summaryError,expertise,contributionSignals,contacts,sources:[source],evidence,confidence:"Single source; claims require human verification",relevanceScore:typeof sources.find(s=>s.url===item.url)?.score==="number"?sources.find(s=>s.url===item.url)?.score:0,matchLevel:sources.find(s=>s.url===item.url)?.matchLevel||"Unrated",matchedTerms:sources.find(s=>s.url===item.url)?.matchedTerms||[]});
  }
  const profiles=[...grouped.values()].map(p=>{ const ev=p.evidence.map((e:any)=>e.text).join(" ").toLowerCase(); const tokens=[...new Set((body.brief||"").toLowerCase().split(/[^a-z0-9+#]+/).filter(x=>x.length>4))]; const hits=tokens.filter(t=>ev.includes(t)).slice(0,8); const relevance=hits.length?"Source text overlaps with the brief on: "+hits.join(", ")+".":"No strong direct overlap found in the extracted evidence."; const contributions=p.contributionSignals.map((s:string)=>s.toLowerCase().includes("sponsor")?"Sponsorship":s.toLowerCase().includes("mentor")?"Mentoring":s.toLowerCase().includes("judge")?"Judging":s.toLowerCase().includes("speaker")||s.toLowerCase().includes("keynote")?"Speaking":s.toLowerCase().includes("workshop")?"Workshops":"Partnership").filter((v:string,i:number,a:string[])=>a.indexOf(v)===i); return {...p,relevance,contributions,contactStatus:p.contacts.length?"Public contact detail appears in extracted text; verify before use.":"No public professional contact route found in extracted text."}; });
  return NextResponse.json({profiles,extractedCount:(payload.results||[]).length,failed:payload.failed_results||[],generatedAt:new Date().toISOString()});
 } catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Could not extract source webpages."},{status:502}); }
}