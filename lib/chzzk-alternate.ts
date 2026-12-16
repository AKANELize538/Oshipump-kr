import type {Video} from './data';
import {boundedText} from './request';
import indexedSeeds from './chzzk-indexed-seeds.json';

type Status='live'|'cached'|'unavailable';
type Result={status:Status;items:Video[]};
type LivePage={items:Map<string,Video>;next:string|null};
const channelPattern=/^[a-f0-9]{32}$/;
const officialOrigin='https://openapi.chzzk.naver.com';
const checkedOn='2026-12-06T13:00:00.000Z';
const DAY=86400_000;
const MAX_ARCHIVE_AGE=60*DAY;

// Public CHZZK replay pages: exact title and registration day verified against
// the page's indexed public content on Dec 6. The provider shows only a date
// for these rows; midnight KST is a sorting convention, not an exact timestamp.
const snapshots:Record<string,Array<[videoId:string,title:string,day:string]>>={
  a6c4ddb09cdb160478996007bff35296:[
    ['16185426','스텔마끼끼 건츅해야지....','2026-11-15'],
    ['16134596','자낳대 연습해야제ㅔㅔㅔ🐳','2026-11-12'],
  ],
  b044e3a3b9259246bc92e863e7d3f3b8:[
    ['16022835','요즘 버튜버? 이런 거 유행한다는데 한 번 해볼게요 ;;;;','2026-11-05'],
  ],
  '4325b1d5bbc321fad3042306646e2e50':[
    ['13584220','2인이라서 참 다행인 오버왔찌 3명이 아니라 참 다행인 오버왓찌 (w. 린)','2026-06-07'],
  ],
  '4515b179f86b67b4981e16190817c580':[
    ['12699048','밍','2026-04-12'],
  ],
  '36ddb9bb4f17593b60f1b63cec86611d':[
    ['14566054','찐만듀','2026-08-07'],
  ],
};
const plain=(x:unknown)=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const iso=(s:unknown)=>{
  if(typeof s!=='string')return null;
  const v=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)?s.replace(' ','T')+'+09:00':s);
  return Number.isFinite(v)?new Date(v).toISOString():null;
};
function thumbnail(value:unknown) {
  try {
    if (typeof value!=='string') return null;
    const u=new URL(value.replace(/\{type\}/g,'480'));
    return u.protocol==='https:'&&['video-phinf.pstatic.net','livecloud-thumb.akamaized.net','phinf.pstatic.net'].includes(u.hostname)?u.href:null;
  } catch {return null}
}
// Provider reference: https://chzzk.gitbook.io/chzzk/chzzk-api/live
export function parseChzzkOfficialLive(payload:unknown):LivePage {
  const env=plain(payload),body=plain(env.content??env);
  if (!Array.isArray(body.data)) throw Error('Invalid CHZZK live listing.');
  const items=new Map<string,Video>();
  for (const row of body.data.slice(0,20)) {
    const a=plain(row),channel=String(a.channelId??''),id=String(a.liveId??''),published=iso(a.openDate);
    const title=typeof a.liveTitle==='string'?a.liveTitle.trim().slice(0,240):'';
    if (!channelPattern.test(channel)||!/^\d{1,18}$/.test(id)||!title||!published||a.adult!==false) continue;
    items.set(channel,{id:'chzzk-live-'+id,title,published,thumbnail:thumbnail(a.liveThumbnailImageUrl),url:'https://chzzk.naver.com/live/'+channel,platform:'chzzk'});
  }
  const rawNext=plain(body.page).next;
  return {items,next:typeof rawNext==='string'&&rawNext.length>0&&rawNext.length<=600?rawNext:null};
}

let cached:{at:number;records:Map<string,Video>}|undefined;
let pending:Promise<Map<string,Video>|null>|undefined;
let retryAt=0;
async function getLive():Promise<Map<string,Video>|null> {
  const now=Date.now();
  const id=process.env.CHZZK_CLIENT_ID, secret=process.env.CHZZK_CLIENT_SECRET;
  if(!id||!secret) return null;
  if(cached&&now-cached.at<55_000) return cached.records;
  if(now<retryAt) return null;
  if(pending) return pending;
  pending=(async()=>{
    const records=new Map<string,Video>();
    let cursor:string|null=null;
    try {
      const signal=AbortSignal.timeout(5000);
      // Global public listing has a documented maximum of 20 per page.
      // Deliberately bounded to three pages; absence is not evidence of offline.
      for(let i=0;i<3;i++){
        const u=new URL('/open/v1/lives',officialOrigin);u.searchParams.set('size','20');if(cursor)u.searchParams.set('next',cursor);
        const r=await fetch(u,{redirect:'error',cache:'no-store',signal,headers:{'Client-Id':id,'Client-Secret':secret,'Content-Type':'application/json'}});
        if(!r.ok)throw Error('Official CHZZK endpoint returned an error.');
        const page=parseChzzkOfficialLive(JSON.parse(await boundedText(r.body,150_000)));
        for(const [id,v] of page.items)records.set(id,v);
        if(!page.next||page.next===cursor) break;
        cursor=page.next;
      }
      cached={at:Date.now(),records};
      return records;
    } catch {retryAt=Date.now()+40_000;return records.size?records:null;}
  })();
  try {return await pending;}finally{pending=undefined;}
}

export function getChzzkArchive(channelId:string,now=Date.now()):Video[] {
  const age=now-Date.parse(checkedOn);
  if (!channelPattern.test(channelId)||age<0||age>MAX_ARCHIVE_AGE) return [];
  const seedAge=now-Date.parse(indexedSeeds.checkedAt);
  const recent=(indexedSeeds.channels as Record<string,Video[]>)[channelId];
  const added=seedAge>=0&&seedAge<=MAX_ARCHIVE_AGE?(recent??[]):[];
  const manual=(snapshots[channelId]||[]).map(([id,title,day])=>({id:'chzzk-'+id,title,published:new Date(day+'T00:00:00+09:00').toISOString(),thumbnail:null,dateApproximate:true,url:'https://chzzk.naver.com/video/'+id,platform:'chzzk'} as const));
  return [...new Map([...manual,...added].map(v=>[v.id,v])).values()].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,5);
}


const unescapeHTML=(s:string)=>s.replace(/&(#x[a-f0-9]+|#\d+|quot|apos|amp|lt|gt|nbsp);/gi,(whole,key:string)=>{
  if(key[0]==='#'){
    const v=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);
    return v>0&&v<=0x10ffff?String.fromCodePoint(v):whole;
  }
  return ({quot:'"',apos:"'",amp:'&',lt:'<',gt:'>',nbsp:' '} as Record<string,string>)[key.toLowerCase()]??whole;
});
const attrs=(raw:string,name:string)=>unescapeHTML(raw.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"', 'i'))?.[1]||'');
const firstSpan=(inner:string)=>unescapeHTML((inner.match(/<span\b[^>]*>([\s\S]*?)<\/span\s*>/i)?.[1]||'').replace(/<[^>]+>/g,'')).trim();
function searchDate(text:string,observed:number):string|null{
  const exact=text.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})\.?$/);
  const kstDay=Math.floor((observed+9*3600_000)/DAY)*DAY-9*3600_000;
  if(exact){
    const year=Number(exact[1]),month=Number(exact[2]),day=Number(exact[3]);
    const value=Date.UTC(year,month-1,day)-9*3600_000;
    if(year<2023||month<1||month>12||day<1||day>31||value>kstDay)return null;
    return new Date(value).toISOString();
  }
  const ago=text.match(/^(\d{1,2})\s*(일|주|시간|분)\s*전$/);
  if(!ago)return null;
  const n=Number(ago[1]),unit=ago[2];
  if((unit==='일'&&n>6)||(unit==='주'&&n>4)||(unit==='시간'&&n>23)||(unit==='분'&&n>59))return null;
  const offset=unit==='일'?n*DAY:unit==='주'?n*7*DAY:unit==='시간'?n*3600_000:n*60_000;
  // Naver itself supplies coarse relative dates; normalize to KST day
  // without making a more precise date/time claim than the source.
  const d=Math.floor((observed-offset+9*3600_000)/DAY)*DAY-9*3600_000;
  return new Date(d).toISOString();
}
/**
 * Naver Search renders public CHZZK results server-side. Only accept cards
 * where creator profile, time link, and title link share the same provider
 * card ID and the latter two point to the identical numeric CHZZK VOD.
 */
export function parseNaverChzzkSearch(html:string,channelId:string,observed=Date.now()):Video[]{
  if(!channelPattern.test(channelId)||html.length>1_500_000)return [];
  const safe=html.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>/gi,'');
  const byCard=new Map<string,{owner?:string;dateId?:string;date?:string;titleId?:string;title?:string}>();
  for(const a of safe.matchAll(/<a\b([^>]{0,2500})>([\s\S]{0,2500}?)<\/a\s*>/gi)){
    const cls=attrs(a[1],'class').split(/\s+/);
    if(!cls.some(x=>x==='profile-link'||x==='profile-date-link'||x==='title-link'))continue;
    const link=attrs(a[1],'href'), gdid=attrs(a[1],'data-nlog-params').match(/"gdid"\s*:\s*"([a-zA-Z0-9_:-]{8,120})"/)?.[1];
    if(!gdid)continue;
    const found=byCard.get(gdid)||{};
    if(cls.includes('profile-link')){
      const owner=link.match(/^https:\/\/(?:m\.)?chzzk\.naver\.com\/([a-f0-9]{32})\/?$/)?.[1];
      if(owner)found.owner=found.owner&&found.owner!==owner?'ambiguous':owner;
    }
    const vod=link.match(/^https:\/\/(?:m\.)?chzzk\.naver\.com\/video\/(\d{1,18})\/?$/)?.[1];
    if(vod&&cls.includes('profile-date-link')){found.dateId=vod;found.date=searchDate(firstSpan(a[2]),observed)??undefined;}
    if(vod&&cls.includes('title-link')){found.titleId=vod;found.title=firstSpan(a[2]).slice(0,240);}
    byCard.set(gdid,found);
  }
  const results=new Map<string,Video>();
  for(const c of byCard.values()){
    if(c.owner!==channelId||!c.titleId||c.titleId!==c.dateId||!c.title||!c.date)continue;
    const id='chzzk-'+c.titleId;
    results.set(id,{id,title:c.title,published:c.date,thumbnail:null,dateApproximate:true,url:'https://chzzk.naver.com/video/'+c.titleId,platform:'chzzk'});
  }
  return [...results.values()].sort((a,b)=>b.published.localeCompare(a.published)).slice(0,5);
}

const searchCache=new Map<string,{at:number;items:Video[]}>();
const searchPending=new Map<string,Promise<Video[]>>();
export async function fetchNaverChzzkSearch(channelId:string,creatorName:string):Promise<Video[]>{
  const now=Date.now(),name=creatorName.trim().slice(0,65);
  if(!channelPattern.test(channelId)||!name)return [];
  const cached=searchCache.get(channelId),pending=searchPending.get(channelId);
  if(cached&&now-cached.at<(cached.items.length?10*60_000:2*60_000))return cached.items;
  if(pending)return pending;
  if(searchPending.size>=6)return cached&&now-cached.at<DAY?cached.items:[];
  const task=(async()=>{
    try{
      const url=new URL('https://search.naver.com/search.naver');
      url.searchParams.set('where','nexearch');
      url.searchParams.set('query','site:chzzk.naver.com/video '+name+' 치지직');
      const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4_000),headers:{Accept:'text/html'},next:{revalidate:600}});
      if(!r.ok)throw Error('Naver Search returned an error');
      const contentSize=Number(r.headers.get('content-length'));
      if(contentSize>1_500_000)throw Error('The search results exceed the parse limit');
      const date=Date.parse(r.headers.get('date')||''),timestamp=Number.isFinite(date)&&Math.abs(Date.now()-date)<DAY?date:Date.now();
      return parseNaverChzzkSearch(await boundedText(r.body,1_500_000),channelId,timestamp);
    }catch{return cached&&now-cached.at<DAY?cached.items:[];}
  })();
  searchPending.set(channelId,task);
  try{
    const items=await task;
    searchCache.delete(channelId);searchCache.set(channelId,{at:now,items});
    if(searchCache.size>120){const oldest=searchCache.keys().next().value;if(oldest)searchCache.delete(oldest);}
    return items;
  } finally{searchPending.delete(channelId);}
}

export async function getChzzkAlternate(channelId:string,creatorName?:string):Promise<Result>{
  if(!channelPattern.test(channelId)) return {status:'unavailable',items:[]};
  const [data,search]=await Promise.all([getLive(),creatorName?fetchNaverChzzkSearch(channelId,creatorName):Promise.resolve([])]),current=data?.get(channelId);
  if(current) return {status:'live',items:[current,...search.slice(0,4)]};
  if(search.length) return {status:'cached',items:search};
  const replay=getChzzkArchive(channelId);
  return replay.length?{status:'cached',items:replay}:{status:'unavailable',items:[]};
}
