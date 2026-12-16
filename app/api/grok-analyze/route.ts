import { NextResponse } from 'next/server';
import { resolveCreatorById,TICKER,demoFeed } from '../../../lib/data';
import { demoAnalysis } from '../../../lib/market';
import { boundedText } from '../../../lib/request';
import { analyzeWithGrok } from '../../../lib/grok';
export const runtime='nodejs';
export const maxDuration=25;
const reply=(payload:unknown,status=200)=>NextResponse.json(payload,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request) {
 if((req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return reply({error:'Send JSON.'},415);
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return reply({error:'Same-origin requests only.'},403);
 let input;
 try{input=JSON.parse(await boundedText(req.body,14_000));if(!input||typeof input!=='object'||Array.isArray(input))throw 0}
 catch{return reply({error:'Invalid or oversized request.'},400)}
 const {channelId,ticker,apiKey}=input;
 if(typeof channelId!=='string'||channelId.length>80||typeof ticker!=='string'||!TICKER.test(ticker))return reply({error:'Invalid channel or ticker.'},400);
 const creator=resolveCreatorById(channelId);
 if(!creator)return reply({error:'Creator is not in the Korean catalog.'},400);
 const demo=demoAnalysis(creator,demoFeed(channelId));
 const fallback=(reason:string|null)=>reply({analysis:demo,mode:'demo',reason});
 if(apiKey==null||apiKey==='')return fallback(null);
 if(typeof apiKey!=='string'||!/^xai-[A-Za-z0-9_-]{10,250}$/.test(apiKey))return fallback('Enter a valid xAI API key.');
 const titles:string[]=Array.isArray(input.titles)?input.titles.slice(0,8).filter((t:unknown)=>typeof t==='string').map((t:string)=>t.trim().slice(0,240)).filter(Boolean):[];
 if(!titles.length)return fallback('No current YouTube titles. No xAI request was sent.');
 try{
  const {analysis,reason}=await analyzeWithGrok(apiKey,ticker,titles);
  return analysis?reply({analysis,mode:'grok',reason:null}):fallback(reason);
 }catch{return fallback('xAI was unavailable. Demo is still running.');}
}
