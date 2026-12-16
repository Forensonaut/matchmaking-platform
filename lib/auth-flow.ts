export function normalizeIdentity(method:"email"|"phone",raw:string):string|null {
  const value=raw.trim();
  if(method==="email")return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value.length<=254?value.toLowerCase():null;
  const phone=value.replace(/[\s()-]/g,"");
  return /^\+[1-9]\d{7,14}$/.test(phone)?phone:null;
}
export function isOtp(code:string){return /^\d{6,10}$/.test(code.trim());}
export function authErrorMessage(error:unknown):string{
  const e=error as {code?:string;status?:number;message?:string};
  if(e?.code==="otp_expired"||/expired|invalid.*(otp|token)/i.test(e?.message||""))return "That code is invalid or expired. Request a fresh code and use the latest message.";
  if(e?.status===429||/rate limit|security purposes|too many/i.test(e?.message||""))return "Too many requests. Wait a minute before trying again. Email or SMS delivery limits may require more time.";
  if(/provider.*disabled|unsupported provider|phone.*disabled/i.test(e?.message||""))return "This sign-in method is not enabled. Try Google or email.";
  return e?.message||"Sign-in could not be completed. Try again.";
}
