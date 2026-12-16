import { NextResponse } from 'next/server';
import { CREATORS, resolveCreatorById, demoFeed } from '../../../lib/data';
import { sourceService } from '../../../lib/source-service';
import { mergePlatforms } from '../../../lib/platforms';
const get = sourceService();
export const runtime = 'nodejs';
export const maxDuration = 15;
export async function GET(req: Request) {
 const one = new URL(req.url).searchParams.get('ids');
 const ids = one ? [...new Set(one.split(','))] : CREATORS.map(c => c.id);
 if (ids.length > 15 || ids.some(id => !resolveCreatorById(id))) return NextResponse.json({ error: 'Use a channel from the verified Korean creator catalog.' }, { status: 400 });
 const feeds = await Promise.all(ids.map(id => { const c = resolveCreatorById(id)!; const youtube = c.platforms?.youtube; return mergePlatforms(c, youtube ? get(youtube).then(f => ({ ...f, id })) : demoFeed(id)); }));
 return NextResponse.json({ feeds }, { headers: { 'Cache-Control': 'no-store' } });
}
