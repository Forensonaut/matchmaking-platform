import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase/auth";
import { billingConfigured, billingRow, isPremium, syncCustomer, createCheckout, stripe, appUrl } from "@/lib/billing";
export const runtime="nodejs";
export const maxDuration=60;
export const dynamic="force-dynamic";
export async function GET(req:NextRequest) {
  const user=await getAuthenticatedUser(req);
  if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  try {
    const configured=billingConfigured();
    if(!process.env.SUPABASE_SERVICE_ROLE_KEY)return NextResponse.json({configured:false,plan:"Free",status:"free",trialUsed:false,entitledUntil:null,cancelAtPeriodEnd:false});
    let row=await billingRow(user.id);
    if(configured && row?.stripe_customer_id)row=await syncCustomer(row.stripe_customer_id);
    return NextResponse.json({configured,plan:isPremium(row)?"Premium":"Free",status:row?.status||"free",trialUsed:Boolean(row?.trial_used),entitledUntil:row?.entitled_until||null,cancelAtPeriodEnd:Boolean(row?.cancel_at_period_end),hasCustomer:Boolean(row?.stripe_customer_id)});
  }catch(error){console.error("Billing status unavailable",error instanceof Error?error.message:"unknown");return NextResponse.json({error:"Billing status unavailable. Try again."},{status:503});}
}
export async function POST(req:NextRequest) {
  const user=await getAuthenticatedUser(req);
  if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
  if(!billingConfigured())return NextResponse.json({error:"Payments have not been enabled yet."},{status:503});
  try {
    const body=await req.json();
    if(body?.action==="checkout") return NextResponse.json({url:await createCheckout(user.id,user.email)});
    if(body?.action==="portal") {
      const row=await billingRow(user.id);
      if(!row?.stripe_customer_id)return NextResponse.json({error:"No billing account yet."},{status:400});
      const session=await stripe("billing_portal/sessions",{customer:row.stripe_customer_id,return_url:appUrl()+"/dashboard?billing=return"});
      return NextResponse.json({url:session.url});
    }
    return NextResponse.json({error:"Invalid billing action."},{status:400});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Billing unavailable."},{status:400});}
}
