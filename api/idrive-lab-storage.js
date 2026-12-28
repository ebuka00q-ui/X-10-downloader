const crypto = require("crypto");
function auth(req) {
  const expected=process.env.CREATOR_ACCESS_PASSWORD, supplied=req.headers["x-creator-password"];
  if(typeof expected!=="string"||expected.length<12||typeof supplied!=="string") return false;
  const a=Buffer.from(expected),b=Buffer.from(supplied);
  return a.length===b.length&&crypto.timingSafeEqual(a,b);
}
function providerError(status,raw) {
  let data=null;try{data=JSON.parse(raw);}catch(_){}
  return {httpStatus:status,providerCode:data&&data.error&&(data.error.code||data.error.type)||null,providerMessage:String(data&&data.error&&data.error.message||raw||"No error body.").slice(0,900)};
}
module.exports=async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({success:false,error:"Method not allowed."});}
  if(!auth(req)) return res.status(401).json({success:false,error:"Creator password rejected or missing."});
  const action=req.body&&req.body.action;
  if(action==="auth") return res.status(200).json({success:true,authenticated:true});

  if(action==="environment") {
    const names=[
      "CREATOR_ACCESS_PASSWORD","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY",
      "GROQ_API_KEY","CARTESIA_API_KEY","CARTESIA_VOICE_ID",
      "IDRIVE_E2_ENDPOINT","IDRIVE_E2_REGION","IDRIVE_E2_ACCESS_KEY_ID",
      "IDRIVE_E2_SECRET_ACCESS_KEY","IDRIVE_E2_BUCKET_MUSIC","IDRIVE_E2_BUCKET_COVERS"
    ];
    const environment={};names.forEach(n=>environment[n]=Boolean(process.env[n]));
    const missing=names.filter(n=>!process.env[n]);
    let supabase={status:"NOT TESTED"};
    if(process.env.SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const u=new URL(process.env.SUPABASE_URL);
        if(u.protocol!=="https:"||!u.hostname.endsWith(".supabase.co")) throw new Error("SUPABASE_URL must be a valid HTTPS Supabase project URL.");
        const r=await fetch(u.origin+"/auth/v1/health",{headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(10000)});
        supabase={status:r.ok?"PASS":"FAIL",httpStatus:r.status,reason:r.ok?"Supabase health endpoint responded.":"Supabase health endpoint returned HTTP "+r.status+"."};
      } catch(e){supabase={status:"FAIL",error:{name:e.name||"Error",message:String(e.message||e).slice(0,500)}};}
    } else supabase={status:"FAIL",reason:"SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing."};
    return res.status(200).json({success:missing.length===0&&supabase.status==="PASS",checkedAt:new Date().toISOString(),environment,missing,supabase,note:"Secret values are never returned; only presence is reported."});
  }

  if(action==="chat") {
    const key=process.env.GROQ_API_KEY;
    const message=typeof req.body.message==="string"?req.body.message.trim().slice(0,1500):"";
    const history=Array.isArray(req.body.messages)?req.body.messages.slice(-12).filter(m=>m&&["user","assistant"].includes(m.role)&&typeof m.content==="string").map(m=>({role:m.role,content:m.content.slice(0,1500)})):[];
    if(!key)return res.status(500).json({success:false,error:"GROQ_API_KEY is missing."});
    if(!message)return res.status(400).json({success:false,error:"Enter a message for Groq."});
    history.push({role:"user",content:message});
    try {
      const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{
        method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
        body:JSON.stringify({model:"qwen/qwen3.8-27b",messages:[{role:"system",content:"You are VIC-SOUND's friendly music DJ assistant. Reply naturally and concisely. This is a provider connection test."},...history],max_completion_tokens:400,temperature:0.7,stream:false}),
        signal:AbortSignal.timeout(25000)
      });
      const raw=await r.text();
      if(!r.ok)return res.status(502).json({success:false,error:"Groq rejected the chat request.",technical:providerError(r.status,raw)});
      let data;try{data=JSON.parse(raw);}catch(e){return res.status(502).json({success:false,error:"Groq returned invalid JSON.",technical:{message:e.message,bodyPreview:raw.slice(0,500)}});}
      const reply=data&&data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content;
      if(typeof reply!=="string"||!reply.trim())return res.status(502).json({success:false,error:"Groq returned no assistant text.",technical:{finishReason:data&&data.choices&&data.choices[0]&&data.choices[0].finish_reason||null}});
      return res.status(200).json({success:true,reply:reply.trim(),model:"qwen/qwen3.8-27b",usage:data.usage||null});
    }catch(e){return res.status(502).json({success:false,error:"Groq request could not complete.",technical:{name:e.name||"Error",message:String(e.message||e).slice(0,600)}});}
  }

  if(action==="speak") {
    const key=process.env.CARTESIA_API_KEY,voice=process.env.CARTESIA_VOICE_ID;
    const text=typeof req.body.text==="string"?req.body.text.trim().slice(0,4000):"";
    if(!key||!voice)return res.status(500).json({success:false,error:"CARTESIA_API_KEY or CARTESIA_VOICE_ID is missing."});
    if(!text)return res.status(400).json({success:false,error:"No text was supplied for speech."});
    try {
      const r=await fetch("https://api.cartesia.ai/tts/bytes",{
        method:"POST",headers:{Authorization:"Bearer "+key,"Cartesia-Version":"2026-08-14","Content-Type":"application/json"},
        body:JSON.stringify({model_id:"sonic-3.6",transcript:text,voice:{id:voice},output_format:{container:"mp3",sample_rate:44100,bit_rate:128000},generation_config:{}}),
        signal:AbortSignal.timeout(30000)
      });
      if(!r.ok){const raw=await r.text();return res.status(502).json({success:false,error:"Cartesia rejected the speech request.",technical:providerError(r.status,raw)});}
      const audio=Buffer.from(await r.arrayBuffer());
      if(!audio.length)return res.status(502).json({success:false,error:"Cartesia returned an empty audio body."});
      res.setHeader("Content-Type","audio/mpeg");res.setHeader("Content-Length",String(audio.length));res.setHeader("Cache-Control","no-store");
      return res.status(200).send(audio);
    }catch(e){return res.status(502).json({success:false,error:"Cartesia request could not complete.",technical:{name:e.name||"Error",message:String(e.message||e).slice(0,600)}});}
  }
  return res.status(400).json({success:false,error:"Unknown AI diagnostic action."});
};

