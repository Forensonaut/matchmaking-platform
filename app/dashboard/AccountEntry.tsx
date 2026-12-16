"use client";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { normalizeIdentity, authErrorMessage, isOtp } from "@/lib/auth-flow";

const phoneEnabled=process.env.NEXT_PUBLIC_PHONE_AUTH_ENABLED==="true";
export default function AccountEntry({client,onGoogle,error:parentError}:{client:SupabaseClient;onGoogle:()=>Promise<void>;error:string}) {
  const [method,setMethod]=useState<"email"|"phone">("email");
  const [identity,setIdentity]=useState("");
  const [destination,setDestination]=useState("");
  const [code,setCode]=useState("");
  const [accepted,setAccepted]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [retryAt,setRetryAt]=useState(0);
  const [clock,setClock]=useState(0);
  const lock=useRef(false);
  const codeInput=useRef<HTMLInputElement>(null);
  const remaining=Math.max(0,Math.ceil((retryAt-clock)/1000));
  useEffect(()=>{if(!retryAt)return;const timer=window.setInterval(()=>setClock(Date.now()),1000);return()=>window.clearInterval(timer);},[retryAt]);
  useEffect(()=>{if(destination)codeInput.current?.focus();},[destination]);
  function rememberConsent(){localStorage.setItem("matchwork_privacy_consent_pending","true");}
  async function sendCode(resend=false) {
    if(lock.current||!accepted||remaining>0)return;
    const value=resend?destination:normalizeIdentity(method,identity);
    if(!value){setError(method==="email"?"Enter a valid email address.":"Enter an international number, e.g. +447700900000.");return;}
    lock.current=true;setBusy(true);setError("");
    try{
      rememberConsent();
      const result=await client.auth.signInWithOtp(method==="email"
        ?{email:value,options:{shouldCreateUser:true,emailRedirectTo:window.location.origin+"/dashboard"}}
        :{phone:value,options:{shouldCreateUser:true}});
      if(result.error)throw result.error;
      setDestination(value);setCode("");const now=Date.now();setClock(now);setRetryAt(now+60000);
    }catch(e){setError(authErrorMessage(e));}finally{lock.current=false;setBusy(false);}
  }
  async function verify(){
    if(lock.current||!accepted||!destination)return;
    if(!isOtp(code)){setError("Enter the verification code from your latest message.");return;}
    lock.current=true;setBusy(true);setError("");
    try{
      const result=await client.auth.verifyOtp(method==="email"
        ?{email:destination,token:code.trim(),type:"email"}
        :{phone:destination,token:code.trim(),type:"sms"});
      if(result.error)throw result.error;
      if(!result.data.session)throw new Error("No session returned. Request a new code.");
    }catch(e){setError(authErrorMessage(e));}finally{lock.current=false;setBusy(false);}
  }
  async function google(){
    if(lock.current||!accepted)return;lock.current=true;setBusy(true);setError("");
    try{rememberConsent();await onGoogle();}catch(e){setError(authErrorMessage(e));}finally{lock.current=false;setBusy(false);}
  }
  return <main className="mw-auth-v2"><aside className="mw-auth-art"><Link href="/" className="mw-auth-brand">m<span>.</span> matchwork</Link><div><p>PARTNERSHIP INTELLIGENCE</p><h1>Good events.<br/>Great connections.</h1><p>Research with evidence. Build your network. Turn promising leads into real conversations.</p><div className="mw-auth-orbit" aria-hidden="true"><i/><i/><i/><b>m.</b></div></div><small>Private workspaces · Worldwide research · You control outreach</small></aside><section className="mw-auth-form"><Link href="/" className="mw-back">← Back to Matchwork</Link><h2>{destination?"Check your "+(method==="email"?"inbox.":"messages."):"Welcome to Matchwork."}</h2><p>{destination?"Enter the code sent to "+destination+".":"Sign in or create your account without a password."}</p>
    {!destination&&<><label className="mw-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I have read the <Link href="/privacy" target="_blank">privacy notice</Link> and agree to processing my account and workspace data.</span></label><button type="button" className="mw-google" disabled={!accepted||busy} onClick={()=>void google()}><span aria-hidden="true">G</span> Continue with Google</button><div className="mw-auth-divider">or continue with</div><div className="mw-auth-tabs">{(["email","phone"] as const).map(m=><button type="button" key={m} aria-pressed={method===m} disabled={busy||(m==="phone"&&!phoneEnabled)} title={m==="phone"&&!phoneEnabled?"SMS sign-in is not enabled yet":undefined} onClick={()=>{setMethod(m);setIdentity("");setError("");}}>{m==="email"?"Email":phoneEnabled?"Phone (SMS)":"Phone · coming soon"}</button>)}</div></>}
    <form onSubmit={e=>{e.preventDefault();void(destination?verify():sendCode());}}>
      {destination?<><label>Verification code<input ref={codeInput} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,10))} autoComplete="one-time-code" inputMode="numeric" placeholder="Enter your code" required disabled={busy}/></label><p className="mw-otp-note">{method==="email"?"If you received a sign-in link instead of a code, the email template has not been switched to OTP yet. Open the link only if it returns to the environment you intended, or ask the operator to enable email codes.":"Only the latest code is valid. Do not share it."}</p><button className="mw-auth-submit" type="submit" disabled={busy||!isOtp(code)}>{busy?"Verifying…":"Verify and sign in"} ↗</button><div className="mw-auth-recovery"><button type="button" className="mw-back" disabled={busy} onClick={()=>{setDestination("");setCode("");setError("");}}>Change {method}</button><button type="button" className="mw-back" disabled={busy||remaining>0} onClick={()=>void sendCode(true)}>{remaining>0?"Resend in "+remaining+"s":"Resend code"}</button></div></>:<><label>{method==="email"?"Email address":"International phone number"}<input type={method==="email"?"email":"tel"} autoComplete={method==="email"?"email":"tel"} placeholder={method==="email"?"you@example.com":"+44 7700 900000"} value={identity} onChange={e=>setIdentity(e.target.value)} disabled={busy} required/></label><button className="mw-auth-submit" type="submit" disabled={!accepted||busy||remaining>0}>{busy?"Sending…":remaining>0?"Try again in "+remaining+"s":"Send sign-in code"} ↗</button></>}
    </form>{(error||parentError)&&<p role="alert" className="mw-auth-error">{error||parentError}</p>}{!destination&&<small>Email codes require the configured Supabase templates. SMS is available only after a provider is enabled.</small>}</section></main>;
}
