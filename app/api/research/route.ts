import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getAuthenticatedUser } from "@/lib/supabase/auth";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
type TavilyResult = { title?:string; url?:string; content?:string; score?:number; published_date?:string };
const stop=new Set(["this","that","with","from","your","their","they","them","have","will","would","could","should","about","into","through","looking","find","potential","partner","partners","global","worldwide","organisation","organisations","company","companies","people","person","event","events","support","supporting","provide","providing","based","across","which","what","when","where","whose","also","more","than","such","some","into","for","and","the","are","was","were","our","you","who","how","why"]);
function tokens(s:string){return [...new Set((s.toLowerCase().match(/[a-z0-9+#.-]{3,}/g)||[]).filter(t=>!stop.has(t)))].slice(0,100);}
function relevance(title:string,content:string,query:string,roles:string[]){ const wanted=tokens(query+" "+roles.join(" ")); const text=(title+" "+content).toLowerCase(); const hits=wanted.filter(t=>text.includes(t)); const coverage=wanted.length?hits.length/wanted.length:0; const exactPhrases=[query.toLowerCase().trim(),...roles.map(x=>x.toLowerCase().trim())].filter(x=>x.length>4&&text.includes(x)); const phraseBoost=Math.min(.2,exactPhrases.length*.07); const score=Math.round(Math.min(1,coverage*.78+phraseBoost)*100); return {score,matchedTerms:hits.slice(0,8),coverage:Math.round(coverage*100)}; }
export async function POST(request:NextRequest){
 const user = await getAuthenticatedUser(request);
 if (!user) return NextResponse.json({error:"Sign in to use live research."},{status:401});
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]||"";
 const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anonKey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!supabaseUrl||!anonKey) return NextResponse.json({error:"Workspace storage is not configured."},{status:503});
 const db=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:workspaceRow,error:workspaceError}=await db.from("workspace_state").select("workspace").eq("user_id",user.id).maybeSingle();
 if(workspaceError) return NextResponse.json({error:"Could not check your plan usage: "+workspaceError.message},{status:503});
 const workspace=(workspaceRow?.workspace||{}) as Record<string,any>;
 const planTier=workspace.planTier==="Premium"?"Premium":"Free";
 const month=new Date().toISOString().slice(0,7);
 const previous=workspace.researchUsage?.month===month?Number(workspace.researchUsage?.count)||0:0;
 const limit=planTier==="Premium"?30:5;
 if(previous>=limit) return NextResponse.json({error:"You have used all "+limit+" "+planTier+" research searches for this month."},{status:429});
 const key=process.env.TAVILY_API_KEY; if(!key)return NextResponse.json({error:"Tavily is not configured. Add TAVILY_API_KEY to .env.local and your deployment environment."},{status:503});
 let body:{query?:string;scope?:"worldwide";roles?:string[];depth?:"basic"|"advanced"}; try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const query=String(body.query||"").trim(); if(query.length<8)return NextResponse.json({error:"Enter a more specific research brief (at least 8 characters)."},{status:400});
 const roles=Array.isArray(body.roles)?body.roles.filter(Boolean).slice(0,6):[];
 const searches=[query+" "+roles.join(" ")+" worldwide relevant people organisations official websites",query+" worldwide relevant previous events sponsors judges speakers mentors",query+" worldwide relevant research groups academics companies professional contact"];
 try{
  const responses=await Promise.all(searches.map(async q=>{const response=await fetch("https://api.tavily.com/search",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},body:JSON.stringify({query:q.slice(0,400),search_depth:body.depth==="advanced"?"advanced":"basic",max_results:8,include_answer:false,include_raw_content:false,include_favicon:true}),cache:"no-store"});if(!response.ok){const detail=await response.text();throw new Error(response.status===401?"Tavily rejected the API key. Check TAVILY_API_KEY.":response.status===429?"Tavily rate limit or credit limit reached. Try again later.":"Tavily search failed ("+response.status+"): "+detail.slice(0,180));}return response.json() as Promise<{results?:TavilyResult[]}>;}));
  const seen=new Set<string>(); const results=responses.flatMap(r=>r.results||[]).filter(item=>{if(!item.url)return false;try{const u=new URL(item.url);if(!["http:","https:"].includes(u.protocol))return false;const canonical=u.hostname.replace(/^www\./,"")+u.pathname.replace(/\/$/,"");if(seen.has(canonical))return false;seen.add(canonical);return true;}catch{return false;}}).map(item=>{const fit=relevance(item.title||"",item.content||"",query,roles);return {title:item.title||item.url,url:item.url,excerpt:item.content||"",tavilyScore:item.score??null,score:fit.score,matchLevel:fit.score>=55?"Strong match":fit.score>=25?"Potential match":"Weak match",matchedTerms:fit.matchedTerms,termCoverage:fit.coverage,publishedDate:item.published_date||null,domain:(()=>{try{return new URL(item.url!).hostname.replace(/^www\./,"");}catch{return "";}})()};}).sort((a,b)=>b.score-a.score||(b.tavilyScore||0)-(a.tavilyScore||0));
  const strong=results.filter(x=>x.score>=35).length;
  const nextWorkspace={...workspace,researchUsage:{month,count:previous+1}};
  const {error:usageError}=await db.from("workspace_state").upsert({user_id:user.id,workspace:nextWorkspace,updated_at:new Date().toISOString()},{onConflict:"user_id"});
  if(usageError) return NextResponse.json({error:"Research completed but usage could not be saved: "+usageError.message},{status:503});
  return NextResponse.json({query,results,searchedAt:new Date().toISOString(),searchCount:searches.length,resultCount:results.length,usage:{month,count:previous+1,limit,planTier},ranking:{method:"Brief-term coverage with exact-phrase boost, then Tavily score as a tie-breaker",strongMatches:strong,weakMatches:results.length-strong}});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Research search failed."},{status:502});}
}