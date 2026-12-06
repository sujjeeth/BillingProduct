process.env.NODE_ENV="development";global.window=new EventTarget();
const ops=require("../../../src/services/school-operations.ts");
const {auth,demoAccount}=require("../../../src/features/auth/service.ts");
(async()=>{await auth.signIn(demoAccount.email,demoAccount.password);
const c=ops.transitionConfiguration();
const v={source:c.source.id,destination:c.targets[0].id,mappings:c.mappings,exceptions:c.roster.map(r=>({id:r.id,outcome:"Repeat current class",to:r.grade,section:""})),optional:[],includeFees:false};
let times=[];
for(let i=0;i<25;i++){const start=performance.now();ops.transitionPreview(v);if(i>=4) times.push(performance.now()-start)}
console.log(c.roster.length,times.sort((a,b)=>a-b)[10])})();
