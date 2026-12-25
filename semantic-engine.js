/* Koala & Co. free browser semantic scoring engine.
   Transformers.js + Apache-2.0 Xenova/all-MiniLM-L6-v2.
   Model inference runs on the player's device; no paid inference API/server. */
(function(){
  const MODEL="Xenova/all-MiniLM-L6-v2";
  let extractorPromise=null;
  const embeddingCache=new Map();
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  async function load(){
    if(!extractorPromise){
      extractorPromise=(async()=>{
        const {pipeline,env}=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2");
        env.allowLocalModels=false;
        return pipeline("feature-extraction",MODEL,{dtype:"q8"});
      })();
    }
    return extractorPromise;
  }
  async function embedMany(texts){
    const missing=[...new Set(texts.map(t=>t.toLowerCase()).filter(t=>!embeddingCache.has(t)))];
    if(missing.length){
      const pipe=await load();
      const output=await pipe(missing,{pooling:"mean",normalize:true});
      const vectors=output.tolist();
      missing.forEach((word,index)=>embeddingCache.set(word,vectors[index]));
    }
    return texts.map(t=>embeddingCache.get(t.toLowerCase()));
  }
  function cosine(a,b){let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i]}return dot/(Math.sqrt(aa*bb)||1)}
  function toPoints(sim){
    const normalized=clamp((sim-0.18)/(0.76-0.18),0,1);
    return Math.round(Math.pow(normalized,1.22)*1000);
  }
  async function scoreWord(word,clues){
    const vectors=await embedMany([word,...clues]);
    const candidate=vectors[0],values=[];
    for(let i=1;i<vectors.length;i++)values.push(toPoints(cosine(candidate,vectors[i])));
    if(values.length===1)return values[0];
    const harmonic=values.length===2?(2*values[0]*values[1]/Math.max(1,values[0]+values[1])):values.reduce((a,b)=>a+b,0)/values.length;
    return Math.round(harmonic);
  }
  window.KoalaSemantic={load,scoreWord,model:MODEL};
  window.KoalaSemanticReady=load().then(()=>true).catch(error=>{console.warn("Koala semantic model load failed",error);return false});
})();
