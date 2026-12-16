import { createHmac, timingSafeEqual } from "node:crypto";
import { adminDatabase } from "./supabase/admin";
type StripeObject = Record<string, any>;
export function billingConfigured() {
  const key=process.env.STRIPE_SECRET_KEY||"";
  const live=key.startsWith("sk_live_")||key.startsWith("rk_live_");
  const test=key.startsWith("sk_test_")||key.startsWith("rk_test_");
  const production=process.env.VERCEL_ENV==="production";
  return Boolean((live&&production&&process.env.BILLING_ALLOW_LIVE==="true"||test&&!production) && process.env.STRIPE_PRICE_ID && process.env.STRIPE_WEBHOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.APP_URL);
}
export function appUrl() {
  const url=new URL(process.env.APP_URL || "");
  if(url.protocol!=="https:" && !(url.protocol==="http:" && ["localhost","127.0.0.1"].includes(url.hostname))) throw new Error("Invalid APP_URL");
  return url.origin;
}
export async function stripe(path:string, values?:Record<string,string>, idempotency?:string):Promise<StripeObject> {
  const secret=process.env.STRIPE_SECRET_KEY;
  if(!secret) throw new Error("Billing is not configured.");
  const response=await fetch("https://api.stripe.com/v1/"+path,{
    method:values?"POST":"GET",
    headers:{Authorization:"Bearer "+secret,"Stripe-Version":"2024-06-20",...(values?{"Content-Type":"application/x-www-form-urlencoded"}:{}),...(idempotency?{"Idempotency-Key":idempotency}:{})},
    body:values?new URLSearchParams(values):undefined,cache:"no-store",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok) { console.error("Stripe request failed",response.status,path.split("?")[0]); throw new Error("Billing provider unavailable. Please try again."); }
  return response.json();
}
export function isPremium(row:StripeObject|null|undefined,now=Date.now()) {
  return Boolean(row && ["active","trialing"].includes(row.status) && Date.parse(row.entitled_until||"")>now);
}
export function threeMonthTrial(start:Date):number {
  const end=new Date(start);
  const day=end.getUTCDate();
  end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+3);
  const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();
  end.setUTCDate(Math.min(day,last));
  return Math.floor(end.getTime()/1000);
}
export function validStripeSignature(body:string, header:string, secret:string, now=Date.now()) {
  const fields=header.split(",").map(part=>part.split("="));
  const t=fields.find(([key])=>key==="t")?.[1];
  if(!t || !/^\d+$/.test(t) || Math.abs(now/1000-Number(t))>300) return false;
  const expected=createHmac("sha256",secret).update(t+"."+body).digest();
  return fields.filter(([key])=>key==="v1").some(([,hex])=>/^[a-f0-9]{64}$/i.test(hex||"")&&timingSafeEqual(expected,Buffer.from(hex,"hex")));
}
export async function billingRow(uid:string) {
  const db=adminDatabase();
  const {data,error}=await db.from("billing_accounts").select("*").eq("user_id",uid).maybeSingle();
  if(error)throw new Error("Billing storage unavailable.");
  return data;
}
export async function ensureCustomer(uid:string,email?:string) {
  const db=adminDatabase();
  const row=await billingRow(uid);
  if(row?.stripe_customer_id)return row.stripe_customer_id as string;
  // Stable customer creation key prevents duplicates on concurrent checkout requests.
  const customer=await stripe("customers",{"metadata[user_id]":uid,...(email?{email}: {})},"matchwork-customer-"+uid);
  if(typeof customer.id!=="string")throw new Error("Billing customer creation failed.");
  const {error}=await db.from("billing_accounts").upsert({user_id:uid,stripe_customer_id:customer.id},{onConflict:"user_id"});
  if(error)throw new Error("Billing storage unavailable.");
  return customer.id as string;
}
export async function syncCustomer(customerId:string) {
  const db=adminDatabase();
  const {data:row,error}=await db.from("billing_accounts").select("*").eq("stripe_customer_id",customerId).maybeSingle();
  if(error)throw new Error("Billing storage unavailable.");
  if(!row)return null;
  const startedAt=new Date().toISOString();
  const list=await stripe("subscriptions?"+new URLSearchParams({customer:customerId,status:"all",limit:"100"}));
  const subs=Array.isArray(list.data)?list.data:[];
  const price=process.env.STRIPE_PRICE_ID;
  const relevant=subs.filter((s:StripeObject)=>s.items?.data?.some((i:StripeObject)=>i.price?.id===price));
  const periodEnd=(s:StripeObject)=>s.status==="trialing"?Number(s.trial_end||0):Number(s.current_period_end||s.items?.data?.[0]?.current_period_end||0);
  const valid=relevant.filter((s:StripeObject)=>["active","trialing"].includes(s.status)&&periodEnd(s)*1000>Date.now()).sort((a:StripeObject,b:StripeObject)=>periodEnd(b)-periodEnd(a));
  const current=valid[0]||relevant.find((s:StripeObject)=>!["canceled","incomplete_expired"].includes(s.status))||relevant[0];
  const status=current?.status||"free";
  const end=current?periodEnd(current):0;
  const fields={status,entitled_until:end>0?new Date(end*1000).toISOString():null,stripe_subscription_id:current?.id||null,trial_used:Boolean(row.trial_used||relevant.length||list.has_more),cancel_at_period_end:Boolean(current?.cancel_at_period_end)};
  const {error:writeError}=await db.rpc("sync_billing_snapshot",{p_user_id:row.user_id,p_snapshot:fields,p_started_at:startedAt});
  if(writeError)throw new Error("Billing state could not be saved.");
  return billingRow(row.user_id);
}
export async function createCheckout(uid:string,email?:string) {
  const priceId=process.env.STRIPE_PRICE_ID!;
  const price=await stripe("prices/"+encodeURIComponent(priceId));
  if(price.currency!=="gbp"||price.unit_amount!==500||price.recurring?.interval!=="month"||price.recurring?.interval_count!==1||!price.active) throw new Error("Billing price must be active at £5 per month.");
  const customer=await ensureCustomer(uid,email);
  const row=await syncCustomer(customer);
  if(!row)throw new Error("Billing account unavailable.");
  if(!["free","canceled","incomplete_expired"].includes(row.status)) throw new Error("Manage your existing subscription in the billing portal.");
  const open=await stripe("checkout/sessions?"+new URLSearchParams({customer,status:"open",limit:"10"}));
  const existing=open.data?.find((session:StripeObject)=>session.mode==="subscription"&&session.url);
  if(existing)return existing.url as string;
  const db=adminDatabase();
  const {data:claim,error}=await db.rpc("claim_billing_checkout",{p_user_id:uid});
  if(error||!claim?.nonce||!claim?.started_at) throw new Error("Checkout could not be reserved.");
  const started=new Date(claim.started_at);
  const expires=Math.floor(started.getTime()/1000)+3600;
  const session=await stripe("checkout/sessions",{
    mode:"subscription",customer, "line_items[0][price]":priceId,"line_items[0][quantity]":"1",
    success_url:appUrl()+"/dashboard?billing=success",cancel_url:appUrl()+"/dashboard?billing=cancelled",
    client_reference_id:uid, "subscription_data[metadata][user_id]":uid, "metadata[user_id]":uid,
    payment_method_collection:"always",expires_at:String(expires),
    ...(row.trial_used?{}:{"subscription_data[trial_end]":String(threeMonthTrial(started))})
  },"matchwork-checkout-"+claim.nonce);
  if(typeof session.url!=="string")throw new Error("Checkout link unavailable.");
  return session.url;
}
