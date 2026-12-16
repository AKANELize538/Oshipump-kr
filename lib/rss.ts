import {XMLParser, XMLValidator} from 'fast-xml-parser';
import {CHANNEL_ID,VIDEO_ID,type Video} from './data';
const parser=new XMLParser({ignoreAttributes:false,parseTagValue:false,trimValues:true,isArray:(name,path)=>path==='feed.entry'||name==='media:thumbnail'});
const str=(x:unknown):string=>typeof x==='string'?x.trim():typeof x==='object'&&x&&!Array.isArray(x)?str((x as Record<string,unknown>)['#text']):'';
export function parseRSS(xml:string, expectedId:string):{name:string;items:Video[]} {
 if(!CHANNEL_ID.test(expectedId)||xml.length>512_000||/<!\s*(DOCTYPE|ENTITY)/i.test(xml)||XMLValidator.validate(xml)!==true)throw new Error('Invalid Atom feed.');
 const feed=parser.parse(xml)?.feed;
 const feedId=str(feed?.['yt:channelId']);
 if(!feed||(feedId!==expectedId&&feedId!==expectedId.slice(2)))throw new Error('Unexpected YouTube channel.');
 const items:Video[]=[], seen=new Set<string>();
 for(const row of (Array.isArray(feed.entry)?feed.entry:[]).slice(0,35)) {
  if(!row||typeof row!=='object')continue;
  const id=str(row['yt:videoId']),title=str(row.title).slice(0,240), ms=Date.parse(str(row.published)||str(row.updated));
  const entryChannel=str(row['yt:channelId']);
  if(!VIDEO_ID.test(id)||!title||!Number.isFinite(ms)||seen.has(id)||(entryChannel&&entryChannel!==expectedId))continue;
  seen.add(id);
  items.push({id,title,platform:'youtube',published:new Date(ms).toISOString(),thumbnail:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',url:'https://www.youtube.com/watch?v='+id});
 }
 return {name:(str(feed.author?.name)||str(feed.title)).slice(0,65),items:items.sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)).slice(0,8)};
}
