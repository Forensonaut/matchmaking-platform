export type EventBrief = { name:string; description:string; sector:string; audience:string; location:string; partnerType:string; goals:string };
const partners = [
{id:"northstar",name:"Northstar Cloud",category:"Technology",description:"Cloud infrastructure company supporting developer communities and technical education.",sectors:["technology","cloud","software","developer","computing"],audiences:["students","developers","startups"],locations:["uk","manchester"],support:["sponsorship","mentors","speakers"]},
{id:"greengrid",name:"GreenGrid Energy",category:"Sustainability",description:"Clean energy organisation interested in climate innovation and sustainability.",sectors:["sustainability","climate","energy","environment","innovation"],audiences:["students","startups","researchers"],locations:["uk","manchester"],support:["sponsorship","judges","mentors"]},
{id:"founders",name:"Founders Network",category:"Entrepreneurship",description:"Community of founders and operators supporting student entrepreneurs.",sectors:["startup","entrepreneurship","business","innovation","venture"],audiences:["students","founders","startups"],locations:["uk","manchester"],support:["mentors","judges","speakers"]},
{id:"data",name:"Data Science Collective",category:"Research & AI",description:"Practitioners and researchers in data science, machine learning and responsible AI.",sectors:["data","ai","machine learning","research","computing"],audiences:["students","researchers","developers"],locations:["uk","manchester"],support:["speakers","judges","mentors"]},
{id:"civic",name:"Civic Futures",category:"Public Impact",description:"Public-interest innovation group working on digital inclusion and civic technology.",sectors:["civic","public impact","digital inclusion","social good","technology"],audiences:["students","communities","researchers"],locations:["uk"],support:["judges","speakers","partners"]}
] as const;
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