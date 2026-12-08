import test from "node:test";
import assert from "node:assert/strict";
import {createLink,readLink,destination,LEGACY,resolveStoredLink} from "../assets/codec.mjs";
const now=Date.UTC(2026,11,9);
test("round trip and expiration boundary",async()=>{
 const r=await createLink("https://example.com/path?a=1",2,now);
 assert.equal((await readLink(r.fragment,now)).url,r.original_url);
 assert.equal(Date.parse(r.expires_at),now+7200000);
 assert.equal((await readLink(r.fragment,now+7199999)).url,r.original_url);
 await assert.rejects(readLink(r.fragment,now+7200000),e=>e.expired===true);
 assert.equal(LEGACY.test(r.fragment),false);
});
test("compresses repeated long data",async()=>{
 const r=await createLink("https://example.com/?q="+"abc123".repeat(300),1,now);
 assert.equal(r.fragment[0],"z");
 assert.ok(r.fragment.length<r.original_url.length);
 assert.equal((await readLink(r.fragment,now)).url,r.original_url);
});
test("unicode and short links",async()=>{
 for(const url of ["https://example.com/తెలుగు","https://x.co"]){const r=await createLink(url,1,now);assert.equal((await readLink(r.fragment,now)).url,new URL(url).href);}
});
test("invalid inputs rejected",async()=>{
 for(const u of ["javascript:alert(1)","https://a:b@example.com","https://dng0101.github.io/url-shortner/#x","https://example.com/"+"a".repeat(5000)])assert.throws(()=>destination(u));
 for(const h of [0,1.5,8761])await assert.rejects(createLink("https://example.com",h,now));
 for(const f of ["z.!","u.A","z.AAAA","u.AAAA","u."+"A".repeat(7000)])await assert.rejects(readLink(f,now));
});
test("uncompressed fallback",async()=>{
 const original=globalThis.CompressionStream;
 try{globalThis.CompressionStream=undefined;const r=await createLink("https://example.com",1,now);assert.equal(r.fragment[0],"u");assert.equal((await readLink(r.fragment,now)).url,"https://example.com/");}
 finally{globalThis.CompressionStream=original;}
});

test("stored compact code resolves directly only before expiry",()=>{
 const expires=new Date(now+3600000).toISOString();
 const row={id:"aB2xY7kQ",original_url:"https://example.com/path",expires_at:expires};
 const db={version:1,urls:[row]};
 assert.equal(resolveStoredLink(db,row.id,now).url,row.original_url);
 assert.throws(()=>resolveStoredLink(db,row.id,now+3600000),e=>e.expired===true);
 assert.throws(()=>resolveStoredLink(db,"missing1",now),e=>e.expired===true);
 assert.throws(()=>resolveStoredLink({version:1,urls:[row,row]},row.id,now));
 assert.throws(()=>resolveStoredLink({version:1,urls:[{...row,original_url:"javascript:alert(1)"}]},row.id,now));
});
