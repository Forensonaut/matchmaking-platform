import { NextRequest, NextResponse } from "next/server";
import { validStripeSignature, syncCustomer, billingConfigured } from "@/lib/billing";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(req:NextRequest) {
  const secret=process.env.STRIPE_WEBHOOK_SECRET;
  if(!secret||!billingConfigured())return NextResponse.json({error:"Webhook unavailable."},{status:503});
  const body=await req.text();
  if(!validStripeSignature(body,req.headers.get("stripe-signature")||"",secret))return NextResponse.json({error:"Invalid signature."},{status:400});
  try {
    const event=JSON.parse(body);
    const live=process.env.VERCEL_ENV==="production";
    if(event.livemode!==live)return NextResponse.json({error:"Wrong Stripe environment."},{status:400});
    if(event.type==="checkout.session.completed"||event.type.startsWith("customer.subscription.")||event.type==="invoice.paid"||event.type==="invoice.payment_failed"){
      const customer=event.data?.object?.customer;
      if(typeof customer==="string")await syncCustomer(customer);
    }
    return NextResponse.json({received:true});
  }catch(e){console.error("Billing webhook processing failed",e instanceof Error?e.message:"unknown");return NextResponse.json({error:"Webhook processing failed."},{status:500});}
}
