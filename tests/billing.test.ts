import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import { isPremium, threeMonthTrial, validStripeSignature } from "../lib/billing";
test("trial lasts three calendar months, clamping end-of-month dates",()=>{
  assert.equal(new Date(threeMonthTrial(new Date("2026-01-31T10:00:00Z"))*1000).toISOString(),"2026-04-30T10:00:00.000Z");
  assert.equal(new Date(threeMonthTrial(new Date("2026-12-08T10:00:00Z"))*1000).toISOString(),"2027-03-08T10:00:00.000Z");
});
test("only active and unexpired trialing entitlements unlock premium",()=>{
  const now=Date.parse("2026-12-08T10:00:00Z");
  assert.equal(isPremium({status:"trialing",entitled_until:"2027-03-08T10:00:00Z"},now),true);
  assert.equal(isPremium({status:"past_due",entitled_until:"2027-03-08T10:00:00Z"},now),false);
  assert.equal(isPremium({status:"active",entitled_until:"2026-12-07T10:00:00Z"},now),false);
});
test("webhook signatures reject tampering and expired timestamps",()=>{
  const body='{"type":"invoice.paid"}', secret="test-secret", t=1760000000;
  const sig=createHmac("sha256",secret).update(t+"."+body).digest("hex");
  const header="t="+t+",v1="+sig;
  assert.equal(validStripeSignature(body,header,secret,t*1000),true);
  assert.equal(validStripeSignature(body+" ",header,secret,t*1000),false);
  assert.equal(validStripeSignature(body,header,secret,(t+301)*1000),false);
});
