const MAX=4096, MAX_PAYLOAD=MAX+4;
const BASE64=/^[A-Za-z0-9_-]+$/;
export const LEGACY=/^(?:[A-Za-z0-9_-]{8}|[A-Za-z0-9_-]{16})$/;
export function destination(value){
  if(typeof value!=="string"||value.length>MAX)throw Error("Invalid or oversized URL.");
  const u=new URL(value);
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw Error("Only HTTP and HTTPS URLs without credentials are supported.");
  if(u.hostname==="dng0101.github.io"&&(u.pathname==="/url-shortner"||u.pathname.startsWith("/url-shortner/")))throw Error("Cannot shorten another ShortLink URL.");
  if(new TextEncoder().encode(u.href).length>MAX)throw Error("Normalized URL exceeds 4096 bytes.");
  return u.href;
}
function encode(bytes){let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function decode(s){
  if(!BASE64.test(s)||s.length>Math.ceil(MAX_PAYLOAD*4/3)||s.length%4===1)throw Error("Invalid link data.");
  const b=Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
  if(encode(b)!==s)throw Error("Invalid encoding.");
  return b;
}
async function transform(bytes,stream,max){
  const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error("Link data is too large.");}chunks.push(value);}}
  finally{reader.releaseLock();}
  const out=new Uint8Array(n);let pos=0;for(const chunk of chunks){out.set(chunk,pos);pos+=chunk.byteLength;}return out;
}
export async function createLink(value,hours,now=Date.now()){
  const url=destination(value);
  if(!Number.isInteger(hours)||hours<1||hours>8760)throw Error("Enter whole hours from 1 to 8760.");
  const expires=Math.floor(now/1000)+hours*3600;
  if(!Number.isSafeInteger(expires)||expires<1||expires>0xffffffff)throw Error("Invalid expiration time.");
  const urlBytes=new TextEncoder().encode(url),bytes=new Uint8Array(urlBytes.length+4);
  new DataView(bytes.buffer).setUint32(0,expires);
  bytes.set(urlBytes,4);
  let mode="u",payload=bytes;
  if(typeof CompressionStream==="function"){
    try{const compressed=await transform(bytes,new CompressionStream("deflate"),MAX_PAYLOAD+128);if(compressed.length<bytes.length){mode="z";payload=compressed;}}catch{}
  }
  return {fragment:mode+"."+encode(payload),original_url:url,created_at:new Date(now).toISOString(),validity_hours:hours,expires_at:new Date(expires*1000).toISOString()};
}
export async function readLink(fragment,now=Date.now()){
  if(!/^[uz]\./.test(fragment))throw Error("Invalid link.");
  let bytes=decode(fragment.slice(2));
  if(fragment[0]==="z"){
    if(typeof DecompressionStream!=="function")throw Error("Please use a modern browser to open compressed links.");
    bytes=await transform(bytes,new DecompressionStream("deflate"),MAX_PAYLOAD);
  }
  if(bytes.length<5||bytes.length>MAX_PAYLOAD)throw Error("Invalid link data.");
  const expires=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0)*1000;
  if(now>=expires){const e=Error("Link expired.");e.expired=true;throw e;}
  const url=destination(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(4)));
  return {url,expires_at:new Date(expires).toISOString()};
}

export function resolveStoredLink(db,code,now=Date.now()){
  if(!LEGACY.test(code)||!db||db.version!==1||!Array.isArray(db.urls))throw Error("Invalid link database or identifier.");
  const records=db.urls.filter(r=>r&&r.id===code);
  if(records.length>1)throw Error("Duplicate identifier in link database.");
  const record=records[0];
  if(!record||!(Date.parse(record.expires_at)>now)){
    const e=Error("Link expired or not found.");e.expired=true;throw e;
  }
  return {url:destination(record.original_url),expires_at:record.expires_at};
}
