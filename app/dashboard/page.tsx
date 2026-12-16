"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AccountEntry from "./AccountEntry";
import { csvCell, localDate, isFollowUpDue } from "@/lib/pipeline";
import { createClient, type User } from "@supabase/supabase-js";
import { rankPartners, type EventBrief } from "@/lib/matching";
import type { PartnershipCandidate } from "@/lib/research";

type Screen = "Overview" | "AI mode" | "Research" | "Discover" | "Organisations" | "Pipeline" | "Event brief" | "Settings";
type Stage = "Shortlisted" | "Contacted" | "In conversation" | "Confirmed";

const initial: EventBrief = { name: "", description: "", sector: "", audience: "", location: "", partnerType: "any", goals: "" };

const orgs: any[] = [];


function Mark({ children }: { children: React.ReactNode }) { return <span className="brand-mark">{children}</span>; }
function Avatar({ org, small = false }: { org: typeof orgs[number]; small?: boolean }) { return <span className={`org-avatar ${org.color} ${small ? "small" : ""}`}>{org.initials}</span>; }
function Button({ children, onClick, variant = "primary", disabled = false }: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "quiet"; disabled?: boolean }) { return <button type="button" disabled={disabled} onClick={onClick} className={`button button-${variant}`}>{children}</button>; }

type ResearchFit = { score:number; tier:string; dimensions:{sector:number; audience:number; role:number; geography:number; evidence:number; contact:number}; reasons:string[] };
const fitTokens=(value:string)=>new Set(String(value||"").toLowerCase().replace(/[^a-z0-9]+/g," ").split(/\s+/).filter(x=>x.length>2&&!["the","and","for","with","from","that","this","are","our","their","your","could","would","about","into","across","find","support","partner","partners","event"].includes(x)));
function fitOverlap(target:string, candidate:string) {
 const a=fitTokens(target), b=fitTokens(candidate); if(!a.size||!b.size)return 0;
 let hits=0; a.forEach(token=>{if(b.has(token))hits++});
 return Math.min(1,hits/Math.max(3,Math.min(a.size,7)));
}
function calculateResearchFit(profile:any, brief:EventBrief):ResearchFit {
 const expertise=(profile.expertise||[]).join(" ");
 const contributions=(profile.contributions||[]).join(" ");
 const overview=profile.overview||"";
 const relevance=profile.relevance||"";
 const evidence=(profile.evidence||[]).map((x:any)=>x.text||"").join(" ");
 const sources=(profile.sources||[]).map((x:any)=>x.title||"").join(" ");
 const candidate=[profile.name,profile.kind,expertise,contributions,overview,relevance,evidence,sources].join(" ");
 const sector=fitOverlap([brief.sector,brief.description].join(" "),[expertise,overview,relevance,evidence].join(" "));
 const audience=fitOverlap(brief.audience,[overview,relevance,evidence,contributions].join(" "));
 const role=fitOverlap([brief.partnerType,brief.goals].join(" "),[contributions,expertise,overview,relevance,evidence].join(" "));
 const geo=fitOverlap(brief.location,[candidate,profile.domain||""].join(" "));
 const evidenceScore=Math.min(1,((profile.evidence||[]).length*0.22)+((profile.sources||[]).length*0.12)+(evidence.length>180?0.18:0));
 const contactScore=(profile.contacts||[]).length?1:0;
 const dimensions={sector:Math.round(sector*100),audience:Math.round(audience*100),role:Math.round(role*100),geography:Math.round(geo*100),evidence:Math.round(evidenceScore*100),contact:Math.round(contactScore*100)};
 const score=Number.isInteger(profile.matching?.relevance_score)
  ? profile.matching.relevance_score
  : Math.round(sector*25+audience*20+role*25+geo*10+evidenceScore*15+contactScore*5);
 const reasons:string[]=[];
 if(dimensions.sector>=35)reasons.push("Sector alignment");
 if(dimensions.audience>=30)reasons.push("Audience alignment");
 if(dimensions.role>=30)reasons.push("Relevant contribution signals");
 if(dimensions.geography>=30)reasons.push("Geographic relevance");
 if(dimensions.evidence>=40)reasons.push("Supporting source evidence");
 if(dimensions.contact)reasons.push("Public contact route found");
 if(!reasons.length)reasons.push("Limited evidence of fit so far");
 return {score,tier:score>=70?"High fit":score>=45?"Possible fit":"Low fit",dimensions,reasons};
}

function toResearchProfile(candidate:PartnershipCandidate) {
 const sources=candidate.verification.sources.map(source=>({
  url:source.url,
  title:source.url
 }));
 const evidence=sources.flatMap((source,index)=>candidate.verification.sources[index].verified_information.map(text=>({
  text,sourceUrl:source.url,sourceTitle:source.title
 })));
 const contacts=[
  candidate.contact.linkedin_url,
  candidate.contact.professional_email,
  candidate.contact.website_url
 ].filter((contact):contact is string=>Boolean(contact));
 return {
  id:candidate.full_name+"-"+(candidate.company||"person"),
  name:candidate.full_name,
  kind:candidate.entity_type==="organisation"?"Organisation":"Person",
  domain:candidate.company||"Company not established",
  sources,
  overview:candidate.professional_summary,
  relevance:candidate.matching.reason_for_recommendation,
  expertise:candidate.expertise,
  contributions:[candidate.recommended_role].filter(Boolean),
  contacts,
  evidence,
  relevanceScore:candidate.matching.relevance_score,
  matchLevel:candidate.matching.relevance_score>=70?"Strong match":candidate.matching.relevance_score>=40?"Potential match":"Low match",
  matchedTerms:candidate.matching.matched_requirements,
  contactStatus:contacts.length?"Public professional contact details; verify before outreach.":"No public professional contact details found.",
  confidence:candidate.verification.confidence,
  candidate
 };
}

export default function Home() {
  const supabase = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url && key ? createClient(url, key, {auth:{flowType:"implicit",detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}}) : null;
  }, []);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [authError, setAuthError] = useState("");
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);
  const [planTier, setPlanTier] = useState<"Free" | "Premium">("Free");
  const [workspaceName, setWorkspaceName] = useState("Personal workspace");
  const [billing,setBilling]=useState<{configured:boolean;status:string;trialUsed:boolean;entitledUntil:string|null;cancelAtPeriodEnd:boolean;hasCustomer?:boolean}|null>(null);
  const [billingBusy,setBillingBusy]=useState(false);
  const [billingError,setBillingError]=useState("");
  const [researchUsage, setResearchUsage] = useState<{month:string;count:number}>({month:new Date().toISOString().slice(0,7),count:0});
  const [screen, setScreen] = useState<Screen>("Overview");
  const [aiPrompt,setAiPrompt]=useState("");
  const [aiFocus,setAiFocus]=useState("balanced");
  const [directorySearch,setDirectorySearch]=useState("");
  const [brief, setBrief] = useState<EventBrief>(initial);
  const [saved, setSaved] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [stages, setStages] = useState<Record<string, Stage>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All partners");
  const [selected, setSelected] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [sortBy, setSortBy] = useState("Best match");
  const [typeFilter, setTypeFilter] = useState("Any role");
  const [feedbackReasons, setFeedbackReasons] = useState<Record<string, "good_fit" | "not_fit">>({});
  const [composerOrg, setComposerOrg] = useState<string | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [toast, setToast] = useState("");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [customOrgs, setCustomOrgs] = useState<any[]>([]);
  const [showAddOrg, setShowAddOrg] = useState(false);
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [contactNotes, setContactNotes] = useState<Record<string,string>>({});
  const [followUps, setFollowUps] = useState<Record<string,string>>({});
  const researchBusy = useRef(false);
  const activeAccount = useRef<string|null>(null);
  const hydratedAccount = useRef<string|null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [researchQuery, setResearchQuery] = useState("");
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState("");
  const [researchMeta, setResearchMeta] = useState<{searchedAt:string;query:string;status:string;limitations:string[]}|null>(null);
  const [researchProfiles, setResearchProfiles] = useState<any[]>([]);
  const [profileFitFilter, setProfileFitFilter] = useState("Any fit");
  const [profileSort, setProfileSort] = useState("Best fit");
  const [profileMinScore, setProfileMinScore] = useState("0");
  const [researchDraftMeta, setResearchDraftMeta] = useState<{to:string;subject:string;purpose:string;context:string;profileName:string}|null>(null);
  const [newOrg, setNewOrg] = useState({name:"",type:"Technology",description:"",location:"Manchester, UK",support:"Sponsorship · Mentors",tags:"Technology, Community"});
  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    let active = true;
    const params=new URLSearchParams(window.location.search);
    const fragment=new URLSearchParams(window.location.hash.slice(1));
    const callbackError=params.get("error_description")||fragment.get("error_description")||params.get("error")||fragment.get("error");
    if(callbackError)setAuthError(callbackError);
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      activeAccount.current=data.session?.user?.id??null;
      setAuthUser(data.session?.user ?? null);
      setAuthLoading(false);
    }).catch(()=>{if(active){setAuthError("Could not restore your session. Please sign in again.");setAuthLoading(false);}});
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextId=session?.user?.id??null;
      if(activeAccount.current!==nextId){hydratedAccount.current=null;setHydrated(false);}
      activeAccount.current=nextId;
      setAuthUser(session?.user ?? null);
      if(session?.user)setAuthError("");
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !authUser) { setHydrated(false); return; }
    if (window.localStorage.getItem("matchwork_privacy_consent_pending")==="true") {
      supabase.auth.updateUser({data:{privacy_consent:true,privacy_consent_at:new Date().toISOString(),privacy_consent_version:"2026-12-05"}}).then(({error})=>{ if(error) setAuthError("Consent could not be recorded to your account: "+error.message); else window.localStorage.removeItem("matchwork_privacy_consent_pending"); });
    }
    let active = true;
    setBrief(initial); setSaved([]); setStages({}); setFeedbackReasons({}); setCustomOrgs([]); setContactNotes({}); setFollowUps({}); setPlanTier("Free");  setSelected(null); setResearchProfiles([]); setResearchMeta(null); setResearchError("");
    hydratedAccount.current=null;
    setComposerOrg(null);setDraftMessage("");setResearchDraftMeta(null);setShowAddOrg(false);setEditingOrgId(null);setDeleteConfirm(null);setAiPrompt("");setResearchQuery("");setDirectorySearch("");setShowNotifications(false);setToast("");
    setWorkspaceLoading(true);
    setSyncError("");
    setHydrated(false);
    supabase.from("workspace_state").select("workspace").eq("user_id", authUser.id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setSyncError("Could not load your cloud workspace: " + error.message);
        setWorkspaceLoading(false);
        return;
      }
      const workspace = data?.workspace as any;
      const metadataName = String(authUser.user_metadata?.full_name || authUser.user_metadata?.name || "").trim();
      setWorkspaceName(typeof workspace?.workspaceName === "string" && workspace.workspaceName.trim() ? workspace.workspaceName : (metadataName ? metadataName + "'s workspace" : "Personal workspace"));
      if (workspace && typeof workspace === "object") {
        if (workspace.brief && workspace.brief.name !== "Manchester Tech & Innovation Summit") setBrief(workspace.brief);
        const demoIds = new Set(["northstar","greengrid","founders","data","civic","orbit","brightpath","northern","responsible","impact","pixel"]);
        if (Array.isArray(workspace.saved)) setSaved(workspace.saved.filter((id:string)=>!demoIds.has(id)));
        if (workspace.stages && typeof workspace.stages === "object") setStages(Object.fromEntries(Object.entries(workspace.stages as Record<string, Stage>).filter(([id])=>!demoIds.has(id))) as Record<string, Stage>);
        if (workspace.feedback) setFeedbackReasons(workspace.feedback);
        if (Array.isArray(workspace.customOrgs)) setCustomOrgs(workspace.customOrgs.filter((o:any)=>!new Set(["Northstar Cloud","GreenGrid Energy","Founders Network","Orbit Foundry","BrightPath Learning","Northern Makers Guild","Responsible AI Lab","Impact Collective","Pixel Studio","Data for Good","Civic Futures"]).has(String(o?.name||""))));
        
        
        // Research usage is loaded from a separate protected counter.
        if (workspace.contactNotes) setContactNotes(workspace.contactNotes);
        if (workspace.followUps && typeof workspace.followUps === "object") setFollowUps(workspace.followUps);
      }
      hydratedAccount.current=authUser.id;
      setHydrated(true);
      setWorkspaceLoading(false);
    });
    return () => { active = false; };
  }, [supabase, authUser?.id]);

  useEffect(() => {
    if (!supabase || !authUser || !hydrated || hydratedAccount.current!==authUser.id) return;
    const workspace = { brief, saved, stages, feedback: feedbackReasons, customOrgs, contactNotes, followUps, workspaceName };
    const timeout = window.setTimeout(async () => {
      if(activeAccount.current!==authUser.id||hydratedAccount.current!==authUser.id)return;
      const { error } = await supabase.from("workspace_state").upsert(
        { user_id: authUser.id, workspace, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
      if (error) setSyncError("Cloud save failed: " + error.message);
      else setSyncError("");
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [supabase, authUser, hydrated, brief, saved, stages, feedbackReasons, customOrgs, contactNotes, followUps, workspaceName]);

  async function signInWithGoogle() {
    if (!supabase) return;
    // AccountEntry checks consent before calling this handler.
    window.localStorage.setItem("matchwork_privacy_consent_pending","true");
    setAuthError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/dashboard" }
    });
    if (error) throw error;
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({scope:"local"});
    if (error) setAuthError(error.message);
  }
  function notify(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2400); }
  function draftIntro(id: string) {
    const org = [...orgs, ...customOrgs].find(item => item.id === id); if (!org) return;
    setComposerOrg(id);
    setDraftMessage("Hi " + org.name + " team,\n\nI am reaching out on behalf of " + brief.name + ". We are bringing together " + brief.audience + " around " + brief.sector + " in " + brief.location + ".\n\nYour work in " + org.tags.slice(0,2).join(" and ") + " looks relevant. We would love to explore a potential " + brief.partnerType + " collaboration. Would you be open to a short conversation?\n\nBest,\nThe " + brief.name + " team");
  }
  async function copyDraft() { try { const content=researchDraftMeta? "To: "+researchDraftMeta.to+"\nSubject: "+researchDraftMeta.subject+"\n\n"+draftMessage:draftMessage; await navigator.clipboard.writeText(content); notify("Draft, recipient and subject copied to clipboard"); } catch { notify("Clipboard unavailable — copy the text manually"); } }
  const matches = useMemo(() => rankPartners({ ...brief, partnerType: "any" }), [brief]);
  const rankedOrgs = [...orgs, ...customOrgs].map(o => { const base = matches.find(m => m.id === o.id)?.score ?? o.fit; const adjustment = feedbackReasons[o.id] === "good_fit" ? 4 : feedbackReasons[o.id] === "not_fit" ? -12 : 0; return { ...o, fit: Math.max(0, Math.min(100, base + adjustment)) }; });
  const visibleOrgs = useMemo(() => { const list = rankedOrgs.filter(o => (filter === "All partners" || o.type === filter) && (typeFilter === "Any role" || o.support.toLowerCase().includes(typeFilter.toLowerCase())) && (!showSavedOnly || saved.includes(o.id)) && (o.name + o.description + o.tags.join(" ") + o.support).toLowerCase().includes(query.toLowerCase())); return list.sort((a,b) => sortBy === "Name" ? a.name.localeCompare(b.name) : sortBy === "Lowest match" ? a.fit-b.fit : b.fit-a.fit); }, [filter,typeFilter,query,matches,saved,showSavedOnly,sortBy,customOrgs,feedbackReasons]);
  const scoredResearchProfiles = useMemo(()=>researchProfiles.map((profile:any)=>({...profile,fitAssessment:calculateResearchFit(profile,brief)})),[researchProfiles,brief]);
  const visibleResearchProfiles = useMemo(()=>{
    const min=Number(profileMinScore)||0;
    const list=scoredResearchProfiles.filter((profile:any)=>{
      const fitOk=profileFitFilter==="Any fit"||(profileFitFilter==="High fit"&&profile.fitAssessment.score>=70)||(profileFitFilter==="Possible fit"&&profile.fitAssessment.score>=45&&profile.fitAssessment.score<70)||(profileFitFilter==="Low fit"&&profile.fitAssessment.score<45);
      return fitOk&&profile.fitAssessment.score>=min;
    });
    return list.sort((a:any,b:any)=>profileSort==="Strongest evidence"?b.fitAssessment.dimensions.evidence-a.fitAssessment.dimensions.evidence:profileSort==="Name A–Z"?String(a.name).localeCompare(String(b.name)):profileSort==="Lowest fit"?a.fitAssessment.score-b.fitAssessment.score:b.fitAssessment.score-a.fitAssessment.score);
  },[scoredResearchProfiles,profileFitFilter,profileSort,profileMinScore]);
  const selectedOrg = rankedOrgs.find(o => o.id === selected);
  const pipeline = [...orgs, ...customOrgs].filter(o => stages[o.id]);
  const dueFollowUps = pipeline.filter(o => isFollowUpDue(followUps[o.id], stages[o.id], localDate())).length;
  const confirmedCount = pipeline.filter(o => stages[o.id] === "Confirmed").length;
  const activeCount = pipeline.filter(o => stages[o.id] === "Contacted" || stages[o.id] === "In conversation").length;
  useEffect(() => {
    if (!supabase || !authUser) return;
    let active = true;
    const month = new Date().toISOString().slice(0,7);
    setResearchUsage({month,count:0});
    supabase.from("research_usage").select("attempts").eq("user_id",authUser.id).eq("month",month).maybeSingle().then(({data,error}) => {
      if(active && !error) setResearchUsage({month,count:data?.attempts ?? 0});
    });
    return () => { active = false; };
  }, [supabase, authUser?.id]);
  useEffect(()=>{
    if(!supabase||!authUser)return;
    let active=true;
    setBilling(null);setPlanTier("Free");setBillingError("");
    async function refreshBilling(){
      try{
        const {data}=await supabase!.auth.getSession();
        if(!data.session)return;
        const response=await fetch("/api/billing",{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||"Billing unavailable.");
        if(active){setBilling(result);setPlanTier(result.plan==="Premium"?"Premium":"Free");if(new URLSearchParams(window.location.search).has("billing")){setScreen("Settings");window.history.replaceState(null,"",window.location.pathname);}}
      }catch(e){if(active)setBillingError(e instanceof Error?e.message:"Billing unavailable.");}
    }
    void refreshBilling();
    const refresh=()=>{void refreshBilling();};
    window.addEventListener("focus",refresh);
    return ()=>{active=false;window.removeEventListener("focus",refresh);};
  },[supabase,authUser?.id]);
  const nav: { label: Screen; icon: string; hint?: string }[] = [
    { label: "Overview", icon: "◫" }, { label: "AI mode", icon: "✦", hint: "AI" }, { label: "Research", icon: "⌕", hint: "LIVE" }, { label: "Discover", icon: "⌕" }, { label: "Organisations", icon: "▦" }, { label: "Pipeline", icon: "⇢", hint: String(pipeline.length) }, { label: "Event brief", icon: "▤" }, { label: "Settings", icon: "⚙" }
  ];
  async function runResearch(searchText = researchQuery, mode = "standard") {
    if (researchBusy.current || !authUser) return;
    const accountId=authUser.id;
    const month=new Date().toISOString().slice(0,7);
    if (!searchText.trim()&&![brief.name,brief.description,brief.sector,brief.audience,brief.location,brief.goals].some(value=>value.trim())) {
      setResearchError("Complete your event criteria before searching.");
      return;
    }
    researchBusy.current = true;
    setScreen("Research"); setResearchLoading(true); setResearchError(""); setResearchMeta(null); setResearchProfiles([]);
    try {
      const { data: { session } } = await supabase!.auth.getSession();
      if (!session?.access_token) throw new Error("Your session expired. Sign in again to run research.");
      const response = await fetch("/api/research", { method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer "+session.access_token}, body:JSON.stringify({query:searchText,eventBrief:brief,mode}) });
      const responseText = await response.text();
      let data: { error?: string; candidates?: PartnershipCandidate[]; status?: string; limitations?: string[] };
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error(response.status >= 500
          ? "The research server returned an invalid response. Check the server terminal for the underlying error and try again."
          : "The research server returned an unreadable response.");
      }
      if (!response.ok) throw new Error(data.error || "Research request failed (HTTP " + response.status + ").");
      if(activeAccount.current!==accountId)return;
      const candidates=data.candidates||[];
      setResearchProfiles(candidates.map(toResearchProfile));
      setResearchMeta({
        searchedAt:new Date().toISOString(),
        query:searchText,
        status:data.status||"no_results",
        limitations:data.limitations||[]
      });
      // Usage is refreshed from the protected counter in finally.
      setScreen("Research");
    } catch (error) { if(activeAccount.current===accountId)setResearchError(error instanceof Error ? error.message : "Research request failed."); }
    finally {
      try {
        if(supabase && authUser) {
          const {data,error}=await supabase.from("research_usage").select("attempts").eq("user_id",authUser.id).eq("month",month).maybeSingle();
          if(!error && activeAccount.current===accountId) setResearchUsage({month,count:data?.attempts ?? 0});
        }
      } finally { researchBusy.current=false; setResearchLoading(false); }
    }
  }
  function saveResearchProfile(profile:any) {
    const existing=[...orgs,...customOrgs].find(o=>o.partnershipResearch?o.partnershipResearch.full_name.toLowerCase()===String(profile.name).toLowerCase()&&(o.partnershipResearch.company||"").toLowerCase()===(profile.candidate?.company||"").toLowerCase():o.name.toLowerCase()===String(profile.name).toLowerCase());
    if(existing){notify("This organisation or person is already in your directory");return;}
    if(planTier==="Free" && customOrgs.length>=25){notify("Free plan limit: 25 saved research prospects. Choose Premium for unlimited saved prospects.");go("Settings");return;}
    const id="research-"+String(profile.id).replace(/[^a-z0-9-]/gi,"").slice(0,60);
    const tags=Array.isArray(profile.expertise)?profile.expertise:[];
    const support=Array.isArray(profile.contributions)&&profile.contributions.length?profile.contributions.join(" · "):"Potential partnership";
    const candidate=profile.candidate as PartnershipCandidate;
    const savedProfile={id,name:profile.name,type:profile.kind==="Organisation"?"Organisation":"Professional",initials:String(profile.name).split(" ").slice(0,2).map((x:string)=>x[0]||"").join("").toUpperCase(),color:"mint",description:profile.overview||"Saved from live web research; verify details against sources.",tags,location:[candidate.location.city,candidate.location.country].filter(Boolean).join(", ")||"Not established",support,fit:profile.relevanceScore??0,status:"Research lead",evidence:"Live web research · "+candidate.verification.confidence+" confidence",website:candidate.contact.website_url||profile.sources?.[0]?.url||"",contacts:profile.contacts||[],researchEvidence:profile.evidence||[],researchSources:profile.sources||[],researchContext:profile.relevance||"",contactStatus:profile.contactStatus||"",partnershipResearch:candidate};
    setCustomOrgs(current=>[...current,savedProfile]);
    setStages(current=>({...current,[id]:"Shortlisted"}));
    setSaved(current=>current.includes(id)?current:[...current,id]);
    notify("Added to Organisations and shortlisted in Pipeline");
  }
  function draftResearchOutreach(profile:any) {
    const email=(profile.contacts||[]).find((c:string)=>c.includes("@"))||"";
    const contactPage=(profile.contacts||[]).find((c:string)=>c.startsWith("http"))||profile.sources?.[0]?.url||"";
    const to=email||contactPage||"No public email found — use the source website contact page.";
    const role=brief.partnerType==="sponsorship"?"sponsorship":brief.partnerType;
    const evidence=profile.overview||"your publicly described work";
    const purpose="Explore whether "+profile.name+" would consider contributing as a "+role+" partner to "+brief.name+".";
    const context="The event brings together "+brief.audience+" around "+brief.sector+" in "+brief.location+". Matchwork found this prospect through: "+(profile.relevance||"a live research search")+". Source context: "+evidence;
    const subject="Potential "+role+" collaboration with "+brief.name;
    const greeting=profile.kind==="Person"?"Hello "+profile.name+",":"Hello "+profile.name+" team,";
    const message=greeting+"\n\nI am reaching out on behalf of "+(brief.name||"our event team")+". We are bringing together "+(brief.audience||"an interested professional audience")+" around "+(brief.sector||brief.description)+" in "+(brief.location||"our event location")+".\n\nI came across your publicly available information and thought there may be a relevant connection. "+evidence+"\n\nWould you be open to a short conversation about a potential "+role+" collaboration? We would be happy to share more about the event and discuss whether there is a fit.\n\nBest regards,\n"+(brief.name||"The event team")+" team";
    setResearchDraftMeta({to,subject,purpose,context,profileName:profile.name});
    setDraftMessage(message);
    setComposerOrg("research-outreach");
  }
  async function openBilling(action:"checkout"|"portal") {
    if(!supabase||billingBusy)return;
    setBillingBusy(true);setBillingError("");
    try {
      const {data}=await supabase.auth.getSession();
      if(!data.session)throw new Error("Sign in again.");
      const response=await fetch("/api/billing",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action})});
      const result=await response.json();
      if(!response.ok||!result.url)throw new Error(result.error||"Billing link unavailable.");
      window.location.assign(result.url);
    }catch(e){setBillingError(e instanceof Error?e.message:"Billing unavailable.");}
    finally{setBillingBusy(false);}
  }
  function update(key: keyof EventBrief, value: string) { setBrief(current => ({ ...current, [key]: value })); }
  function save(id: string) { setSaved(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]); }
  function go(next: Screen) { setScreen(next); setSelected(null); }
  function addOrganisation() {
    if(!editingOrgId && planTier==="Free" && customOrgs.length>=25){notify("Free plan limit: 25 saved prospects.");go("Settings");return;}
    if (!newOrg.name.trim() || !newOrg.description.trim()) { notify("Add a name and description first"); return; }
    const id = "custom-" + Date.now().toString(36);
    const initials = newOrg.name.trim().split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase();
    setCustomOrgs(current=>[...current,{...newOrg,id,initials,color:"mint",tags:newOrg.tags.split(",").map(x=>x.trim()).filter(Boolean),fit:50,status:"Needs review",evidence:"User-added record · not independently verified"}]);
    setStages(current=>({...current,[id]:"Shortlisted"}));
    setNewOrg({name:"",type:"Technology",description:"",location:"Manchester, UK",support:"Sponsorship · Mentors",tags:"Technology, Community"});
    setShowAddOrg(false); notify("Sample organisation added");
  }
  function startEditOrganisation(id: string) {
    const org = customOrgs.find(item => item.id === id); if (!org) return;
    setNewOrg({name:org.name,type:org.type,description:org.description,location:org.location,support:org.support,tags:org.tags.join(", ")});
    setEditingOrgId(id); setShowAddOrg(true);
  }
  function saveOrganisationEdits() {
    if (!newOrg.name.trim() || !newOrg.description.trim() || !editingOrgId) { notify("Name and description are required"); return; }
    setCustomOrgs(current=>current.map(org=>org.id===editingOrgId?{...org,...newOrg,initials:newOrg.name.trim().split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase(),tags:newOrg.tags.split(",").map(x=>x.trim()).filter(Boolean)}:org));
    setEditingOrgId(null); setShowAddOrg(false); setSelected(null); notify("Organisation profile updated");
  }
  function deleteOrganisation(id: string) {
    setCustomOrgs(current=>current.filter(org=>org.id!==id)); setSaved(current=>current.filter(x=>x!==id));
    setStages(current=>{const next={...current}; delete next[id]; return next;});
    setFeedbackReasons(current=>{const next={...current}; delete next[id]; return next;});
    setContactNotes(current=>{const next={...current}; delete next[id]; return next;});
    setFollowUps(current=>{const next={...current}; delete next[id]; return next;});
    setSelected(null); setDeleteConfirm(null); notify("Prospect deleted");
  }
  function resetDemo() {
    setBrief(initial); setSaved([]); setStages({}); setFeedbackReasons({}); setCustomOrgs([]); setContactNotes({}); setFollowUps({}); setSelected(null); setQuery(""); setFilter("All partners"); setTypeFilter("Any role"); setShowSavedOnly(false);
    notify("Demo workspace reset");
  }
  function exportPipeline() {
    if(planTier!=="Premium"){notify("CSV export is included in Premium.");go("Settings");return;}
    const rows = [["Prospect","Category","Support","Pipeline stage","Estimated fit","Follow-up date","Contact notes","Source"], ...pipeline.map(o => [o.name,o.type,o.support,stages[o.id],String(rankedOrgs.find(x=>x.id===o.id)?.fit ?? o.fit),followUps[o.id]||"",contactNotes[o.id]||"",o.website||""])];
    const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8;"}));
    const link = document.createElement("a"); link.href = url; link.download = "matchwork-partnership-pipeline.csv"; link.click(); URL.revokeObjectURL(url);
    notify("Pipeline exported as CSV");
  }

  if (!supabase) {
    return <main className="auth-screen"><section className="auth-card"><Mark>m</Mark><p className="eyebrow">MATCHWORK SETUP</p><h1>Connect your Supabase project.</h1><p>Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, then restart the development server.</p><p className="auth-help">The same variables must be configured in your Vercel project before deployment.</p></section></main>;
  }
  if (authLoading || (authUser && (workspaceLoading || (!hydrated && !syncError)))) {
    return <main className="auth-screen"><section className="auth-card"><Mark>m</Mark><h1>{authLoading ? "Checking your session…" : "Loading your workspace…"}</h1><p>Your Matchwork data is stored in Supabase.</p></section></main>;
  }
  if (!authUser) {
    return <AccountEntry client={supabase} onGoogle={signInWithGoogle} error={authError}/>;
  }
  if (!hydrated) {
    return <main className="auth-screen"><section className="auth-card"><Mark>m</Mark><h1>Workspace unavailable.</h1><p>{syncError || "Matchwork could not safely load your saved workspace."}</p><button className="button button-secondary" onClick={() => window.location.reload()}>Retry</button><button className="button button-quiet" onClick={signOut}>Sign out</button></section></main>;
  }

  return (
    <main className="workspace mw-workspace-v2">
      <aside className="sidebar">
        <a href="/" className="brand-lockup"><Mark>m</Mark><span><strong>matchwork</strong><small>PARTNERSHIP INTELLIGENCE</small></span></a>
        <button type="button" className="workspace-switch" onClick={()=>go("Settings")} aria-label="Edit workspace name"><span className="workspace-avatar">{workspaceName.split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"W"}</span><span><strong>{workspaceName}</strong><small>Private workspace · Edit in Settings</small></span><span className="switch-chevron">⌄</span></button>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="side-nav">{nav.map(item => <button key={item.label} onClick={() => go(item.label)} aria-label={item.label} title={item.label} aria-current={screen===item.label?"page":undefined} className={screen === item.label ? "nav-item active" : "nav-item"}><span className="nav-icon">{item.icon}</span><span>{item.label}</span>{item.hint && <em>{item.hint}</em>}</button>)}</nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-spark">✳</span><strong>Make better introductions.</strong><p>Great partnerships start with the right context.</p><button onClick={() => go("Event brief")}>Improve your brief ↗</button></div>
          <button onClick={()=>go("Settings")} className={screen === "Settings" ? "nav-item active" : "nav-item"}><span className="nav-icon">⚙</span><span>Settings</span></button>
          <div className="user-row"><span className="user-avatar">{(authUser.email||"U").slice(0,1).toUpperCase()}</span><span><strong>{authUser.email||authUser.phone||"Your workspace"}</strong><small>{planTier} plan</small></span><span className="switch-chevron">•••</span></div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{screen}</strong></div><div className="top-actions"><span className="live-indicator"><i/> {syncError ? "Sync issue" : "Cloud workspace"}</span><button className="icon-button" aria-label="Notifications" onClick={()=>setShowNotifications(v=>!v)}>♧</button><span className="user-email">{authUser.email||authUser.phone}</span><button className="signout-button" onClick={signOut}>Sign out</button></div></header>
        <div className="content-area mw-section-enter" key={screen}>
          {syncError && <div className="research-error" role="alert">{syncError}</div>}
          {screen === "Overview" && <>
            <div className="mw-command"><div className="mw-command-copy"><span>✦ MATCHWORK INTELLIGENCE</span><h2>Who do you want to connect with?</h2><p>Give AI mode a real partnership goal, then review cited leads and save the ones worth pursuing.</p><Button onClick={()=>go("AI mode")}>Explore AI mode ↗</Button><button className="mw-command-plan" onClick={()=>go("Settings")}>{planTier==="Premium"?"Premium · Manage plan":"Free plan · Explore Premium"} ↗</button></div><div className="mw-command-orbit" aria-hidden="true"><i/><i/><i/><b>✦</b></div></div>
            <div className="mw-quick-grid">{[{label:"Set up your event",desc:"Define what a great partner looks like.",screen:"Event brief"},{label:"Find new prospects",desc:"Research beyond your existing contacts.",screen:"Discover"},{label:"Manage follow-ups",desc:dueFollowUps+" follow-ups due",screen:"Pipeline"}].map(item=><button key={item.label} className="mw-quick" onClick={()=>go(item.screen as Screen)}><strong>{item.label} ↗</strong><span>{item.desc}</span></button>)}</div>
            <div className="page-heading"><div><p className="eyebrow">{new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).toUpperCase()} <span>•</span> YOUR WORKSPACE</p><h1>Your partnership workspace.</h1><p className="subheading">Here’s what’s happening with your partnerships.</p></div><Button onClick={() => go("Event brief")}>＋ Create event brief</Button></div>
            <section className="event-banner"><div className="event-banner-copy"><span className="banner-kicker">ACTIVE EVENT <i/> IN PLANNING</span><h2>{brief.name || "Start with an event brief"}</h2><p>{brief.description || "Describe your event and the partners you need to begin live research."}</p><div className="banner-meta"><span>⌖ {brief.location || "Location not set"}</span><span>♧ {brief.audience || "Audience not set"}</span></div><Button variant="secondary" onClick={() => go("Event brief")}>Edit event brief ↗</Button></div><div className="banner-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-core">m</div><span className="orbit-node node-one">N</span><span className="orbit-node node-two">G</span><span className="orbit-node node-three">F</span><span className="orbit-node node-four">D</span></div></section>
            <div className="section-heading"><div><h2>Partnership overview</h2><p>Your current activity at a glance</p></div><span className="period-label">ALL TIME <span>⌄</span></span></div>
            <div className="metric-grid"><Metric label="Potential matches" value={String(rankedOrgs.length).padStart(2,"0")} note="In your saved directory" icon="⌕"/><Metric label="Shortlisted" value={String(saved.length).padStart(2,"0")} note="Partners you’ve saved" icon="♡"/><Metric label="In conversation" value={String(Object.values(stages).filter(s => s === "In conversation").length).padStart(2,"0")} note="Active discussions" icon="↗"/><Metric label="Confirmed" value={String(Object.values(stages).filter(s => s === "Confirmed").length).padStart(2,"0")} note="Partnerships secured" icon="✓"/></div>
            <div className="overview-grid"><section className="panel-card"><div className="card-heading"><div><h3>Recommended for you</h3><p>High-potential organisations based on your brief</p></div><button className="text-link" onClick={() => go("Discover")}>View all ↗</button></div><div className="recommend-list">{rankedOrgs.slice().sort((a,b)=>b.fit-a.fit).slice(0,3).map(o => <button className="recommend-row" key={o.id} onClick={() => { go("Organisations"); setSelected(o.id); }}><Avatar org={o}/><span className="recommend-info"><strong>{o.name}</strong><small>{o.type} · {o.location}</small></span><span className="fit-mini"><strong>{o.fit}%</strong><small>FIT</small></span><span className="row-arrow">↗</span></button>)}</div></section><section className="panel-card activity-card"><div className="card-heading"><div><h3>Partnership pipeline</h3><p>Keep every conversation moving</p></div><button className="text-link" onClick={() => go("Pipeline")}>Open pipeline ↗</button></div><div className="pipeline-summary">{(["Shortlisted","Contacted","In conversation","Confirmed"] as Stage[]).map((s,i) => <div className="pipeline-stage" key={s}><span className={`stage-dot stage-${i}`}/><span>{s}</span><strong>{Object.values(stages).filter(x => x === s).length}</strong></div>)}</div><p className="activity-footnote">Update a partner’s stage as your relationship progresses.</p></section></div>
            {rankedOrgs.length>0 && <div className="demo-controls"><span>YOUR SAVED PROSPECTS · {rankedOrgs.length}</span><button onClick={()=>{if(window.confirm("Clear your saved prospects, event brief, pipeline and notes? This cannot be undone.")) resetDemo();}}>↺ Clear workspace data</button></div>}<p className="demo-note"><span>ⓘ</span> Your workspace only shows prospects you save or add. No sample recommendations are preloaded.</p>
          </>}

          {screen === "AI mode" && <>
            <section className="mw-ai-hero"><span className="mw-ai-kicker">✦ AI RESEARCH MODE · LIVE WEB</span><h1>What partnership are you looking for?</h1><p>Describe your objective in plain English. Matchwork searches public sources, ranks potential leads and shows evidence you can review.</p><form className="mw-ai-compose" onSubmit={e=>{e.preventDefault();setResearchQuery(aiPrompt);void runResearch(aiPrompt,aiFocus);}}><label htmlFor="ai-goal">Your goal</label><textarea id="ai-goal" rows={5} maxLength={2000} placeholder="Find companies that have sponsored university AI hackathons in the UK, with relevant partnership contacts and evidence of previous support." value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} required/><div className="mw-ai-controls"><label>Research focus<select value={aiFocus} onChange={e=>setAiFocus(e.target.value)}><option value="balanced">Balanced discovery</option><option value="sponsor">Sponsor intelligence</option><option value="expert">Mentors, judges & speakers</option><option value="evidence">Evidence-first research</option></select></label><button type="submit" disabled={researchLoading||aiPrompt.trim().length<8}>✦ Run AI research ↗</button></div></form><p className="mw-ai-small">Uses one research attempt. Results are leads, not guaranteed partners. Your event brief is included.</p></section>
            <div className="mw-ai-suggestions"><h2>Try a research goal</h2>{[["Sponsor intelligence","Find potential corporate sponsors with evidence of supporting university technology events."],["Expert discovery","Find experienced hackathon judges or mentors in applied AI with evidence of relevant projects."],["Strategic partnerships","Find organisations and professionals who collaborate with student entrepreneurship programmes."]].map(([title,prompt])=><button key={title} onClick={()=>setAiPrompt(prompt)}><strong>{title} ↗</strong><span>{prompt}</span></button>)}</div>
          </>}
          {screen === "Research" && <>
            <div className="research-heading">
              <div><p className="eyebrow">ON-DEMAND WEB INTELLIGENCE</p><h1>Research partners.</h1><p className="subheading">Find relevant organisations or professionals, including public contact routes and source evidence.</p></div>
              <span className="research-live"><i/> LIVE WEB SEARCH</span>
            </div>
            <section className="panel-card research-search-panel">
              <div className="research-scope-row"><div><span className="research-field-label">SEARCH SCOPE</span><strong>🌐 Worldwide</strong><small>No country restriction. Search globally by default.</small></div><span className="research-scope-tag">GLOBAL</span></div>
              <label className="research-query-field"><span>What partners are you looking for?</span><textarea rows={4} value={researchQuery} onChange={e=>setResearchQuery(e.target.value)} placeholder="e.g. AI researchers working on trustworthy AI, university hackathon judges, startup founders, technology speakers and public professional contact routes." /></label>
              <p className="research-disclaimer">Your event name, description, themes, audience, location, partner type and goals from the Event brief are included automatically.</p>
              <div className="research-search-footer"><span>Search scope is worldwide for every query. Add a location in your prompt only when you want to narrow the results.</span><Button disabled={researchLoading} onClick={()=>runResearch()}>{researchLoading ? "Searching…" : "⌕ Research worldwide"}</Button></div>
              <p className="research-disclaimer">Each research attempt uses OpenRouter with live web search. Results are temporary; source links and professional details should be checked before outreach.</p>
            </section>
            {researchError && <div className="research-error" role="alert">{researchError}</div>}
            {researchLoading && <div className="research-loading"><span className="research-spinner"/> Searching the public web and checking source-backed prospects…</div>}
            {researchMeta && !researchLoading && <div className="research-results-heading"><div><p className="eyebrow">LIVE SEARCH OUTPUT · {researchMeta.status.replace("_"," ").toUpperCase()}</p><h2>{researchProfiles.length} partnership candidate{researchProfiles.length===1?"":"s"} ranked by relevance</h2><p>Search completed {new Date(researchMeta.searchedAt).toLocaleString()}. Scores measure alignment with your requirements, not willingness to participate.</p>{researchMeta.limitations.map((limitation,index)=><p key={index}>{limitation}</p>)}</div><span className="research-results-scope">🌐 Worldwide · Live web search</span></div>}

            {researchProfiles.length>0 && <><div className="intelligence-toolbar"><label>Fit<select value={profileFitFilter} onChange={e=>setProfileFitFilter(e.target.value)}><option>Any fit</option><option>High fit</option><option>Possible fit</option><option>Low fit</option></select></label><label>Minimum score<select value={profileMinScore} onChange={e=>setProfileMinScore(e.target.value)}><option value="0">0+</option><option value="40">40+</option><option value="50">50+</option><option value="60">60+</option><option value="70">70+</option><option value="80">80+</option></select></label><label>Sort by<select value={profileSort} onChange={e=>setProfileSort(e.target.value)}><option>Best fit</option><option>Strongest evidence</option><option>Lowest fit</option><option>Name A–Z</option></select></label></div><div className="intelligence-grid">{visibleResearchProfiles.length===0?<div className="research-empty">No prospects match these filters. Widen the fit threshold.</div>:visibleResearchProfiles.map((profile:any)=>{const candidate=profile.candidate;return <article className="intelligence-card" key={profile.id}>
              <div className="intelligence-top"><span className="intelligence-kind">{candidate.job_title||(candidate.entity_type==="organisation"?"Organisation":"Professional")}</span><span className="intelligence-confidence">Evidence signal: {candidate.verification.confidence}{candidate.verification.current_employment_verified?" · current position verified":""}</span></div>
              <div className="fit-assessment"><strong>Relevance score</strong><b>{candidate.matching.relevance_score}/100</b><div className="fit-score-track"><i style={{width:candidate.matching.relevance_score+"%"}} /></div><small>Alignment with your requirements · not probability of acceptance</small></div>
              <h3>{candidate.full_name}</h3><div className="intelligence-domain">{[candidate.company,candidate.location.city,candidate.location.country].filter(Boolean).join(" · ")||"Professional details not established"}</div>
              <section><h4>Research summary</h4><p>{candidate.professional_summary||"No research summary available."}</p></section>
              <section><h4>Recommended role</h4><p>{candidate.recommended_role||"Not established"}</p><div className="intelligence-tags">{candidate.expertise.map((tag:string)=><span key={tag}>{tag}</span>)}</div></section>
              <section><h4>Requirements match</h4><strong>Matched</strong><div className="intelligence-tags">{candidate.matching.matched_requirements.length?candidate.matching.matched_requirements.map((item:string)=><span key={item}>{item}</span>):<em>None verified</em>}</div><strong>Not matched / not established</strong><div className="intelligence-tags">{candidate.matching.unmatched_requirements.length?candidate.matching.unmatched_requirements.map((item:string)=><span key={item}>{item}</span>):<em>None reported</em>}</div><p>{candidate.matching.reason_for_recommendation}</p></section>
              <section><h4>Potential mutual benefits</h4><div className="intelligence-tags">{candidate.matching.potential_mutual_benefits.length?candidate.matching.potential_mutual_benefits.map((item:string)=><span key={item}>{item}</span>):<em>Not established</em>}</div></section>
              <section><h4>Potential barriers</h4><div className="intelligence-tags">{candidate.matching.potential_barriers.length?candidate.matching.potential_barriers.map((item:string)=><span key={item}>{item}</span>):<em>None identified</em>}</div></section>
              <section><h4>Previous engagements</h4>{candidate.previous_engagements.length?candidate.previous_engagements.map((engagement:any,index:number)=><p key={engagement.event_name+index}>{engagement.event_name} · {engagement.role}{engagement.date?" · "+engagement.date:""}{engagement.source_url&&<> · <a href={engagement.source_url} target="_blank" rel="noreferrer">Source ↗</a></>}</p>):<em>No verified previous engagements found.</em>}</section>
              <section><h4>Public professional contact</h4>{candidate.contact.linkedin_url&&<a className="intelligence-contact" href={candidate.contact.linkedin_url} target="_blank" rel="noreferrer">LinkedIn profile ↗</a>}{candidate.contact.professional_email&&<a className="intelligence-contact" href={"mailto:"+candidate.contact.professional_email}>{candidate.contact.professional_email}</a>}{candidate.contact.website_url&&<a className="intelligence-contact" href={candidate.contact.website_url} target="_blank" rel="noreferrer">Professional website ↗</a>}{!profile.contacts.length&&<em>Unavailable</em>}</section>
              <section className="intelligence-evidence"><h4>Source excerpts</h4>{candidate.verification.sources.map((source:any)=><div className="intelligence-claim" key={source.url}><p>{source.verified_information.join(" · ")||"Source cited; specific details not listed."}</p><a href={source.url} target="_blank" rel="noreferrer">Open source ↗</a></div>)}</section>
              <div className="intelligence-actions"><button onClick={()=>saveResearchProfile(profile)}>＋ Add to Organisations</button><button onClick={()=>draftResearchOutreach(profile)}>✉ Draft outreach</button></div><div className="intelligence-footnote">Suitability is inferred from cited public information; verify identity, current position, and availability before outreach.</div>
            </article>})}</div></>}
            {researchMeta && !researchLoading && researchProfiles.length===0 && <div className="research-empty">{researchMeta.status==="search_unavailable"?"Web search was unavailable, so no candidates are shown.":researchMeta.status==="no_results"?"No sufficiently verified candidates were found. Try broader requirements.":"No candidates matched the available verified sources."}</div>}
            {!researchMeta && !researchLoading && <div className="research-empty research-empty-start"><span>✳</span><h2>Your partner research starts here.</h2><p>Describe the organisations or expertise you want to find. Matchwork searches the live web and shows supporting source excerpts.</p></div>}
          </>}
          {screen === "Discover" && <>
            <div className="page-heading"><div><p className="eyebrow">LIVE PARTNER DISCOVERY</p><h1>Discover partners.</h1><p className="subheading">No sample directory. Define your event criteria, then search the live public web.</p></div><Button variant="secondary" onClick={()=>go("Event brief")}>Edit criteria ↗</Button></div>
            <section className="panel-card research-search-panel">
              <div className="form-section-title"><span>01</span><div><h3>Discovery criteria</h3><p>Tell Matchwork who you need and where to look.</p></div></div>
              <div className="form-two"><label className="form-field"><span>Event / project</span><input value={brief.name} onChange={e=>update("name",e.target.value)} placeholder="Event name"/></label><label className="form-field"><span>Partner role</span><select value={brief.partnerType} onChange={e=>update("partnerType",e.target.value)}><option value="any">Any role</option><option value="sponsorship">Sponsor</option><option value="mentors">Mentor</option><option value="judges">Judge</option><option value="speakers">Speaker</option><option value="partners">Strategic partner</option></select></label></div>
              <label className="form-field"><span>What is the event about?</span><textarea rows={3} value={brief.description} onChange={e=>update("description",e.target.value)} placeholder="Describe the event, project or opportunity"/></label>
              <div className="form-two"><label className="form-field"><span>Sector / themes</span><input value={brief.sector} onChange={e=>update("sector",e.target.value)} placeholder="AI, cybersecurity, climate…"/></label><label className="form-field"><span>Target audience</span><input value={brief.audience} onChange={e=>update("audience",e.target.value)} placeholder="Students, founders, researchers…"/></label></div>
              <div className="form-two"><label className="form-field"><span>Location / geography</span><input value={brief.location} onChange={e=>update("location",e.target.value)} placeholder="Worldwide, UK, Singapore…"/></label><label className="form-field"><span>What should partners contribute?</span><input value={brief.goals} onChange={e=>update("goals",e.target.value)} placeholder="Funding, judges, speakers, expertise…"/></label></div>
              <div className="research-search-footer"><span>Worldwide search is the default. Add a country, city or region to narrow the results.</span><Button disabled={researchLoading} onClick={()=>{setResearchQuery("");runResearch("");}}>{researchLoading?"Searching…":"Discover suggestions ↗"}</Button></div>
            </section>
            {!researchMeta && <div className="research-empty research-empty-start"><span>✳</span><h2>Your shortlist starts with your criteria.</h2><p>Nothing is recommended or preselected. Matchwork only searches after you submit your criteria.</p></div>}{researchMeta && <div className="research-empty research-empty-start"><span>✳</span><h2>Your live results are ready.</h2><p>Open Research to review extracted profiles and source evidence.</p><Button onClick={()=>go("Research")}>View live results ↗</Button></div>}
          </>}
          {screen === "Organisations" && <>
            <div className="page-heading"><div><p className="eyebrow">YOUR PARTNER DIRECTORY</p><h1>Organisations.</h1><p className="subheading">Get the context you need before making an introduction.</p></div><Button onClick={() => go("Discover")}>＋ Find organisations</Button></div>
            {selectedOrg ? <div className="profile-view"><button className="back-link" onClick={()=>setSelected(null)}>← Back to directory</button><div className="profile-hero"><Avatar org={selectedOrg}/><div><p className="eyebrow">{selectedOrg.type.toUpperCase()}</p><h2>{selectedOrg.name}</h2><p>{selectedOrg.description}</p></div><div className="profile-fit"><strong>{selectedOrg.fit}%</strong><small>ESTIMATED FIT</small></div></div><div className="profile-columns"><section className="panel-card"><h3>Areas of interest</h3><div className="tag-row">{selectedOrg.tags.map((t: string)=><span className="tag" key={t}>{t}</span>)}</div><h3 className="profile-subhead">Potential contribution</h3><p>{selectedOrg.support}</p><h3 className="profile-subhead">Location</h3><p>{selectedOrg.location}</p></section><section className="panel-card"><h3>Match context</h3><p className="profile-copy">This saved prospect may share themes with your event brief. Confirm its current priorities, eligibility and capacity directly before outreach.</p><div className="evidence-box">ⓘ {selectedOrg.evidence}</div>{Array.isArray(selectedOrg.researchSources)&&selectedOrg.researchSources.length>0&&<div className="intelligence-evidence"><h3>Saved source links</h3>{selectedOrg.researchSources.map((source:any)=><p key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title||source.url} ↗</a></p>)}</div>}<div className="profile-actions">{customOrgs.some(o=>o.id===selectedOrg.id) && <><Button variant="secondary" onClick={()=>startEditOrganisation(selectedOrg.id)}>✎ Edit profile</Button><Button variant="quiet" onClick={()=>setDeleteConfirm(selectedOrg.id)}>Delete</Button></>}<Button onClick={()=>save(selectedOrg.id)} variant={saved.includes(selectedOrg.id)?"secondary":"primary"}>{saved.includes(selectedOrg.id)?"♥ In shortlist":"＋ Add to shortlist"}</Button><Button variant="secondary" onClick={()=>draftIntro(selectedOrg.id)}>✉ Draft introduction</Button></div></section></div></div> : <><div className="directory-toolbar"><span>{rankedOrgs.length} prospects in your directory</span><input aria-label="Search saved prospects" placeholder="Search saved prospects…" value={directorySearch} onChange={e=>setDirectorySearch(e.target.value)}/><Button onClick={()=>setShowAddOrg(true)}>＋ Add organisation</Button></div>{rankedOrgs.length===0?<div className="research-empty"><h2>Your directory is empty.</h2><p>Discover partners through live research, then save the prospects you want to pursue.</p><Button onClick={()=>go("Discover")}>Discover partners ↗</Button></div>:<div className="directory-grid">{rankedOrgs.filter(o=>[o.name,o.type,o.location,o.support].join(" ").toLowerCase().includes(directorySearch.toLowerCase())).map(o=><button className="directory-card" key={o.id} onClick={()=>setSelected(o.id)}><div className="directory-card-top"><Avatar org={o}/><span className="directory-arrow">↗</span></div><strong>{o.name}</strong><small>{o.type} · {o.location}</small><p>{o.description}</p><div className="tag-row">{o.tags.slice(0,2).map((t: string)=><span className="tag" key={t}>{t}</span>)}</div><div className="directory-fit"><span>Estimated alignment</span><strong>{o.fit}%</strong></div></button>)}</div>}</>}
            <p className="demo-note"><span>ⓘ</span> Your directory contains only prospects you have saved from research or added yourself.</p>
          </>}

          {screen === "Pipeline" && <>
            <div className="page-heading"><div><p className="eyebrow">RELATIONSHIP MANAGEMENT</p><h1>Partnership pipeline.</h1><p className="subheading">From first shortlist to a confirmed collaboration.</p></div><div className="heading-actions"><Button variant="secondary" onClick={exportPipeline}>↓ Export CSV</Button><Button onClick={()=>go("Discover")}>＋ Add a partner</Button></div></div>
            <div className="mw-pipeline-summary" aria-label="Current pipeline snapshot"><div><strong>{activeCount}</strong><span>Active conversations / outreach</span></div><div><strong>{dueFollowUps}</strong><span>Follow-ups due</span></div><div><strong>{confirmedCount}</strong><span>Marked confirmed</span></div></div><div className="pipeline-board">{(["Shortlisted","Contacted","In conversation","Confirmed"] as Stage[]).map((stage,i)=><section className="pipeline-column" key={stage}><div className="column-heading"><span className={`stage-dot stage-${i}`}/><strong>{stage}</strong><em>{pipeline.filter(o=>stages[o.id]===stage).length}</em></div>{pipeline.filter(o=>stages[o.id]===stage).map(o=><article className="pipeline-card" key={o.id}><div className="pipeline-card-head"><Avatar org={o} small/><button className="row-arrow" onClick={()=>{go("Organisations");setSelected(o.id);}}>↗</button></div><strong>{o.name}</strong><small>{o.type}</small><p>{o.support}</p><button className="pipeline-draft" onClick={()=>draftIntro(o.id)}>✉ Draft introduction</button><label>Contact notes<textarea rows={2} placeholder="Log a reply, meeting or next step..." value={contactNotes[o.id]||""} onChange={e=>setContactNotes(v=>({...v,[o.id]:e.target.value}))}/></label><label>Next follow-up<input type="date" value={followUps[o.id]||""} onChange={e=>setFollowUps(current=>({...current,[o.id]:e.target.value}))}/></label>{isFollowUpDue(followUps[o.id],stages[o.id],localDate()) && <span className="mw-followup-due">Follow-up due</span>}<label>Update stage<select value={stages[o.id]} onChange={e=>setStages(current=>({...current,[o.id]:e.target.value as Stage}))}>{(["Shortlisted","Contacted","In conversation","Confirmed"] as Stage[]).map(s=><option key={s}>{s}</option>)}</select></label></article>)}{!pipeline.some(o=>stages[o.id]===stage)&&<p className="mw-empty-col">No prospects in this stage yet.</p>}</section>)}</div><p className="demo-note"><span>ⓘ</span> Follow-up dates and pipeline stages sync to your Supabase cloud workspace. No outreach has been sent.</p>
          </>}

          {screen === "Settings" && <>
            <div className="page-heading"><div><p className="eyebrow">ACCOUNT & PREFERENCES</p><h1>Settings.</h1><p className="subheading">Manage your workspace, privacy and subscription.</p></div><span className="saved-indicator">{planTier} plan</span></div>
            <section className="panel-card settings-panel"><div className="settings-section-head"><div><h2>Workspace identity</h2><p>Choose the name shown in your sidebar. This is your private workspace, not a shared Manchester Tech Society account.</p></div></div><label className="form-field settings-workspace-name"><span>Workspace name</span><input value={workspaceName} onChange={e=>setWorkspaceName(e.target.value.slice(0,60))} maxLength={60} placeholder="e.g. My organisation workspace"/></label></section>
            <section className="panel-card settings-panel"><div className="settings-section-head"><div><h2>Your subscription</h2><p>Start free. Upgrade through secure Stripe Checkout when you're ready.</p></div><span className="demo-plan-tag">{billing?.configured?"BILLING ENABLED":"BILLING NOT CONFIGURED"}</span></div>
              <div className="plan-grid"><article className={planTier==="Free"?"plan-card selected":"plan-card"}><div className="plan-card-head"><div><p className="eyebrow">STARTER</p><h3>Free</h3></div><strong>£0<span>/month</span></strong></div><ul><li>5 monthly research attempts</li><li>25 saved prospects</li><li>Evidence-backed discovery</li><li>Private partnership pipeline</li></ul>{planTier==="Free"&&<span>Current plan</span>}</article>
              <article className={planTier==="Premium"?"plan-card premium selected":"plan-card premium"}><div className="plan-card-head"><div><p className="eyebrow">PRO</p><h3>Premium</h3></div><strong>£5<span>/month</span></strong></div><p>{billing?.trialUsed?"Monthly subscription":"Three months free for eligible new subscribers, then £5/month."}</p><ul><li>30 monthly research attempts</li><li>Unlimited saved prospects</li><li>CSV export with source links and follow-ups</li><li>Everything in Free</li></ul>{planTier==="Free"&&(!billing?.hasCustomer||["free","canceled","incomplete_expired"].includes(billing.status))&&<Button disabled={!billing?.configured||billingBusy} onClick={()=>void openBilling("checkout")}>{billingBusy?"Opening…":billing?.trialUsed?"Subscribe for £5/month":"Start three-month free trial"}</Button>}{billing?.hasCustomer&&<Button variant="secondary" disabled={!billing.configured||billingBusy} onClick={()=>void openBilling("portal")}>Manage billing ↗</Button>}<small className="trial-note">Card required for trial. Cancel before the trial ends to avoid the first charge. Renews monthly unless cancelled. Global research capacity also applies.</small></article></div>
              <div className="plan-usage"><span>Research attempts used this month</span><strong>{researchUsage.month===new Date().toISOString().slice(0,7)?researchUsage.count:0} / {planTier==="Premium"?30:5}</strong></div><div className="settings-note"><strong>Subscription status: {billing?.status||"Free / loading"}</strong>{billing?.entitledUntil&&<p>{billing.cancelAtPeriodEnd?"Access ends":"Current access until"} {new Date(billing.entitledUntil).toLocaleDateString("en-GB")}.</p>}<p>Access is based on server-verified Stripe subscription status, not a plan selection.</p></div>{billingError&&<p role="alert" className="research-error">{billingError}</p>}
            </section>
            <section className="panel-card settings-panel"><div className="settings-section-head"><div><h2>Privacy & account</h2><p>Review how your workspace information is handled.</p></div></div><div className="settings-note"><strong>Workspace data</strong><p>Your event briefs, saved prospects, notes and subscription status is managed separately; workspace details are stored in your user-scoped workspace. Research sources are public webpages; saved profiles should be verified before outreach.</p><p>Matchwork does not send emails or contact prospects automatically.</p></div><div className="settings-actions"><Button variant="secondary" onClick={()=>setShowPrivacyInfo(v=>!v)}>{showPrivacyInfo?"Hide consent details":"Review consent information"}</Button><Button variant="secondary" onClick={signOut}>Sign out</Button></div>{showPrivacyInfo&&<div className="privacy-detail"><strong>Account consent</strong><p>At sign-up, you agreed that Matchwork may process your account details and the event, prospect and contact information you submit to provide your private workspace and partnership research.</p><p>Your workspace is private to your signed-in account. Matchwork does not sell your information, share your private workspace with other users, or contact prospects on your behalf. Public webpages may be processed to create research summaries. You remain responsible for checking information before outreach.</p><p>To withdraw consent and stop using the workspace, sign out and contact the Matchwork operator to request account/data deletion. A self-service deletion control is not yet available in this demonstration.</p></div>}</section>
          </>}
          {screen === "Event brief" && <>
            <div className="page-heading"><div><p className="eyebrow">MATCHING CONTEXT</p><h1>Shape your brief.</h1><p className="subheading">Give the matching engine the context behind your event and the relationships you want to build.</p></div><span className="saved-indicator">● Changes update your shortlist</span></div>
            <div className="brief-layout"><section className="panel-card brief-form"><div className="form-section-title"><span>01</span><div><h3>Event fundamentals</h3><p>Set the scene for potential partners.</p></div></div><FormField label="Event name"><input value={brief.name} onChange={e=>update("name",e.target.value)}/></FormField><FormField label="What is the event about?"><textarea rows={3} value={brief.description} onChange={e=>update("description",e.target.value)}/></FormField><div className="form-two"><FormField label="Sector / themes"><input value={brief.sector} onChange={e=>update("sector",e.target.value)}/></FormField><FormField label="Audience"><input value={brief.audience} onChange={e=>update("audience",e.target.value)}/></FormField></div><FormField label="Location"><input value={brief.location} onChange={e=>update("location",e.target.value)}/></FormField><div className="form-section-title second"><span>02</span><div><h3>Partnership goals</h3><p>Tell us what a valuable collaboration looks like.</p></div></div><FormField label="Partner type"><select value={brief.partnerType} onChange={e=>update("partnerType",e.target.value)}><option value="sponsorship">Sponsor</option><option value="mentors">Mentor</option><option value="judges">Judge</option><option value="speakers">Speaker</option><option value="partners">Strategic partner</option><option value="any">Any partner</option></select></FormField><FormField label="What would make this partnership valuable?"><textarea rows={4} value={brief.goals} onChange={e=>update("goals",e.target.value)}/></FormField><div className="form-actions"><span>✓ Your changes are reflected in the demo shortlist.</span><Button disabled={researchLoading} onClick={()=>{setResearchQuery("");runResearch("");}}>Discover suggestions ↗</Button></div></section><aside className="brief-aside"><span className="insight-icon">✳</span><h3>Better context. Better connections.</h3><p>Strong briefs explain not only what you need, but why the right organisation would care.</p><div className="brief-tip"><strong>Try being specific</strong><p>Instead of “looking for sponsors”, explain your audience, reach, themes and what partners can contribute.</p></div><p className="insight-disclaimer">OpenRouter ranks candidates against your brief. Scores indicate alignment, not willingness to participate; feedback is not model training.</p></aside></div>
          </>}
        </div>
        {toast && <div className="toast-message" role="status">{toast}</div>}
        {showNotifications && <div className="notification-popover"><div><strong>Workspace activity</strong><button onClick={()=>setShowNotifications(false)}>×</button></div><p>Your workspace is ready.</p><p>{saved.length} organisations currently shortlisted.</p><p>{Object.values(stages).filter(s=>s==="Confirmed").length} partnerships marked confirmed.</p><small>These counts reflect your saved workspace, not independently verified outcomes.</small></div>}
        {showAddOrg && <div className="modal-backdrop" onClick={()=>setShowAddOrg(false)}><section className="composer-modal" role="dialog" aria-modal="true" aria-labelledby="add-org-title" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowAddOrg(false)}>×</button><p className="eyebrow">DEMO DIRECTORY</p><h2 id="add-org-title">Add an organisation.</h2><p className="composer-subtitle">Create a cloud workspace record. It is not a verified partner profile.</p><label className="form-field"><span>Organisation name *</span><input value={newOrg.name} onChange={e=>setNewOrg(v=>({...v,name:e.target.value}))} placeholder="e.g. Northern Innovation Studio"/></label><div className="form-two"><label className="form-field"><span>Category</span><select value={newOrg.type} onChange={e=>setNewOrg(v=>({...v,type:e.target.value}))}>{["Technology","Sustainability","Entrepreneurship","Research & AI","Public impact","Community","Creative"].map(x=><option key={x}>{x}</option>)}</select></label><label className="form-field"><span>Location</span><input value={newOrg.location} onChange={e=>setNewOrg(v=>({...v,location:e.target.value}))}/></label></div><label className="form-field"><span>Description *</span><textarea rows={3} value={newOrg.description} onChange={e=>setNewOrg(v=>({...v,description:e.target.value}))} placeholder="What does this organisation do?"/></label><label className="form-field"><span>Areas of interest (comma-separated)</span><input value={newOrg.tags} onChange={e=>setNewOrg(v=>({...v,tags:e.target.value}))}/></label><label className="form-field"><span>Potential support</span><select value={newOrg.support} onChange={e=>setNewOrg(v=>({...v,support:e.target.value}))}>{["Sponsorship · Mentors","Mentors · Speakers","Judges · Speakers","Sponsorship · Judges","Strategic partners · Workshops"].map(x=><option key={x}>{x}</option>)}</select></label><div className="composer-actions"><Button variant="secondary" onClick={()=>setShowAddOrg(false)}>Cancel</Button><Button onClick={addOrganisation}>Add organisation</Button></div></section></div>}
        {deleteConfirm && <div className="modal-backdrop" onClick={()=>setDeleteConfirm(null)}><section className="composer-modal confirm-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><p className="eyebrow">CONFIRM ACTION</p><h2>Delete this saved profile?</h2><p className="composer-subtitle">This removes the profile, shortlist entry, pipeline stage and local notes from your workspace. It cannot be undone.</p><div className="composer-actions"><Button variant="secondary" onClick={()=>setDeleteConfirm(null)}>Cancel</Button><Button onClick={()=>deleteOrganisation(deleteConfirm)}>Delete profile</Button></div></section></div>}
        {composerOrg && <div className="modal-backdrop" onClick={()=>{setComposerOrg(null);setResearchDraftMeta(null);}}><section className="composer-modal" role="dialog" aria-modal="true" aria-labelledby="composer-title" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>{setComposerOrg(null);setResearchDraftMeta(null);}}>×</button><p className="eyebrow">OUTREACH WORKSPACE</p><h2 id="composer-title">Start a conversation.</h2><p className="composer-subtitle">Review the recipient, purpose and source context before using this draft.</p>{researchDraftMeta&&<><div className="evidence-box"><strong>To:</strong> {researchDraftMeta.to}<br/><strong>Subject:</strong> {researchDraftMeta.subject}<br/><strong>Purpose:</strong> {researchDraftMeta.purpose}<br/><strong>Context:</strong> {researchDraftMeta.context}</div></>}<label className="form-field"><span>Message draft</span><textarea rows={12} value={draftMessage} onChange={e=>setDraftMessage(e.target.value)}/></label><div className="composer-actions"><Button variant="secondary" onClick={()=>{setComposerOrg(null);setResearchDraftMeta(null);}}>Close</Button><Button variant="secondary" onClick={()=>{const to=researchDraftMeta?.to||"";if(to.includes("@")){window.location.href="mailto:"+to+"?subject="+encodeURIComponent(researchDraftMeta?.subject||"Partnership enquiry")+"&body="+encodeURIComponent(draftMessage);}else if(/^https?:\/\//i.test(to)){window.open(to,"_blank","noopener,noreferrer");}else{notify("No public email was found. Open the source website and use its contact route.");}}}>Open in email / contact ↗</Button><Button onClick={copyDraft}>Copy message</Button></div><p className="composer-disclaimer">Nothing is sent from Matchwork. Recipient details and claims must be checked before sending. This is an editable draft only.</p></section></div>}
      </section>
    </main>
  );
}

function Metric({label,value,note,icon}:{label:string;value:string;note:string;icon:string}) { return <div className="metric-card"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></div>; }
function FormField({label,children}:{label:string;children:React.ReactNode}) { return <label className="form-field"><span>{label}</span>{children}</label>; }
