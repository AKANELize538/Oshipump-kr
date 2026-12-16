import {type Feed,demoFeed} from './data';
import {parseRSS} from './rss';
import {boundedText} from './request';
import seeds from './seed-feeds.json';
const GOOD=10*60_000, FAIL=2*60_000, STALE=7*24*60*60_000, LIMIT=128;
const SNAPSHOTS=new Map(seeds.map(s=>[s.id,{...s,status:'cached'} as Feed]));
function backup(id:string, time:number):Feed {
 const seed=SNAPSHOTS.get(id),age=time-Date.parse(seed?.fetchedAt||'');
 return seed&&age>=0&&age<=STALE?seed:demoFeed(id,time);
}
export function sourceService(fetcher:typeof fetch=fetch,now=Date.now) {
 const data=new Map<string,{feed:Feed;at:number;retryAt:number}>();
 const pending=new Map<string,Promise<Feed>>();
 function save(id:string,value:{feed:Feed;at:number;retryAt:number}) {
  data.delete(id);data.set(id,value);
  if(data.size>LIMIT){const first=data.keys().next().value;if(first)data.delete(first)}
 }
 async function get(id:string):Promise<Feed> {
  const t=now(),old=data.get(id);
  if(old&&t<old.retryAt)return {...old.feed,status:old.feed.status==='live'?'cached':old.feed.status};
  const inflight=pending.get(id);if(inflight)return inflight;
  if(pending.size>=32)return old?.feed.status==='live'&&t-old.at<=STALE?{...old.feed,status:'cached'}:backup(id,t);
  const task=(async():Promise<Feed>=>{
   try {
    const url=new URL('https://www.youtube.com/feeds/videos.xml');url.searchParams.set('channel_id',id);
    const res=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(4200),headers:{Accept:'application/atom+xml, application/xml'},next:{revalidate:600}});
    if(!res.ok)throw new Error('Feed unavailable');
    const parsed=parseRSS(await boundedText(res.body,512_000),id);
    const stamp=now(),feed:Feed={id,...parsed,status:'live',fetchedAt:new Date(stamp).toISOString()};
    save(id,{feed,at:stamp,retryAt:stamp+GOOD});return feed;
   }catch {
    if(old?.feed.status==='live'&&t-old.at<=STALE){save(id,{...old,retryAt:t+FAIL});return {...old.feed,status:'cached'};}
    const feed=backup(id,t);save(id,{feed,at:t,retryAt:t+FAIL});return feed;
   }
  })();
  pending.set(id,task);
  try{return await task}finally{pending.delete(id)}
 }
 return get;
}
