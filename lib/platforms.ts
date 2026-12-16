import {PLATFORMS,platformUrl,type Creator,type Platform,type Video,type Feed} from './data';
import {boundedText} from './request';
import snapshots from './platform-seeds.json';
import {getChzzkAlternate} from './chzzk-alternate';
export type Provider = Exclude<Platform,'youtube'>;
type PlatformFeed={platform:Provider;status:'live'|'cached'|'unavailable';items:Video[]};
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const str=(x:unknown)=>typeof x==='string'?x:'';
const nId=(x:unknown)=>/^\d{1,18}$/.test(String(x))?String(x):'';
const thumb=(x:unknown,hosts:string[])=>{try{const s=str(x),url=new URL(s.startsWith('//')?'https:'+s:s);return url.protocol==='https:'&&hosts.includes(url.hostname)?url.href:null}catch{return null}};
function when(x:unknown):string|null{
 let n:number;
 if(typeof x==='number')n=x;
 else{const raw=str(x);n=Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw)?raw.replace(' ','T')+'+09:00':raw);}
 return Number.isFinite(n)&&n>0&&n<8e15?new Date(n).toISOString():null;
}
function record(p:Provider,id:string,t:unknown,date:unknown,img:string|null,url:string):Video|null {
 const published=when(date),title=str(t).trim().slice(0,240);
 return id&&title&&published?{id:p+'-'+id,title,published,thumbnail:img,url,platform:p}:null;
}
function items<T>(list:unknown,parse:(v:Record<string,unknown>)=>T|null):T[]{
 return Array.isArray(list)?list.slice(0,30).flatMap(x=>{const r=parse(object(x));return r?[r]:[]}):[];
}
export function parseChzzk(body:unknown,channel:string):Video[]{
 const data=object(object(body).content).data;
 if(!Array.isArray(data))throw Error('Unexpected CHZZK response');
 return items(data,x=>{
  if(x.adult===true||x.paidProductId||x.exposure===false||x.blindType&&x.blindType!=='NONE')return null;
  const owner=object(x.channel).channelId;if(owner&&owner!==channel)return null;
  const id=nId(x.videoNo);
  return record('chzzk',id,x.videoTitle,x.publishDateAt??x.publishDate,thumb(x.thumbnailImageUrl,['video-phinf.pstatic.net','phinf.pstatic.net']),'https://chzzk.naver.com/video/'+id);
 });
}
export function parseSoop(body:unknown,channel:string):Video[]{
 const data=object(body).data;
 if(!Array.isArray(data))throw Error('Unexpected SOOP response');
 return items(data,x=>{
  const u=object(x.ucc);
  if(x.user_id!==channel||u.paid_ppv===true||Number(u.grade)!==0||u.flag!=='SUCCEED')return null;
  const id=nId(x.title_no);
  return record('soop',id,x.title_name,x.reg_date,thumb(u.thumb,['videoimg.sooplive.com','videoimg.sooplive.co.kr','vodimg.sooplive.com']),'https://vod.sooplive.com/player/'+id);
 });
}
// Read only public replay cards on the creator's public page. Never parse playback URLs or account state.
function arrayAfter(html:string,cursor:number):unknown[]{
 let depth=0,quoted=false,escape=false;
 for(let i=cursor;i<html.length&&i<cursor+240_000;i++){
  const c=html[i];
  if(quoted){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')quoted=false;continue;}
  if(c==='"'){quoted=true;continue;}
  if(c==='['||c==='{')depth++;
  else if(c===']'||c==='}') {depth--;if(depth===0){const r=JSON.parse(html.slice(cursor,i+1));return Array.isArray(r)?r:[];}}
 }
 throw Error('Unexpected CIME VOD data');
}
export function parseCime(html:string,channel:string):Video[]{
 const anchorRe=new RegExp('href="/@'+channel+'/vods/(\\d+)"','g');
 const allowed=new Set(Array.from(html.matchAll(anchorRe)).map(m=>m[1]));
 if(!allowed.size)return [];
 const at=html.indexOf('"videos":[');
 if(at<0)throw Error('CIME public replay list unavailable');
 const published=arrayAfter(html,at+'"videos":'.length);
 return items(published,x=>{
  const id=nId(x.id);
  if(!allowed.has(id)||object(x.channel).slug!==channel||x.isAdult!==false||x.state!=='ACTIVE'||x.viewAccess!==null)return null;
  return record('cime',id,x.title,x.openedAt??x.liveOpenedAt,thumb(x.imageUrl,['streaming.cf.ci.me','ci.me']),'https://ci.me/@'+channel+'/vods/'+id);
 });
}
const duration=4*60_000,failBackoff=2*60_000,stale=7*86400_000;
const good=new Map<string,{feed:PlatformFeed;at:number;retry:number}>();
const pending=new Map<string,Promise<PlatformFeed>>();
const seedList=snapshots as Array<{key:string;fetchedAt:string;items:Video[]}>;
export function getPlatform(platform:Provider,id:string,creatorName?:string):Promise<PlatformFeed>{
 const key=platform+':'+id;
 if(!platformUrl(platform,id))return Promise.resolve({platform,status:'unavailable',items:[]});
 const now=Date.now(),old=good.get(key),running=pending.get(key);
 if(old&&now<old.retry)return Promise.resolve({...old.feed,status:old.feed.status==='live'?'cached':old.feed.status});
 if(running)return running;
 const task=(async ():Promise<PlatformFeed>=>{
  const alternate=platform==='chzzk'?getChzzkAlternate(id,creatorName).catch(()=>null):Promise.resolve(null);
  try{
   const target=platform==='chzzk'?'https://api.chzzk.naver.com/service/v1/channels/'+id+'/videos?sortType=LATEST&pagingType=PAGE&page=0&size=6':platform==='soop'?'https://chapi.sooplive.com/api/'+id+'/vods?page=1&per_page=4&orderby=reg_date&field=title':'https://ci.me/@'+id;
   const res=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(6500),next:{revalidate:240},headers:{Accept:platform==='cime'?'text/html':'application/json'}});
   if(!res.ok)throw Error('Provider unavailable');
   const body=await boundedText(res.body,1_500_000);
   const list=platform==='chzzk'?parseChzzk(JSON.parse(body),id):platform==='soop'?parseSoop(JSON.parse(body),id):parseCime(body,id);
   const alt=await alternate;
   const feed:PlatformFeed=alt?.items.length&&(alt.status==='live'||!list.length)?{platform,...alt,items:[...alt.items,...list.filter(v=>!alt.items.some(a=>a.id===v.id))].slice(0,5)}:{platform,status:'live',items:list.slice(0,5)};
   good.set(key,{at:now,retry:now+duration,feed});return feed;
  }catch{
   const seed=seedList.find(s=>s.key===key&&now-Date.parse(s.fetchedAt)>=0&&now-Date.parse(s.fetchedAt)<=stale);
   const fresh=old&&old.feed.status!=='unavailable'&&now-old.at<=stale;
   const alt=await alternate;
   const feed:PlatformFeed=alt?.status==='live'?{platform,...alt}:fresh?{...old.feed,status:'cached'}:alt?.items.length?{platform,...alt}:seed?{platform,status:'cached',items:seed.items}:{platform,status:'unavailable',items:[]};
   good.set(key,{at:fresh?old.at:seed?Date.parse(seed.fetchedAt):now,retry:now+failBackoff,feed});return feed;
  }
 })();
 pending.set(key,task);void task.finally(()=>pending.delete(key));return task;
}
export async function mergePlatforms(c:Creator,youtube:Feed|Promise<Feed>,get=getPlatform):Promise<Feed>{
 const platforms=PLATFORMS.filter((p):p is Provider=>p!=='youtube'&&Boolean(c.platforms?.[p]));
 const [y,extra]=await Promise.all([youtube,Promise.all(platforms.map(p=>get(p,c.platforms![p]!,c.name)))]);
 const sources:Feed['sources']=c.platforms?.youtube?{youtube:y.status}:{};
 for(const p of extra)sources[p.platform]=p.status;
 const live=Object.values(sources).includes('live'),cached=Object.values(sources).includes('cached');
 const actual=extra.flatMap(p=>p.items).concat(y.status==='demo'?[]:y.items).sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
 return {...y,status:live?'live':cached?'cached':'demo',items:actual.length?actual:y.status==='demo'&&!cached&&!live?y.items:[],sources};
}
