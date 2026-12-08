"use strict";
const RAW="https://raw.githubusercontent.com/DNG0101/url-shortner/main/data/urls.json";
const $=id=>document.getElementById(id);
const CODE=/^[A-Za-z0-9_-]{16}$/;
const MAX_HOURS=8760;
let busy=false;
function endpoint() {
  const value=window.SHORTLINK_API;
  if (!value) return null;
  const u=new URL(value);
  if (u.protocol!=="https:"||!u.hostname.endsWith(".workers.dev")||u.username||u.password||u.pathname!=="/"||u.search||u.hash||u.port) throw Error("Invalid service configuration.");
  return u.origin;
}
function destination(value) {
  if(typeof value!=="string"||value.length>4096) throw Error("Invalid destination.");
  const u=new URL(value);
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password) throw Error("Enter a valid HTTP or HTTPS link without credentials.");
  if(u.hostname==="dng0101.github.io"&&u.pathname.startsWith("/url-shortner")) throw Error("Do not shorten a ShortLink URL.");
  return u.href;
}
function status(message,error=false){$("status").textContent=message;$("status").classList.toggle("error",error);}
async function api(path,options={}){
  const base=endpoint();
  if(!base) throw Error("The link creation service is not configured yet.");
  const res=await fetch(base+path,{...options,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(30000)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok){const err=Error(body.error||"Service unavailable. Try again later.");err.status=res.status;throw err;}
  return body;
}
function showResult(record){
  if(!CODE.test(record.id)||!Number.isFinite(Date.parse(record.expires_at))) throw Error("Invalid service response.");
  const link=new URL("./",location.href);link.hash=record.id;
  $("short").value=link.href;$("open").href=link.href;
  $("expiry").textContent="Expires: "+new Date(record.expires_at).toLocaleString()+" ("+record.validity_hours+" hours from creation)";
  $("result").hidden=false;
}
async function create(event){
  event.preventDefault();if(busy)return;
  busy=true;$("submit").disabled=true;$("result").hidden=true;
  try{
    const url=destination($("url").value.trim()),hours=Number($("hours").value);
    if(!Number.isInteger(hours)||hours<1||hours>MAX_HOURS)throw Error("Enter whole hours from 1 to 8760.");
    status("Creating your short URL…");
    const record=await api("/api/links",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url,hours})});
    showResult(record);status("Saved to GitHub. Your short link is ready.");
  }catch(err){status(err.message||"Unable to create link.",true);}
  finally{busy=false;$("submit").disabled=false;}
}
async function redirect(code){
  $("creator").hidden=true;$("redirect").hidden=false;
  const title=$("redirect-title"),detail=$("redirect-status");
  if(!CODE.test(code)){title.textContent="Invalid short link";detail.textContent="Check your link.";return;}
  try{
    let target;
    if(endpoint()){
      target=(await api("/api/links/"+code)).url;
    }else{
      // Preserve existing links until the anonymous backend is configured.
      const res=await fetch(RAW+"?v="+Date.now(),{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(12000)});
      if(!res.ok)throw Error("Database unavailable.");
      const db=await res.json(),r=db.urls.find(x=>x.id===code);
      if(!r||!(Date.parse(r.expires_at)>Date.now())){const err=Error("Link expired or not found");err.status=404;throw err;}
      target=r.original_url;
    }
    detail.textContent="Redirecting…";location.replace(destination(target));
  }catch(err){
    title.textContent=[404,410].includes(err.status)?"Link expired or not found":"Unable to open link";
    detail.textContent=[404,410].includes(err.status)?"The link is no longer active.":"The service is unavailable. Please try again.";
  }
}
$("create").addEventListener("submit",create);
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("short").value);status("Short URL copied.");}catch{$("short").select();status("Select and copy the URL manually.");}});
function markPreset(){document.querySelectorAll("[data-hours]").forEach(b=>b.classList.toggle("active",b.dataset.hours===$("hours").value));}
document.querySelectorAll("[data-hours]").forEach(b=>b.addEventListener("click",()=>{$("hours").value=b.dataset.hours;markPreset();}));
$("hours").addEventListener("input",markPreset);
window.addEventListener("hashchange",()=>location.reload());
markPreset();
if(location.hash.length>1){redirect(location.hash.slice(1));}else{$("creator").hidden=false;try{if(!endpoint()){$("submit").disabled=true;status("Link creation is temporarily unavailable: the service owner must configure the backend.",true);}}catch(err){$("submit").disabled=true;status(err.message,true);}}
