// Report configuration presence only, never secret values.
const {loadEnvConfig}=require("@next/env");
loadEnvConfig(process.cwd());
const vars=["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","STRIPE_SECRET_KEY","STRIPE_PRICE_ID","STRIPE_WEBHOOK_SECRET","APP_URL"];
for(const key of vars)console.log((process.env[key]?.trim()?"SET     ":"MISSING ")+key);
console.log((process.env.open_router_key||process.env.OPENROUTER_API_KEY||process.env.OPEN_ROUTER_KEY?"SET     ":"MISSING ")+"OpenRouter key");
console.log("SMS: "+(process.env.NEXT_PUBLIC_PHONE_AUTH_ENABLED==="true"?"enabled in UI":"disabled"));
console.log("Stripe: "+(/^[sr]k_test_/.test(process.env.STRIPE_SECRET_KEY||"")?"test mode":/^[sr]k_live_/.test(process.env.STRIPE_SECRET_KEY||"")?"LIVE KEY — do not use locally":"not configured"));
