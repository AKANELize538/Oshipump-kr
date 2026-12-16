import { type Analysis, type Creator, type EventSignal, type Feed, SUPPLY, computeInitialBaseCents, hash, tierForBase } from './data';
export { computeInitialBaseCents, tierForBase };
export const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export const cash=(cents:number)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);
export const signed=(v:number)=>`${v>=0?'+':''}${v.toFixed(2)}%`;
export type Signal=EventSignal;
export function tag(title:string):Signal {
 if (/cancell?ed|hiatus|delay|postpon|break\b|중단|휴방|연기|延期|休止/i.test(title)) return 'Bearish';
 if (/premiere|collab|debut|original|cover|release|announc|신곡|합방|공개|歌って|新曲|コラボ|初配信|生誕/i.test(title)) return 'Bullish';
 return 'Neutral';
}
export function demoAnalysis(c:Creator,f?:Feed,now=Date.now()):Analysis {
 const items=f?.items||[], h=hash(c.id);
 const fresh=items.filter(i=>{const age=now-Date.parse(i.published);return age>=0&&age<=48*3600000});
 const weight=fresh.reduce((s,i)=>s+(tag(i.title)==='Bullish'?7:tag(i.title)==='Bearish'?-10:1),0);
 const debutBoost=c.isDebut?12:0;
 const hype=clamp(42+h%25+Math.min(fresh.length,5)*3+weight+debutBoost,0,100);
 const change=Math.round(clamp((hype-67)*.62+(h%9-4)*.61,-65,65)*100)/100;
 const comment=c.isDebut?'신규 데뷔 버튜버 자동 상장! 데뷔 방송 열기가 모의 차트에 반영되고 있어요.':hype>=75?'Premiere gravity is real in the sim. Clip squad showed up.':hype<=56?'Quiet feed, quieter paper tape. The oshis can rest.':'Steady fan energy. Schedule watchers are holding the watchlist.';
 return {hype,change,comment};
}
export function parseAnalysis(raw:unknown):Analysis|null {
 if(!raw||typeof raw!=='object')return null;
 const a=raw as Record<string,unknown>;
 if(typeof a.hype!=='number'||!Number.isFinite(a.hype)||typeof a.change!=='number'||!Number.isFinite(a.change)||typeof a.comment!=='string'||!a.comment.trim())return null;
 return {hype:Math.round(clamp(a.hype,0,100)),change:Math.round(clamp(a.change,-65,65)*100)/100,comment:a.comment.trim().replace(/\s+/g,' ').slice(0,180),...(Array.isArray(a.tags)?{tags:a.tags.slice(0,8).map(t=>t==='Bullish'||t==='Bearish'||t==='Neutral'?t:null)}:{})};
}
export function price(c:Creator,change:number){return Math.max(1,Math.round(c.base*(1+change/100)))}
export function marketCap(priceCents:number){return (priceCents/100)*SUPPLY}
export function curve(hype:number,target:number){return Math.round(clamp(hype/target*100,0,100))}
export type Range='1H'|'24H'|'7D'|'30D';
export const SECONDS:Record<Range,number>={'1H':3600,'24H':86400,'7D':604800,'30D':2592000};
export function series(c:Creator,a:Analysis,range:Range,n=60):number[]{
 const current=price(c,a.change), seed=hash(c.id+range);
 const origin=range==='24H'?c.base:range==='1H'?current*(.99+(seed%17-8)*.003):c.base*(.88+(seed%45)*.004);
 return Array.from({length:n},(_,i)=>{
  const t=i/(n-1), wave=(Math.sin(t*19+(seed%91))*.029+Math.cos(t*45+(seed%19))*.018+((hash(c.id+range+i)%61)/60-.5)*.038)*Math.sin(Math.PI*t);
  return Math.max(1,Math.round(origin+(current-origin)*t+wave*c.base));
 });
}
export type Position={qty:number; basis:number};
export type Fill={ticker:string; side:'buy'|'sell'; qty:number; price:number; at:number};
export type Wallet={cash:number; positions:Record<string,Position>; fills:Fill[]};
export const START=100_000;
export const newWallet=():Wallet=>({cash:START,positions:{},fills:[]});
export function sizeFor(w:Wallet,ticker:string,p:number,side:Fill['side'],fraction:number) {
 if(!Number.isSafeInteger(p)||p<=0)return 0;
 return Math.floor(side==='buy'?w.cash*clamp(fraction,0,1)/p:(w.positions[ticker]?.qty||0)*clamp(fraction,0,1));
}
export function trade(w:Wallet,ticker:string,p:number,side:Fill['side'],qty:number,at=Date.now()):{wallet:Wallet;error?:string} {
 if(!/^[A-Z][A-Z0-9]{1,9}$/.test(ticker)||!Number.isSafeInteger(qty)||qty<=0||!Number.isSafeInteger(p)||p<=0||!Number.isSafeInteger(qty*p)) return {wallet:w,error:'Enter a valid whole-unit quantity.'};
 const cost=p*qty, pos=w.positions[ticker]||{qty:0,basis:0};
 if(side==='buy'&&cost>w.cash)return {wallet:w,error:'Not enough virtual points.'};
 if(side==='sell'&&qty>pos.qty)return {wallet:w,error:'Not enough units in your portfolio.'};
 const next={...w.positions}, net=side==='buy'?w.cash-cost:w.cash+cost, count=side==='buy'?pos.qty+qty:pos.qty-qty;
 if(![net,count,pos.basis+cost].every(Number.isSafeInteger))return {wallet:w,error:'Trade exceeds the simulation limit.'};
 if(count===0) delete next[ticker];else next[ticker]={qty:count,basis:side==='buy'?pos.basis+cost:Math.round(pos.basis*(count/pos.qty))};
 return {wallet:{cash:net,positions:next,fills:[{ticker,side,qty,price:p,at},...w.fills].slice(0,25)}};
}
export function performance(w:Wallet,prices:Record<string,number>){
 const invested=Object.entries(w.positions).reduce((s,[t,p])=>s+p.qty*(prices[t]??Math.round(p.basis/p.qty)),0);
 const equity=w.cash+invested;
 return {invested,equity,roi:(equity-START)/START*100};
}
