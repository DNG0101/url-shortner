import test from "node:test";
import assert from "node:assert/strict";
import worker,{destination,validate,isActive} from "./index.mjs";
const row={id:"abcdefghijklmnop",original_url:"https://example.com/",created_at:"2026-01-01T00:00:00.000Z",validity_hours:1,expires_at:"2026-01-01T01:00:00.000Z"};
test("validates destinations",()=>{assert.equal(destination("https://example.com"),"https://example.com/");for(const bad of ["javascript:alert(1)","https://a:b@example.com","https://dng0101.github.io/url-shortner/#abc"])assert.throws(()=>destination(bad));});
test("exact expiry and invalid JSON",()=>{assert.equal(isActive(row,Date.parse(row.expires_at)),false);assert.equal(isActive(row,Date.parse(row.expires_at)-1),true);assert.throws(()=>validate({version:1,urls:[row,row]}));});
test("anonymous create requires configured service",async()=>{const req=new Request("https://test.workers.dev/api/links",{method:"POST",headers:{Origin:"https://dng0101.github.io","Content-Type":"application/json"},body:JSON.stringify({url:"https://example.com",hours:1})});assert.equal((await worker.fetch(req,{})).status,503);});
test("mocked GitHub round trip and expiry",async()=>{
 const originalFetch=globalThis.fetch;let db={version:1,urls:[]},sha="s1",conflict=true;
 globalThis.fetch=async(url,opts)=>{if(opts.method==="GET")return Response.json({sha,content:Buffer.from(JSON.stringify(db)).toString("base64")});const b=JSON.parse(opts.body);if(conflict){conflict=false;return new Response(null,{status:409});}assert.equal(b.sha,sha);db=JSON.parse(Buffer.from(b.content,"base64").toString());sha="s2";return Response.json({});};
 const allow={limit:async()=>({success:true})},env={GITHUB_TOKEN:"test",CREATE_IP:allow,CREATE_GLOBAL:allow,READ_IP:allow};
 try{const req=new Request("https://test.workers.dev/api/links",{method:"POST",headers:{Origin:"https://dng0101.github.io","Content-Type":"application/json"},body:JSON.stringify({url:"https://example.com",hours:1})});
 const res=await worker.fetch(req,env);assert.equal(res.status,201);const record=await res.json();assert.equal(db.urls.length,1);
 const open=()=>worker.fetch(new Request("https://test.workers.dev/api/links/"+record.id),env);
 assert.equal((await (await open()).json()).url,"https://example.com/");
 db.urls[0].created_at=row.created_at;db.urls[0].expires_at=row.expires_at;assert.equal((await open()).status,410);
 }finally{globalThis.fetch=originalFetch;}
});
test("rate limit rejects creation",async()=>{const req=new Request("https://test.workers.dev/api/links",{method:"POST",headers:{Origin:"https://dng0101.github.io","Content-Type":"application/json"},body:"{}"});assert.equal((await worker.fetch(req,{CREATE_IP:{limit:async()=>({success:false})}})).status,429);});
