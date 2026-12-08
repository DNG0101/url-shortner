"use strict";
const REPO = "DNG0101/url-shortner";
const API = "https://api.github.com/repos/" + REPO + "/contents/data/urls.json";
const RAW = "https://raw.githubusercontent.com/" + REPO + "/main/data/urls.json";
const $ = id => document.getElementById(id);
const CODE = /^[A-Za-z0-9_-]{16}$/;
const MAX_HOURS = 8760;
let token = "", busy = false;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const active = (r, now = Date.now()) => Number.isFinite(Date.parse(r.expires_at)) && Date.parse(r.expires_at) > now;
function destination(value) {
  if (typeof value !== "string" || value.length > 4096) throw Error("Invalid destination.");
  const u = new URL(value);
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) throw Error("Only HTTP/HTTPS URLs without credentials are allowed.");
  if (u.origin === location.origin && u.pathname.startsWith("/url-shortner/")) throw Error("Do not shorten a ShortLink URL.");
  return u.href;
}
function validate(db) {
  if (!db || db.version !== 1 || !Array.isArray(db.urls)) throw Error("Invalid JSON database; no changes made.");
  const seen = new Set();
  for (const r of db.urls) {
    if (!r || !CODE.test(r.id) || seen.has(r.id) || typeof r.original_url !== "string" ||
        !Number.isInteger(r.validity_hours) || r.validity_hours < 1 || r.validity_hours > MAX_HOURS ||
        !Number.isFinite(Date.parse(r.created_at)) || Date.parse(r.expires_at) !== Date.parse(r.created_at) + r.validity_hours * 3600000) throw Error("Invalid JSON record; no changes made.");
    seen.add(r.id);
  }
  return db;
}
function encode(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function decode(text) { return new TextDecoder().decode(Uint8Array.from(atob(text), c => c.charCodeAt(0))); }
function makeCode() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g,"-").replace(/\//g,"_");
}
function status(message, error = false) { $("status").textContent = message; $("status").classList.toggle("error", error); }
async function publicDB() {
  const res = await fetch(RAW + "?v=" + Date.now(), {cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw Error("Cannot read GitHub database (" + res.status + ").");
  return validate(await res.json());
}
async function request(method, body) {
  const res = await fetch(API + (method === "GET" ? "?ref=main&v="+Date.now() : ""), {
    method, headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"},
    body:body ? JSON.stringify(body) : undefined, cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)
  });
  return res;
}
function apiError(res) {
  if ([401,403,404].includes(res.status)) return Error("GitHub denied access. Check token expiry, selected repository and Contents write permission.");
  if (res.status === 429) return Error("GitHub rate limit reached. Try later.");
  return Error("GitHub request failed (" + res.status + ").");
}
async function save(record) {
  for (let attempt=0; attempt<5; attempt++) {
    const response=await request("GET");
    if (!response.ok) throw apiError(response);
    const file=await response.json();
    const db=validate(JSON.parse(decode(file.content)));
    const existing=db.urls.find(r=>r.id===record.id);
    if (existing) {
      if (existing.original_url===record.original_url && existing.created_at===record.created_at) return;
      throw Error("Short code collision. Submit again.");
    }
    db.urls=db.urls.filter(r=>active(r));
    db.urls.push(record);
    const data=JSON.stringify(db,null,2)+"\n";
    if (new TextEncoder().encode(data).length>900000) throw Error("Database size limit reached. Wait for links to expire.");
    let result;
    try { result=await request("PUT",{message:"Create temporary short link",content:encode(data),sha:file.sha,branch:"main"}); }
    catch (err) { if (attempt===4) throw Error("Save result uncertain. Check GitHub JSON before retrying."); await pause(500*(attempt+1)); continue; }
    if (result.ok) return;
    if ([409,422,500,502,503,504].includes(result.status) && attempt<4) { await pause(500*(attempt+1)); continue; }
    throw apiError(result);
  }
  throw Error("Concurrent update conflict. Please try again.");
}
function showResult(record) {
  const link=new URL("./", location.href); link.hash=record.id;
  $("short").value=link.href; $("open").href=link.href;
  $("expiry").textContent="Expires: "+new Date(record.expires_at).toLocaleString()+" ("+record.validity_hours+" hours from creation)";
  $("result").hidden=false;
}
async function create(event) {
  event.preventDefault(); if (busy) return;
  if ($("token").value.trim()) {token=$("token").value.trim(); $("token").value="";}
  if (!token) { $("auth").open=true; $("token").focus(); status("Authorize GitHub once in this tab to save links.",true); return; }
  busy=true; $("submit").disabled=true; $("forget").disabled=true; $("result").hidden=true;
  try {
    const url=destination($("url").value.trim()), hours=Number($("hours").value);
    if (!Number.isInteger(hours)||hours<1||hours>MAX_HOURS) throw Error("Enter whole hours from 1 to 8760.");
    const now=Date.now();
    const record={id:makeCode(),original_url:url,created_at:new Date(now).toISOString(),validity_hours:hours,expires_at:new Date(now+hours*3600000).toISOString()};
    status("Saving to GitHub…");
    await save(record);
    showResult(record);
    status("Saved to GitHub. Checking public availability…");
    for (let i=0;i<4;i++) {
      try { if ((await publicDB()).urls.some(r=>r.id===record.id && active(r))) {status("Short link is active and ready to share."); return;} } catch {}
      if (i<3) await pause(1500);
    }
    status("Saved successfully. GitHub public cache may take time to refresh. Retry opening the link before sharing.");
  } catch (error) {status(error.message || "Unable to create link.",true);}
  finally {busy=false;$("submit").disabled=false;$("forget").disabled=false;}
}
async function redirect(code) {
  $("creator").hidden=true; $("redirect").hidden=false;
  const title=$("redirect-title"), detail=$("redirect-status");
  if (!CODE.test(code)) {title.textContent="Invalid short link";detail.textContent="Check the link and try again.";return;}
  try {
    const db=await publicDB(), record=db.urls.find(r=>r.id===code);
    if (!record || !active(record)) {title.textContent="Link expired or not found";detail.textContent="The validity period may have ended, or GitHub may not have published the new record yet.";return;}
    const url=destination(record.original_url);
    detail.textContent="Redirecting to the destination…";
    location.replace(url);
  } catch {title.textContent="Unable to open link";detail.textContent="The database is unavailable or the destination is invalid. Try again later.";}
}
function route() {
  if (location.hash.length>1) {redirect(location.hash.slice(1));return;}
  $("redirect").hidden=true;$("creator").hidden=false;
}
$("create").addEventListener("submit",create);
$("forget").addEventListener("click",()=>{token="";$("token").value="";status("GitHub authorization cleared.");});
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("short").value);status("Short URL copied.");}catch{$("short").select();status("Select and copy the URL manually.");}});
function markPreset() {document.querySelectorAll("[data-hours]").forEach(b=>b.classList.toggle("active",b.dataset.hours===$("hours").value));}
document.querySelectorAll("[data-hours]").forEach(b=>b.addEventListener("click",()=>{$("hours").value=b.dataset.hours;markPreset();}));
$("hours").addEventListener("input",markPreset);
window.addEventListener("hashchange",()=>location.reload());
markPreset();route();
