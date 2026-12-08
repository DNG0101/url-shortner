import {resolveStoredLink,LEGACY} from "./codec.mjs";
const RAW="https://raw.githubusercontent.com/DNG0101/url-shortner/main/data/urls.json";
const $=id=>document.getElementById(id);
async function redirect(code){
  $("creator").hidden=true;
  $("redirect").hidden=false;
  const title=$("redirect-title"),detail=$("redirect-status");
  try{
    if(!LEGACY.test(code)){
      title.textContent="Unsupported link";
      detail.textContent="Older self-contained links are retired. Ask the creator for a new compact short URL.";
      return;
    }
    const res=await fetch(RAW+"?v="+Date.now(),{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error("GitHub link database unavailable.");
    const record=resolveStoredLink(await res.json(),code);
    if(!(Date.parse(record.expires_at)>Date.now())){const e=Error("Link expired.");e.expired=true;throw e;}
    title.textContent="Opening destination…";
    detail.textContent="Continuing in your browser.";
    location.replace(record.url);
  }catch(err){
    title.textContent=err.expired?"Link expired or not found":"Unable to open link";
    detail.textContent=err.expired?"The link is no longer active.":err.message||"Check the link and try again.";
  }
}
window.addEventListener("hashchange",()=>location.reload());
$("startup").hidden=true;
if(location.hash.length>1)redirect(location.hash.slice(1));else $("creator").hidden=false;
