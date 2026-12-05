export type EventBrief = { name:string; description:string; sector:string; audience:string; location:string; partnerType:string; goals:string };
const partners: any[] = [];
const tokens=(s:string)=>new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(x=>x.length>2));
function overlap(q:string, terms:readonly string[]) { const a=tokens(q), b=tokens(terms.join(" ")); if(!a.size)return 0; let hits=0; a.forEach(x=>{if(b.has(x))hits++}); return Math.min(1,hits/Math.max(3,Math.min(a.size,8))); }
export function rankPartners(brief:EventBrief) {
 return partners.filter(p=>brief.partnerType==="any"||p.support.includes(brief.partnerType as never)).map(p=>{
  const sector=overlap([brief.sector,brief.description,brief.goals].join(" "),p.sectors);
  const audience=overlap(brief.audience,p.audiences);
  const location=overlap(brief.location,p.locations);
  const role=brief.partnerType==="any"?0.5:p.support.includes(brief.partnerType as never)?1:0;
  const score=Math.round((sector*0.45+audience*0.25+location*0.15+role*0.15)*100);
  return {...p,score,reasons:[sector>0.2?"Relevant sector or theme overlap":"Sector fit needs validation",audience>0.2?"Audience alignment":"Audience fit needs validation",location>0.2?"Geographic relevance":"Location compatibility unconfirmed",role===1?"Profile lists requested partner type":"Partner role needs validation"]};
 }).sort((a,b)=>b.score-a.score);
}