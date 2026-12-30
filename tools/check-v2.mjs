import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const {contract,asset}=JSON.parse(readFileSync(new URL("../web/src/v2-receipts.json",import.meta.url)));
const [site,base]=process.argv.slice(2);
async function get(path,status=200) {
 const res=await fetch(base+"/api"+path,{headers:{Origin:site},signal:AbortSignal.timeout(25000)});
 console.log(path,res.status);
 assert.equal(res.status,status,path);
 assert.ok(["*",site].includes(res.headers.get("access-control-allow-origin")), "CORS "+path);
 return path.endsWith(".csv")?res.text():res.json();
}
assert.equal((await get("/health")).contract,contract);
assert.ok((await get("/programmes")).count>=2);
for(const id of [0,1]){
 const path="/programmes/"+id;
 const p=await get(path);
 assert.equal(p.contract,contract);
 assert.equal(p.asset,asset);
 const doc=await get(path+"/report.json");
 assert.equal(doc.metadata.version,"v2");
 assert.equal(doc.metadata.accepted,id?1:3);
 assert.equal(doc.revealedTotal,id?null:"41000000");
 assert.equal(doc.status,id?"finalized":"revealed");
 const csv=await get(path+"/report.csv");
 assert.ok(csv.includes(asset)&&csv.includes(contract)&&csv.includes("TOTAL")&&csv.includes(id?"sealed":"41000000"));
}
await get("/programmes/invalid",400);
await get("/programmes/999999999",404);
await get("/programmes/0/grants");
await get("/programmes/0/grant/0x1740763dC89da62E3229D2E63B4585608F6da73b/0x520CCC029166248eb932354878440a9f4e13b8E9");
console.log("V2 API PASS");