import {expect,it} from 'vitest';
import {getChzzkArchive,parseChzzkOfficialLive} from '../lib/chzzk-alternate';
const tabi='a6c4ddb09cdb160478996007bff35296';
it('maps a documented CHZZK live page without trusting provider IDs, adult titles, or thumbnail hosts',()=>{
 const good={channelId:tabi,liveId:210,liveTitle:'오늘 방송',openDate:'2026-12-06 18:30:00',adult:false,liveThumbnailImageUrl:'https://video-phinf.pstatic.net/sample.jpg'};
 const p=parseChzzkOfficialLive({content:{data:[good,{...good,channelId:'x'},{...good,liveId:222,adult:true}],page:{next:'abc123'}}});
 expect(p.next).toBe('abc123');
 expect([...p.items.values()]).toEqual([{id:'chzzk-live-210',platform:'chzzk',url:'https://chzzk.naver.com/live/'+tabi,title:'오늘 방송',published:'2026-12-06T09:30:00.000Z',thumbnail:good.liveThumbnailImageUrl}]);
 expect(()=>parseChzzkOfficialLive({content:{}})).toThrow();
});
it('returns only dated public replay links within the checked archive coverage',()=>{
 const a=getChzzkArchive(tabi,Date.parse('2026-12-07T00:00:00Z'));
 expect(a.length).toBeGreaterThanOrEqual(2);
 expect(a.find(v=>v.id==='chzzk-16185426')).toMatchObject({id:'chzzk-16185426',title:'스텔마끼끼 건츅해야지....',url:'https://chzzk.naver.com/video/16185426',published:'2026-11-14T15:00:00.000Z'});
 expect(getChzzkArchive(tabi,Date.parse('2027-03-01T00:00:00Z'))).toEqual([]);
 expect(getChzzkArchive('invalid',Date.parse('2026-12-07T00:00:00Z'))).toEqual([]);
});

import {parseNaverChzzkSearch} from '../lib/chzzk-alternate';
it('requires an exact CHZZK profile match and identical replay URLs across date/title on the same Naver card',()=>{
 const other='4515b179f86b67b4981e16190817c580';
 const link=(c:string,href:string,txt:string,card:string)=>`<a class="${c}" href="${href}" data-nlog-params="{&quot;gdid&quot;:&quot;${card}&quot;}"><span>${txt}</span></a>`;
 const card=(owner:string,id:string,dateId:string,date:string,title:string,label:string)=>[
   link('profile-link','https://chzzk.naver.com/'+owner,'creator',label),
   link('profile-date-link','https://chzzk.naver.com/video/'+dateId,date,label),
   link('title-link','https://chzzk.naver.com/video/'+id,title,label),
 ].join('');
 const html=card(tabi,'12345','12345','1일 전','게임 &amp; 코너','card-label-1')+card(other,'100','100','1일 전','Not owned','card-label-2')+card(tabi,'200','210','1일 전','Mismatched','card-label-3');
 expect(parseNaverChzzkSearch(html,tabi,Date.parse('2026-12-06T13:00:00Z'))).toEqual([{id:'chzzk-12345',title:'게임 & 코너',published:'2026-12-04T15:00:00.000Z',thumbnail:null,dateApproximate:true,url:'https://chzzk.naver.com/video/12345',platform:'chzzk'}]);
});
