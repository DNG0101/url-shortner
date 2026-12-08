import {createLink,readLink,destination,LEGACY} from "./codec.mjs";
const RAW="https://raw.githubusercontent.com/DNG0101/url-shortner/main/data/urls.json";
const $=id=>document.getElementById(id);
let busy=false,current=null,pendingDestination=null;
function status(message,error=false){$("status").textContent=message;$("status").classList.toggle("error",error);}
async function create(event){
  event.preventDefault();if(busy)return;
  busy=true;$("submit").disabled=true;$("result").hidden=true;current=null;
  try{
    const record=await createLink($("url").value.trim(),Number($("hours").value));
    const link=new URL("./",location.href);link.hash=record.fragment;
    current={mode:"self-contained",original_url:record.original_url,short_url:link.href,created_at:record.created_at,validity_hours:record.validity_hours,expires_at:record.expires_at};
    $("short").value=link.href;$("open").href=link.href;
    $("expiry").textContent="Expires: "+new Date(record.expires_at).toLocaleString();
    const before=record.original_url.length,after=link.href.length;
    $("length").textContent=before+" → "+after+" characters. "+(after<before?"Compressed link is shorter.":"This link is not shorter; its destination and expiry are embedded.");
    $("result").hidden=false;status("Link generated instantly. No repository write was performed.");
  }catch(err){status(err.message||"Unable to create link.",true);}
  finally{busy=false;$("submit").disabled=false;}
}
async function redirect(code){
  $("creator").hidden=true;$("redirect").hidden=false;
  const title=$("redirect-title"),detail=$("redirect-status");
  try{
    let target,expiresAt;
    if(LEGACY.test(code)){
      const res=await fetch(RAW+"?v="+Date.now(),{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(12000)});
      if(!res.ok)throw Error("Existing link database unavailable.");
      const db=await res.json();
      if(db.version!==1||!Array.isArray(db.urls))throw Error("Invalid existing database.");
      const record=db.urls.find(r=>r&&r.id===code);
      if(!record||!(Date.parse(record.expires_at)>Date.now())){const e=Error("Link expired or not found.");e.expired=true;throw e;}
      target=destination(record.original_url);
      expiresAt=record.expires_at;
    }else{const record=await readLink(code);target=record.url;expiresAt=record.expires_at;}
    const u=new URL(target);
    pendingDestination={url:u.href,expiresAt:Date.parse(expiresAt)};
    title.textContent="Check destination";
    detail.textContent="This link is active. Review the address before continuing.";
    $("destination-host").textContent=u.hostname;
    $("destination-url").textContent=u.href;
    $("destination-expiry").textContent="Expires: "+new Date(expiresAt).toLocaleString();
    if(u.protocol==="http:")$("destination-warning").textContent="Warning: this destination uses unencrypted HTTP. Only continue if you trust it; do not enter sensitive information.";
    $("destination-preview").hidden=false;
  }catch(err){pendingDestination=null;$("destination-preview").hidden=true;title.textContent=err.expired?"Link expired or not found":"Unable to open link";detail.textContent=err.expired?"The selected validity period may have ended.":err.message||"Check the link and try again.";}
}
$("continue").addEventListener("click",()=>{
  if(!pendingDestination)return;
  if(!Number.isFinite(pendingDestination.expiresAt)||Date.now()>=pendingDestination.expiresAt){
    pendingDestination=null;$("destination-preview").hidden=true;$("redirect-title").textContent="Link expired";$("redirect-status").textContent="The validity period has ended.";return;
  }
  location.assign(pendingDestination.url);
});
$("create").addEventListener("submit",create);
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("short").value);status("Link copied.");}catch{$("short").select();status("Select and copy the URL manually.");}});
$("export").addEventListener("click",()=>{if(!current)return;const url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)+"\n"],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="shortlink.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
function markPreset(){document.querySelectorAll("[data-hours]").forEach(b=>b.classList.toggle("active",b.dataset.hours===$("hours").value));}
document.querySelectorAll("[data-hours]").forEach(b=>b.addEventListener("click",()=>{$("hours").value=b.dataset.hours;markPreset();}));
$("hours").addEventListener("input",markPreset);
window.addEventListener("hashchange",()=>location.reload());
markPreset();$("startup").hidden=true;if(location.hash.length>1)redirect(location.hash.slice(1));else $("creator").hidden=false;
