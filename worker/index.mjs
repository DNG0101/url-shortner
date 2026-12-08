const API="https://api.github.com/repos/DNG0101/url-shortner/contents/data/urls.json";
const ORIGIN="https://dng0101.github.io";
const CODE=/^[A-Za-z0-9_-]{16}$/;
const MAX_BYTES=250000;
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function reply(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
}
export function destination(value){
  if(typeof value!=="string"||value.length>4096)throw new HttpError(400,"Invalid URL.");
  let u;try{u=new URL(value);}catch{throw new HttpError(400,"Invalid URL.");}
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password||u.href.length>4096)throw new HttpError(400,"Only HTTP/HTTPS URLs without credentials are allowed.");
  if(u.hostname==="dng0101.github.io"&&u.pathname.startsWith("/url-shortner"))throw new HttpError(400,"Cannot shorten a ShortLink URL.");
  if(u.hostname.endsWith(".workers.dev")&&u.hostname.startsWith("url-shortner-api."))throw new HttpError(400,"Cannot shorten the service URL.");
  return u.href;
}
export function validate(db){
  if(!db||db.version!==1||!Array.isArray(db.urls))throw new HttpError(503,"Database unavailable.");
  const seen=new Set();
  for(const r of db.urls){
    if(!r||!CODE.test(r.id)||seen.has(r.id)||typeof r.original_url!=="string"||!Number.isInteger(r.validity_hours)||r.validity_hours<1||r.validity_hours>8760||!Number.isFinite(Date.parse(r.created_at))||Date.parse(r.expires_at)!==Date.parse(r.created_at)+r.validity_hours*3600000)throw new HttpError(503,"Database unavailable.");
    seen.add(r.id);
  }
  return db;
}
export function isActive(r,now=Date.now()){return Date.parse(r.expires_at)>now;}
function encode(bytes){let str="";for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str);}
function decode(str){return new TextDecoder().decode(Uint8Array.from(atob(str),c=>c.charCodeAt(0)));}
function makeCode(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g,"-").replace(/\//g,"_");}
async function github(env,method,body){
  if(!env.GITHUB_TOKEN)throw new HttpError(503,"Service is not configured.");
  return fetch(API+(method==="GET"?"?ref=main":""),{method,headers:{Authorization:"Bearer "+env.GITHUB_TOKEN,Accept:"application/vnd.github+json","Content-Type":"application/json","User-Agent":"DNG0101-ShortLink","X-GitHub-Api-Version":"2022-11-28","Cache-Control":"no-cache"},body:body?JSON.stringify(body):undefined,redirect:"error",signal:AbortSignal.timeout(8000)});
}
async function read(env){
  const res=await github(env,"GET");if(!res.ok)throw new HttpError(503,"Storage temporarily unavailable.");
  const file=await res.json();
  if(typeof file.sha!=="string"||typeof file.content!=="string")throw new HttpError(503,"Storage temporarily unavailable.");
  return {sha:file.sha,db:validate(JSON.parse(decode(file.content)))};
}
async function bodyJson(req){
  if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))throw new HttpError(415,"JSON required.");
  const reader=req.body?.getReader();if(!reader)throw new HttpError(400,"Missing request body.");
  const chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>8192){await reader.cancel();throw new HttpError(413,"Request too large.");}chunks.push(value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new HttpError(400,"Invalid JSON.");}
}
async function limit(env,binding,key){
  if(!env[binding])throw new HttpError(503,"Service rate limiting is not configured.");
  if(!(await env[binding].limit({key})).success)throw new HttpError(429,"Too many requests. Please try again in a minute.");
}
async function create(req,env){
  // CORS protects the browser integration, not the public API; rate limits are required.
  if(req.headers.get("Origin")!==ORIGIN)throw new HttpError(403,"Use the official website.");
  const ip=req.headers.get("CF-Connecting-IP")||"unknown";
  await limit(env,"CREATE_IP",ip);await limit(env,"CREATE_GLOBAL","all");
  const input=await bodyJson(req);
  if(!input||typeof input!=="object")throw new HttpError(400,"Invalid request.");
  const url=destination(input.url),hours=input.hours;
  if(!Number.isInteger(hours)||hours<1||hours>8760)throw new HttpError(400,"Validity must be 1–8760 whole hours.");
  const now=Date.now();
  const record={id:makeCode(),original_url:url,created_at:new Date(now).toISOString(),validity_hours:hours,expires_at:new Date(now+hours*3600000).toISOString()};
  for(let attempt=0;attempt<4;attempt++){
    const {sha,db}=await read(env);
    const existing=db.urls.find(r=>r.id===record.id);
    if(existing){
      if(existing.original_url===record.original_url&&existing.created_at===record.created_at&&existing.validity_hours===hours)return reply(record,201);
      record.id=makeCode();continue;
    }
    const updated={...db,urls:[...db.urls.filter(r=>isActive(r)),record]};
    const bytes=new TextEncoder().encode(JSON.stringify(updated,null,2)+"\n");
    if(bytes.length>MAX_BYTES)throw new HttpError(503,"Active database capacity reached. Try after some links expire.");
    let res;
    try{res=await github(env,"PUT",{message:"Create temporary short link",content:encode(bytes),sha,branch:"main"});}
    catch{if(attempt===3)throw new HttpError(503,"Save result uncertain. Try again later.");await sleep(250*(attempt+1));continue;}
    if(res.ok)return reply(record,201);
    if([409,422,500,502,503,504].includes(res.status)&&attempt<3){await sleep(250*(attempt+1));continue;}
    throw new HttpError(503,"Storage temporarily unavailable. Try later.");
  }
  throw new HttpError(503,"Concurrent update. Try later.");
}
export default {async fetch(req,env){
  try{
    const path=new URL(req.url).pathname;
    if(req.method==="OPTIONS"&&path.startsWith("/api/links")){
      if(req.headers.get("Origin")!==ORIGIN)return reply({error:"Origin not allowed."},403);
      return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600","Vary":"Origin","Cache-Control":"no-store"}});
    }
    if(req.method==="GET"&&path==="/health")return reply({status:"ok",configured:!!env.GITHUB_TOKEN&&!!env.CREATE_IP&&!!env.CREATE_GLOBAL&&!!env.READ_IP});
    if(req.method==="POST"&&path==="/api/links")return await create(req,env);
    if(req.method==="GET"&&path.startsWith("/api/links/")){
      const id=path.slice("/api/links/".length);
      if(!CODE.test(id))return reply({error:"Link not found."},404);
      await limit(env,"READ_IP",req.headers.get("CF-Connecting-IP")||"unknown");
      const {db}=await read(env),record=db.urls.find(r=>r.id===id);
      if(!record)return reply({error:"Link expired or not found."},404);
      if(!isActive(record))return reply({error:"Link expired."},410);
      return reply({url:destination(record.original_url)});
    }
    return reply({error:"Not found."},404);
  }catch(err){return reply({error:err instanceof HttpError?err.message:"Service temporarily unavailable."},err instanceof HttpError?err.status:503);}
}};
