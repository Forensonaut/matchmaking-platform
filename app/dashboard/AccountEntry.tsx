"use client";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";

export default function AccountEntry({client,onGoogle,error:parentError}:{client:SupabaseClient;onGoogle:()=>Promise<void>;error:string}) {
  const [method,setMethod]=useState<"email"|"phone">("email");
  const [identity,setIdentity]=useState("");
  const [code,setCode]=useState("");
  const [sent,setSent]=useState(false);
  const [accepted,setAccepted]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit() {
    if(busy||!accepted) return;
    const value=identity.trim();
    if(!value || (method==="phone"&&!/^\+[1-9]\d{7,14}$/.test(value))) {setError("Enter a valid email or international phone number (+44…).");return;}
    setBusy(true);setError("");
    try {
      localStorage.setItem("matchwork_privacy_consent_pending","true");
      const result=sent
        ? await client.auth.verifyOtp(method==="email"?{email:value,token:code.trim(),type:"email"}:{phone:value,token:code.trim(),type:"sms"})
        : await client.auth.signInWithOtp(method==="email"?{email:value,options:{emailRedirectTo:window.location.origin+"/dashboard"}}:{phone:value});
      if(result.error) throw result.error;
      if(!sent)setSent(true);
    } catch(e) {setError(e instanceof Error?e.message:"Sign-in failed. Check your details and try again.");}
    finally {setBusy(false);}
  }
  return <main className="mw-auth-v2"><aside className="mw-auth-art"><Link href="/" className="mw-auth-brand">m<span>.</span> matchwork</Link><div><p>PARTNERSHIP INTELLIGENCE</p><h1>Good events.<br/>Great connections.</h1><p>Research with evidence. Build your network. Turn promising leads into real conversations.</p><div className="mw-auth-orbit" aria-hidden="true"><i/><i/><i/><b>m.</b></div></div><small>Private workspaces · Worldwide research · You control outreach</small></aside><section className="mw-auth-form"><Link href="/" className="mw-back">← Back to Matchwork</Link><h2>Welcome to Matchwork.</h2><p>Sign in or create your account.</p><label className="mw-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I have read the <Link href="/privacy" target="_blank">privacy notice</Link> and agree to processing my account and workspace data.</span></label><button className="mw-google" disabled={!accepted||busy} onClick={()=>{localStorage.setItem("matchwork_privacy_consent_pending","true");void onGoogle();}}><span aria-hidden="true">G</span> Continue with Google</button><div className="mw-auth-divider">or continue with</div><div className="mw-auth-tabs">{(["email","phone"] as const).map(m=><button type="button" key={m} aria-pressed={method===m} disabled={busy} onClick={()=>{setMethod(m);setIdentity("");setCode("");setSent(false);setError("");}}>{m==="email"?"Email":"Phone (SMS)"}</button>)}</div><form onSubmit={e=>{e.preventDefault();void submit();}}><label>{method==="email"?"Email address":"International phone number"}<input type={method==="email"?"email":"tel"} autoComplete={method==="email"?"email":"tel"} placeholder={method==="email"?"you@example.com":"+44 7700 900000"} value={identity} onChange={e=>setIdentity(e.target.value.replace(method==="phone"?/\s/g:/^$/g,""))} disabled={sent||busy} required/></label>{sent&&<><p className="mw-otp-note">{method==="email"?"Check your inbox for a code or sign-in link.":"Check your messages for a one-time code."}</p><label>Verification code<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" required/></label><button type="button" className="mw-back" disabled={busy} onClick={()=>{setSent(false);setCode("");}}>Change details or resend</button></>}<button className="mw-auth-submit" type="submit" disabled={!accepted||busy}>{busy?"Please wait…":sent?"Verify and sign in":"Send sign-in code"} ↗</button></form>{(error||parentError)&&<p role="alert" className="mw-auth-error">{error||parentError}</p>}<small>SMS availability depends on the configured authentication provider.</small></section></main>;
}
