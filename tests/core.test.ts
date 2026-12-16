import {describe,expect,it,vi} from 'vitest';
import {CREATORS,demoFeed} from '../lib/data';
import {START,cash,computeInitialBaseCents,curve,demoAnalysis,marketCap,newWallet,parseAnalysis,performance,price,series,sizeFor,tag,tierForBase,trade} from '../lib/market';
import {parseRSS} from '../lib/rss';
import {sourceService} from '../lib/source-service';
import {analyzeWithGrok} from '../lib/grok';
import {GET} from '../app/api/sources/route';
import {POST} from '../app/api/grok-analyze/route';
const c=CREATORS[0];
const atom=(body:string,id=c.id)=>`<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><yt:channelId>${id}</yt:channelId><author><name>Suisei</name></author>${body}</feed>`;
const entry=(id:string,title:string,date:string)=>`<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${date}</published></entry>`;
const xml=atom(entry('AbCd_eF0-12','신곡 &amp; 歌ってみた','2026-12-01T07:45:00Z')+entry('aBcDeFgHiJ1','New collab','2026-12-05T21:00:00Z'));
describe('paper market',()=>{
 it('starts at 1,000 VP and provides whole-unit buy sizing',()=>{
  expect(cash(newWallet().cash)).toBe('1,000.00');
  expect([.25,.5,1].map(f=>sizeFor(newWallet(),'SUI',3000,'buy',f))).toEqual([8,16,33]);
 });
 it('preserves exact cash and equity when filled at the mark',()=>{
  const w=trade(newWallet(),'SUI',2222,'buy',17,5).wallet;
  expect(w.cash).toBe(START-37774);
  expect(w.positions.SUI).toEqual({qty:17,basis:37774});
  expect(performance(w,{SUI:2222}).roi).toBe(0);
  expect(w.fills[0].at).toBe(5);
 });
 it('handles partial, full and profitable sales',()=>{
  let w=trade(newWallet(),'SUI',200,'buy',12).wallet;
  expect(sizeFor(w,'SUI',250,'sell',.25)).toBe(3);
  w=trade(w,'SUI',250,'sell',3).wallet;
  expect(w.positions.SUI).toEqual({qty:9,basis:1800});
  w=trade(w,'SUI',250,'sell',9).wallet;
  expect(w.positions.SUI).toBeUndefined();
  expect(w.cash).toBe(START+600);
  expect(performance(w,{}).roi).toBeCloseTo(.6);
 });
 it('scales initial base price monotonically by reach within 1..350 VP',()=>{
  const rookie=computeInitialBaseCents(120,'indie','r1');
  const mid=computeInitialBaseCents(20_000,'small','m1');
  const aStar=computeInitialBaseCents(260_000,'team','a1');
  const star=computeInitialBaseCents(550_000,'team','s1');
  expect(rookie).toBeGreaterThanOrEqual(100);
  expect(rookie).toBeLessThan(mid);
  expect(mid).toBeLessThan(aStar);
  expect(aStar).toBeLessThan(star);
  expect(star).toBeLessThanOrEqual(35_000);
  expect(tierForBase(rookie)).toBe('D');
  expect(tierForBase(aStar)).toBe('A');
  expect(tierForBase(star)).toBe('S');
 });
 it('rejects overspending, overselling, invalid symbols and fractions',()=>{
  const w=newWallet();
  for(const value of [0,-1,1.1,NaN,Infinity])expect(trade(w,'SUI',10,'buy',value).error).toBeTruthy();
  expect(trade(w,'SUI',10,'sell',1).wallet).toBe(w);
  expect(trade(w,'SUI',1000,'buy',1001).wallet).toBe(w);
  expect(trade(w,'__proto__',1000,'buy',1).wallet).toBe(w);
 });
 it('matches chart endpoints, simulated cap and bounds',()=>{
  for(const r of ['1H','24H','7D','30D'] as const){
   const points=series(c,{hype:82,change:15,comment:'Sample'},r);
   expect(points.length).toBe(60);expect(points.at(-1)).toBe(price(c,15));
   if(r==='24H')expect(points[0]).toBe(c.base);
  }
  expect(marketCap(200)).toBe(2_000_000);
  expect(curve(95,90)).toBe(100);
 });
 it('labels event titles and gives a deterministic, bounded demo signal',()=>{
  const now=Date.parse('2026-12-05T23:00:00Z'),f=demoFeed(c.id,now);
  expect(tag('신곡 premiere')).toBe('Bullish');
  expect(tag('Collab postponed')).toBe('Bearish');
  expect(tag('Highlights')).toBe('Neutral');
  expect(demoAnalysis(c,f,now)).toEqual(demoAnalysis(c,f,now));
  expect(demoAnalysis(c,f,now).hype).toBeLessThanOrEqual(100);
  expect(parseAnalysis({hype:120.25,change:-99,comment:' Test  Signal '})).toEqual({hype:100,change:-65,comment:'Test Signal'});
  expect(parseAnalysis({hype:NaN,change:1,comment:'x'})).toBeNull();
  expect(parseAnalysis({hype:80,change:10,comment:'x',tags:['Bullish','invalid','Neutral']})?.tags).toEqual(['Bullish',null,'Neutral']);
 });
});
describe('Atom feeds',()=>{
 it('decodes multilingual titles, builds safe URLs and sorts by upload time',()=>{
  const f=parseRSS(xml,c.id);expect(f.name).toBe('Suisei');
  expect(f.items.map(i=>i.title)).toEqual(['New collab','신곡 & 歌ってみた']);
  expect(f.items[1]).toMatchObject({url:'https://www.youtube.com/watch?v=AbCd_eF0-12',thumbnail:'https://i.ytimg.com/vi/AbCd_eF0-12/hqdefault.jpg',published:'2026-12-01T07:45:00.000Z'});
 });
 it('accepts empty/single-entry, rejects malformed and wrong channels',()=>{
  expect(parseRSS(atom('',c.id.slice(2)),c.id).items).toEqual([]);
  expect(parseRSS(atom(entry('AbCd_eF0-12','Sample', '2026-12-06T01:00:00Z'),c.id.slice(2)),c.id).items).toHaveLength(1);
  expect(parseRSS(atom(entry('AbCd_eF0-12','Test','not date')),c.id).items).toEqual([]);
  expect(()=>parseRSS(xml,CREATORS[1].id)).toThrow();
  expect(()=>parseRSS('<feed>',c.id)).toThrow();
  expect(()=>parseRSS('<!DOCTYPE feed [<!ENTITY a SYSTEM "file:///example">]>'+xml,c.id)).toThrow();
 });
 it('serves a last-known-good page on a failed refresh',async()=>{
  let now=0;
  const network=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(xml)).mockResolvedValueOnce(new Response('error',{status:503}));
  const get=sourceService(network,()=>now);
  const [a,b]=await Promise.all([get(c.id),get(c.id)]);
  expect(a.status).toBe('live');expect(b).toEqual(a);expect(network).toHaveBeenCalledTimes(1);
  expect((await get(c.id)).status).toBe('cached');
  now=11*60*1000;
  expect((await get(c.id))).toMatchObject({status:'cached',items:a.items});
  expect(network).toHaveBeenCalledTimes(2);
 });
 it('falls back clearly with no links and backs off failure',async()=>{
  const network=vi.fn<typeof fetch>().mockRejectedValue(new Error('timeout'));
  const get=sourceService(network,()=>100000000);
  const a=await get(c.id);
  expect(a.status).toBe('demo');expect(a.items.every(i=>i.url===null&&i.title.startsWith('Demo:'))).toBe(true);
  await get(c.id);expect(network).toHaveBeenCalledTimes(1);
 });
 it('rejects invalid or excessive channel IDs before network access',async()=>{
  const invalid=await GET(new Request('http://localhost/api/sources?ids=invalid'));
  expect(invalid.status).toBe(400);
  const ids=Array.from({length:16},(_,i)=>'UC'+String(i).padStart(22,'0')).join(',');
  expect((await GET(new Request('http://localhost/api/sources?ids='+ids))).status).toBe(400);
 });
});
describe('optional xAI',()=>{
 const req=(payload:unknown,origin?:string)=>new Request('http://localhost/api/grok-analyze',{method:'POST',headers:{'content-type':'application/json',...(origin?{Origin:origin}:{})},body:JSON.stringify(payload)});
 it('works without a key and never caches responses',async()=>{
  const r=await POST(req({channelId:c.id,ticker:'SUI'}));
  expect(r.headers.get('cache-control')).toBe('no-store');expect(await r.json()).toMatchObject({mode:'demo',analysis:{hype:expect.any(Number)}});
 });
 it('does not send bad input or title-less requests to xAI',async()=>{
  expect((await POST(req({channelId:c.id,ticker:'SUI'},'https://elsewhere.invalid'))).status).toBe(403);
  expect(await (await POST(req({channelId:c.id,ticker:'SUI',apiKey:'xai-test-only-key'}))).json()).toMatchObject({mode:'demo',reason:expect.stringContaining('No current')});
  expect((await POST(req({channelId:c.id,ticker:'SUI',titles:['x'.repeat(15000)]}))).status).toBe(400);
 });
 it('posts only to xAI with bearer auth and parses the JSON contract',async()=>{
  const f=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({hype:88,change:14.2,comment:'Paper signal looks lively.'})}}]})));
  const r=await analyzeWithGrok('xai-test-only-key','SUI',['Premiere tonight'],f);
  expect(r.analysis).toEqual({hype:88,change:14.2,comment:'Paper signal looks lively.'});
  expect(f).toHaveBeenCalledWith('https://api.x.ai/v1/chat/completions',expect.objectContaining({method:'POST',redirect:'error',headers:{Authorization:'Bearer xai-test-only-key','Content-Type':'application/json'}}));
  expect(JSON.parse(String(f.mock.calls[0][1]?.body)).messages[1].content).not.toContain('xai-test-only-key');
 });
});
