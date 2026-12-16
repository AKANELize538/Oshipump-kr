import {describe,expect,it,vi} from 'vitest';
import {CREATORS,KOREAN_EXTRA,KOREAN_CATALOG,PLATFORMS,demoFeed,koreanCreator,platformUrl} from '../lib/data';
import {mergePlatforms,parseChzzk,parseSoop,parseCime} from '../lib/platforms';
import seeds from '../lib/seed-feeds.json';
const tabi=CREATORS[0],ch=tabi.platforms!.chzzk!;
describe('Korean catalog and public platform adapters',()=>{
 it('contains only verified catalog channels and all four platform families',()=>{
  expect(CREATORS.length).toBe(8);
  expect(CREATORS.every(c=>c.id===c.platforms?.youtube)).toBe(true);
  expect(new Set(CREATORS.flatMap(c=>Object.keys(c.platforms!)))).toEqual(new Set(PLATFORMS));
  expect(seeds.every(f=>CREATORS.concat(KOREAN_EXTRA).some(c=>c.id===f.id))).toBe(true);
  expect(koreanCreator('UC5CwaMl1eIgY8h02uZw7u8A')).toBeUndefined();
  expect(platformUrl('soop','x/../../not-allowed')).toBeNull();
 });
 it('keeps the broader directory unique, expandable and explicitly scoped',()=>{
  expect(KOREAN_CATALOG.length).toBeGreaterThan(30);
  expect(KOREAN_CATALOG.filter(c=>c.kind==='indie').length).toBeGreaterThanOrEqual(10);
  expect(KOREAN_CATALOG.filter(c=>c.kind==='small').length).toBeGreaterThanOrEqual(4);
  expect(new Set(KOREAN_CATALOG.map(c=>c.id)).size).toBe(KOREAN_CATALOG.length);
  expect(new Set(KOREAN_CATALOG.map(c=>c.ticker)).size).toBe(KOREAN_CATALOG.length);
  expect(KOREAN_CATALOG.every(c=>c.platforms&&Object.entries(c.platforms).length>0&&Object.entries(c.platforms).every(([p,id])=>platformUrl(p as typeof PLATFORMS[number],id)))).toBe(true);
 });
 it('uses a non-YouTube independent channel without reporting a phantom RSS feed',async()=>{
  const c=KOREAN_CATALOG.find(c=>c.kind==='indie'&&c.platforms?.chzzk&&!c.platforms.youtube)!;
  expect(c).toBeDefined();
  const empty=demoFeed(c.id,Date.parse('2026-12-06T12:00:00Z'));
  const merged=await mergePlatforms(c,empty,vi.fn().mockResolvedValue({platform:'chzzk',status:'unavailable',items:[]}));
  expect(merged.sources).toEqual({chzzk:'unavailable'});
 });
 it('parses only CHZZK public VOD from the requested creator',()=>{
  const item={videoNo:147,videoTitle:'방송 다시보기',publishDate:'2026-12-06 12:00:00',thumbnailImageUrl:'https://video-phinf.pstatic.net/thumb.jpg',channel:{channelId:ch}};
  const data=parseChzzk({content:{data:[item,{...item,adult:true},{...item,paidProductId:40},{...item,channel:{channelId:'other'}}]}},ch);
  expect(data).toMatchObject([{url:'https://chzzk.naver.com/video/147',platform:'chzzk',published:'2026-12-06T03:00:00.000Z'}]);
 });
 it('only links SOOP free, general-audience public VOD from its owner',()=>{
  const item={title_no:51,title_name:'리플레이',user_id:'vtuber',reg_date:'2026-12-05 08:00:30',ucc:{thumb:'//videoimg.sooplive.com/x',flag:'SUCCEED',grade:0}};
  expect(parseSoop({data:[item,{...item,ucc:{...item.ucc,paid_ppv:true}},{...item,user_id:'other'}]},'vtuber')).toMatchObject([{url:'https://vod.sooplive.com/player/51',platform:'soop',published:'2026-12-04T23:00:30.000Z'}]);
 });
 it('matches visible 씨미 replay links and discards restricted or unrendered records',()=>{
  const item={id:'322',title:'테스트 영상',isAdult:false,state:'ACTIVE',viewAccess:null,openedAt:'2026-12-05T04:00:00Z',channel:{slug:'ruvihanavi'}};
  const xml='<a href="/@ruvihanavi/vods/322"></a><a href="/@ruvihanavi/vods/333"></a>{"videos":'+JSON.stringify([item,{...item,id:'333',viewAccess:'SUBSCRIPTION'},{...item,id:'344'}])+'}';
  expect(parseCime(xml,'ruvihanavi')).toMatchObject([{url:'https://ci.me/@ruvihanavi/vods/322',platform:'cime'}]);
 });
 it('keeps unavailable providers distinct from samples and merges real titles',async()=>{
  const sample=demoFeed(tabi.id,Date.parse('2026-12-06T12:00:00Z'));
  const noData=vi.fn().mockResolvedValue({platform:'chzzk',status:'unavailable',items:[]});
  const fallback=await mergePlatforms(tabi,sample,noData);
  expect(fallback.status).toBe('demo');
  expect(fallback.sources).toEqual({youtube:'demo',chzzk:'unavailable'});
  const item={...sample.items[0],id:'chzzk-7',platform:'chzzk',title:'확인된 제목',url:'https://chzzk.naver.com/video/7'};
  const found=await mergePlatforms(tabi,sample,vi.fn().mockResolvedValue({platform:'chzzk',status:'cached',items:[item]}));
  expect(found).toMatchObject({status:'cached',items:[item],sources:{youtube:'demo',chzzk:'cached'}});
 });
});
