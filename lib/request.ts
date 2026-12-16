export async function boundedText(stream:ReadableStream<Uint8Array>|null,limit:number):Promise<string>{
 if(!stream)throw new Error('No body');
 const reader=stream.getReader(), decoder=new TextDecoder();
 let count=0,text='';
 try {
  while(true){const r=await reader.read();if(r.done)break;count+=r.value.length;if(count>limit){void reader.cancel().catch(()=>{});throw new Error('Body too large')}text+=decoder.decode(r.value,{stream:true});}
  return text+decoder.decode();
 }finally{reader.releaseLock()}
}
