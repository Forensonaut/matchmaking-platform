import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Extracted = { url?: string; raw_content?: string; content?: string; images?: string[] };
const terms = ["cybersecurity","security","artificial intelligence"," AI ","machine learning","privacy","trust","cloud","developer tools","software","research","university","hackathon","startup","entrepreneurship","sustainability","data science","robotics","engineering","fintech","healthtech","climate"];

function clean(value: string) { return value.replace(/\s+/g," ").trim(); }
function hostOf(url: string) { try { return new URL(url).hostname.replace(/^www\./,""); } catch { return ""; } }
function entityName(title: string, domain: string) {
  const candidate = title.split(/\s+[|–—-]\s+|\s*:\s*/)[0].trim();
  return clean(candidate || domain).slice(0,140);
}
function classify(text: string, title: string): "Person" | "Organisation" | "Source" {
  const t = (title+" "+text.slice(0,1600)).toLowerCase();
  if (/\b(professor|dr\.?|researcher|founder|chief executive|ceo|director|lecturer|principal investigator)\b/.test(t)) return "Person";
  if (/\b(company|organisation|organization|university|institute|laboratory|lab|foundation|corporation|inc\.?|ltd\.?|limited|plc)\b/.test(t)) return "Organisation";
  return "Source";
}
function scoreRelevance(text: string, brief: string) {
  const words = brief.toLowerCase().split(/[^a-z0-9+#]+/).filter(w=>w.length>3);
  const unique = [...new Set(words)].slice(0,80);
  const lower = text.toLowerCase();
  const hits = unique.filter(w=>lower.includes(w));
  return { score: unique.length ? Math.round(hits.length/unique.length*100) : 0, hits:hits.slice(0,8) };
}

export async function POST(request: NextRequest) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return NextResponse.json({error:"Tavily is not configured. Add TAVILY_API_KEY to .env.local."},{status:503});
  let body: {sources?:{url:string;title?:string}[];brief?:string};
  try { body=await request.json(); } catch { return NextResponse.json({error:"Invalid extraction request."},{status:400}); }
  const sources=(Array.isArray(body.sources)?body.sources:[]).filter(s=>s && typeof s.url==="string" && /^https?:\/\//i.test(s.url)).slice(0,12);\n  const urls=[...new Set(sources.map(s=>s.url))];
  if (!urls.length) return NextResponse.json({error:"No valid source URLs were provided."},{status:400});
  try {
    const response=await fetch("https://api.tavily.com/extract",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},
      body:JSON.stringify({urls,extract_depth:"basic",include_images:false}),
      cache:"no-store"
    });
    if(!response.ok){
      const detail=await response.text();
      return NextResponse.json({error:response.status===401?"Tavily rejected the API key.":response.status===429?"Tavily extraction rate or credit limit reached.":"Tavily extraction failed ("+response.status+"): "+detail.slice(0,180)},{status:response.status===429?429:502});
    }
    const payload=await response.json() as {results?:Extracted[];failed_results?:{url?:string;error?:string}[]};
    const grouped=new Map<string,any>();
    for(const item of payload.results||[]){
      if(!item.url) continue;
      const text=clean(item.raw_content||item.content||"");
      if(text.length<80) continue;
      const domain=hostOf(item.url);
      const name=entityName(domain.split(".")[0]||domain,domain);
      const titleFromUrl=decodeURIComponent(new URL(item.url).pathname.split("/").filter(Boolean).pop()||domain).replace(/[-_]/g," ");
      const displayName=entityName(titleFromUrl,domain);
      const kind=classify(text,displayName);
      const keyName=displayName.toLowerCase().replace(/[^a-z0-9]/g,"");
      const relevance=scoreRelevance(text,body.brief||"");
      const expertise=terms.filter(term=>text.toLowerCase().includes(term.toLowerCase())).slice(0,8);
      const contacts=[...new Set([
        ...(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]),
        ...(text.match(/https?:\/\/(?:www\.)?(?:linkedin\.com\/in|linkedin\.com\/company|contact)[^\s)"<>]*/gi)||[]
      ])].slice(0,5);
      const summary=text.slice(0,620)+(text.length>620?"…":"");
      const existing=grouped.get(keyName);
      const source={url:item.url,title:displayName,domain};
      if(existing){
        existing.sources.push(source);
        existing.summary=existing.summary.length<summary.length?summary:existing.summary;
        existing.expertise=[...new Set([...existing.expertise,...expertise])].slice(0,10);
        existing.contacts=[...new Set([...existing.contacts,...contacts])].slice(0,8);
        existing.relevance=existing.relevance+"; also appears in "+domain;
        existing.confidence=existing.sources.length>1?"Cross-source":"Single-source";
      } else {
        grouped.set(keyName,{id:keyName||domain,name:displayName,kind,domain,summary,expertise,contacts,sources:[source],confidence:"Single-source",relevance:relevance.hits.length?"Brief overlap: "+relevance.hits.join(", "):"No direct brief terms found; assess source manually",relevanceScore:relevance.score,extractedCharacters:text.length});
      }
    }
    const profiles=[...grouped.values()].sort((a,b)=>b.relevanceScore-a.relevanceScore);
    return NextResponse.json({profiles,extractedCount:(payload.results||[]).length,failed:payload.failed_results||[],generatedAt:new Date().toISOString()});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Could not extract source webpages."},{status:502});
  }
}
