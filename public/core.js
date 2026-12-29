export const MAX_BYTES=2*1024*1024,MAX_OPERATIONS=600,MAX_SCAN_NODES=20000;
const METHODS=['get','put','post','delete','options','head','patch','trace'];
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const obj=x=>isObj(x)?x:{};
const has=(x,k)=>Object.hasOwn(x,k);
const safeKeys=x=>Object.keys(obj(x)).sort();
const keysSet=x=>new Set(Array.isArray(x)?x.filter(i=>typeof i==='string'):[]);
const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
const primitiveTypes=new Set(['string','number','integer','boolean','array','object','null']);
const mediaName=s=>String(s).split(';')[0];
const basicType=s=>typeof s==='string'&&primitiveTypes.has(s)?s:'other';
export function parse(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw new Error('Provide OpenAPI JSON no larger than 2 MB.');
 let x;try{x=JSON.parse(text)}catch{throw new Error('Invalid JSON. Export the specification as JSON, not YAML.')}
 if(!isObj(x)||typeof x.openapi!=='string'||!/^3\.[01]\.\d+(?:[-+].+)?$/.test(x.openapi)||!isObj(x.paths))throw new Error('Use an OpenAPI 3.0 or 3.1 JSON document with a paths object.');
 let nodes=0,refs=0,complex=0;const stack=[[x,0]];
 while(stack.length){const [v,d]=stack.pop();if(++nodes>MAX_SCAN_NODES||d>80)throw new Error('Specification exceeds the safe review complexity limit.');if(Array.isArray(v)){for(const y of v)stack.push([y,d+1])}else if(isObj(v)){if(has(v,'$ref'))refs++;if(['oneOf','anyOf','allOf','not','discriminator'].some(k=>has(v,k)))complex++;for(const y of Object.values(v))stack.push([y,d+1])}}
 const ops=new Map();
 for(const path of safeKeys(x.paths)){if(!path.startsWith('/'))continue;const item=x.paths[path];if(!isObj(item))continue;
 for(const method of METHODS){if(isObj(item[method]))ops.set(method.toUpperCase()+' '+path,{method:method.toUpperCase(),path,op:item[method],base:item,global:x})}
 }
 if(ops.size>MAX_OPERATIONS)throw new Error('Specification exceeds the 600-operation review limit.');
 return {ops,refs,complex,version:x.openapi,security:x.security,components:obj(x.components)};
}
function params(a){
 const found=new Map();for(const list of [a.base.parameters,a.op.parameters])if(Array.isArray(list))for(const p of list){if(isObj(p)&&typeof p.name==='string'&&['path','query','header','cookie'].includes(p.in))found.set(p.in+':'+p.name,p)}return found
}
function types(s){const t=obj(s).type;return (Array.isArray(t)?t:typeof t==='string'?[t]:[]).map(basicType).sort()}
function enumSet(s){return new Set(Array.isArray(obj(s).enum)?s.enum.map(v=>JSON.stringify(v)):[])}
function scanSchema(before,after,emit,where,depth=0){
 if(depth>12){emit('review','Nested schema exceeds inline review depth',where);return}
 const a=obj(before),b=obj(after);
 if(has(a,'$ref')||has(b,'$ref')){if(a.$ref!==b.$ref)emit('review','Reference changed; resolve manually',where);return}
 if(differs(types(a),types(b)))emit('risk','Inline schema type changed',where);
 const enA=enumSet(a),enB=enumSet(b);
 if(enA.size!==enB.size||[...enA].some(v=>!enB.has(v)))emit('risk','Enum values changed (values omitted)',where);
 const ar=keysSet(a.required),br=keysSet(b.required);
 for(const field of br)if(!ar.has(field))emit('risk','Property became required',where+'.'+field);
 for(const field of ar)if(!br.has(field))emit('review','Property no longer required',where+'.'+field);
 for(const k of safeKeys(a.properties))if(!has(obj(b.properties),k))emit('risk','Inline property removed',where+'.'+k);
 for(const k of safeKeys(b.properties))if(!has(obj(a.properties),k))emit('added','Inline property added',where+'.'+k);else scanSchema(a.properties[k],b.properties[k],emit,where+'.'+k,depth+1);
 if(a.items||b.items)scanSchema(a.items,b.items,emit,where+'[]',depth+1);
 for(const k of ['minimum','maximum','minLength','maxLength','pattern','minItems','maxItems','additionalProperties','nullable','format','oneOf','anyOf','allOf','not','discriminator'])if(differs(a[k],b[k]))emit('review','Schema constraint changed: '+k,where);
}
function compareContent(a,b,emit,where){
 a=obj(a);b=obj(b);for(const k of safeKeys(a))if(!has(b,k))emit('risk','Media type removed',where+' '+mediaName(k));for(const k of safeKeys(b))if(!has(a,k))emit('added','Media type added',where+' '+mediaName(k));else scanSchema(a[k]?.schema,b[k]?.schema,emit,where+' '+mediaName(k));
}
export function compare(a,b){
 let next=0;const results=[];
 function add(level,summary,op,detail=''){if(results.length>=3000)throw new Error('More than 3000 changes detected. Compare smaller endpoint groups.');results.push({id:++next,level,summary,operation:op,detail})}
 for(const key of a.ops.keys())if(!b.ops.has(key))add('risk','Endpoint removed',key);
 for(const [key,y] of b.ops){const x=a.ops.get(key);if(!x){add('added','Endpoint added',key);continue}
 const emit=(level,summary,detail)=>add(level,summary,key,detail);
 const pa=params(x),pb=params(y);
 for(const [k,p] of pa)if(!pb.has(k))emit('risk','Parameter removed',k);
 for(const [k,p] of pb){const old=pa.get(k);if(!old){emit(p.required?'risk':'added',p.required?'Required parameter added':'Optional parameter added',k);continue}if(!old.required&&p.required)emit('risk','Parameter became required',k);if(old.required&&!p.required)emit('review','Parameter no longer required',k);scanSchema(old.schema,p.schema,emit,k)}
 const rx=obj(x.op.requestBody),ry=obj(y.op.requestBody);
 if(x.op.requestBody&&!y.op.requestBody)emit('risk','Request body removed','request');
 if(!x.op.requestBody&&y.op.requestBody)emit(ry.required?'risk':'added',ry.required?'Required request body added':'Optional request body added','request');
 if(!rx.required&&ry.required&&x.op.requestBody)emit('risk','Request body became required','request');
 compareContent(rx.content,ry.content,emit,'request');
 const ax=obj(x.op.responses),ay=obj(y.op.responses);
 for(const k of safeKeys(ax))if(!has(ay,k))emit('risk','Response status removed','response '+k);
 for(const k of safeKeys(ay))if(!has(ax,k))emit('added','Response status added','response '+k);else compareContent(ax[k]?.content,ay[k]?.content,emit,'response '+k);
 if(differs(x.op.security??x.global.security,y.op.security??y.global.security))emit('review','Security requirements changed','security');
 if(Boolean(x.op.deprecated)!==Boolean(y.op.deprecated))emit('review','Deprecation flag changed','operation');
 }
 if(a.refs||b.refs)add('review','References are present; no references were resolved','Global','Inspect referenced components separately');
 if(a.complex||b.complex)add('review','Complex schema constructs are present','Global','Manually review composition/discriminators');
 if(differs(a.components,b.components))add('review','Component definitions changed','Global','Component values omitted; manually inspect dependencies');
 return {results,baseline:a.ops.size,candidate:b.ops.size,refs:[a.refs,b.refs],counts:Object.fromEntries(['risk','review','added'].map(k=>[k,results.filter(r=>r.level===k).length]))};
}
export function report(diff,decisions){
 // Strict redaction: no user-supplied method paths, fields, statuses, titles or details in exports.
 // Stable local index enables mapping back to on-screen rows without leaking arbitrary spec identifiers.
 return {version:1,tool:'ContractLens',scope:'Heuristic inline comparison; no formal compatibility guarantee.',baselineOperations:diff.baseline,candidateOperations:diff.candidate,counts:diff.counts,references:diff.refs,changes:diff.results.map(r=>({id:r.id,level:r.level,summary:r.summary.replace(/Schema constraint changed: .+$/,'Schema constraint changed'),decision:['open','accepted','follow-up'].includes(decisions[r.id])?decisions[r.id]:'open'}))};
}
export function markdown(r){return '# ContractLens redacted review\n\n'+r.scope+'\n\nBaseline operations: '+r.baselineOperations+' · Candidate operations: '+r.candidateOperations+'\n\nRisk '+r.counts.risk+' / Review '+r.counts.review+' / Added '+r.counts.added+'\n\n| ID | Level | Finding | Decision |\n|---:|---|---|---|\n'+r.changes.map(c=>'| '+c.id+' | '+c.level+' | '+c.summary+' | '+c.decision+' |').join('\n')+'\n\nIdentifiers and arbitrary spec values have been omitted intentionally.\n'}
