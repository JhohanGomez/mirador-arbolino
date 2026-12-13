const site = "https://mirador-arbolino.pages.dev";
const response = (data,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export async function onRequestPost({request,env}) {
  const url = new URL(request.url);
  const sync = url.searchParams.get("modo")==="hoja";
  if(url.origin!==site || (!sync && request.headers.get("Origin")!==site)) return response({},403);
  if(!/^application\/json\b/i.test(request.headers.get("Content-Type")||"") || Number(request.headers.get("Content-Length"))>4096) return response({},400);
  if(!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return response({},503);
  let args;
  try {
    const raw=await request.text();
    if(raw.length>4096) throw Error();
    const b=JSON.parse(raw);
    if(sync){
      const key=/^[a-zA-Z0-9-]{60,100}$/;
      if(!key.test(b.k)|| (b.nueva && !key.test(b.nueva))) return response({},403);
      args={k:b.k,destino_id:b.destino_id,nueva:b.nueva||null};
    }else{
      const names=["nombre","apellido","telefono","email","entrada","salida","dob","solicitud","version","invitacion"];
      if(!names.every(n=>typeof b[n]==="string" && !/[\u0000-\u001f]/.test(b[n]))||
         !["huespedes","alojamiento","porcentaje","total"].every(n=>Number.isSafeInteger(b[n]))||
         !["entrada","salida","dob"].every(n=>/^\d{4}-\d\d-\d\d$/.test(b[n]))||
         !/^[0-9a-f-]{36}$/i.test(b.solicitud)||!b.nombre.trim()||!b.apellido.trim())throw Error();
      if(b.acepta_privacidad!==true||b.acepta_politicas!==true) return response({error:"Debes aceptar las políticas y autorizar el tratamiento y almacenamiento de datos."},400);
      const ip=request.headers.get("CF-Connecting-IP")||"";
      const day=new Date().toISOString().slice(0,10);
      const enc=new TextEncoder();
      const salt=await crypto.subtle.importKey("raw",enc.encode(env.SUPABASE_SECRET_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
      const digest=await crypto.subtle.sign("HMAC",salt,enc.encode("arbolino-rate:"+day+":"+ip));
      const origen=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
      args={p:{...Object.fromEntries(names.map(n=>[n,b[n].trim()])),origen,alojamiento:b.alojamiento,huespedes:b.huespedes,porcentaje:b.porcentaje,total:b.total,acepta_privacidad:true,acepta_politicas:true}};
    }
  } catch {return response({error:"Revisa los datos del formulario."},400)}
  try {
    const rpc=sync?"arbolino_hoja_lectura":"registrar_arbolino_web";
    const result=await fetch(new URL("/rest/v1/rpc/"+rpc,env.SUPABASE_URL),{
      method:"POST",headers:{apikey:env.SUPABASE_SECRET_KEY,"Content-Type":"application/json"},body:JSON.stringify(args)
    });
    const data=await result.json();
    if(!result.ok){
      if(sync)return response({},data.message==="DENEGADO"?403:503);
      const errors={DATOS:"Revisa los datos, las fechas y la capacidad del alojamiento.",CONSENTIMIENTO:"Recarga la página para consultar y aceptar el aviso actualizado.",LIMITE:"Espera 15 minutos antes de volver a intentarlo.",OCUPADO:"Estas fechas ya no están disponibles.",FECHAS_BLOQUEADAS:"Estas fechas están bloqueadas.",TARIFA:"La tarifa cambió. Recarga la página para revisar el nuevo total."};
      if(Object.hasOwn(errors,data.message)) return response({error:errors[data.message]},data.message==="LIMITE"?429:409);
      throw Error();
    }
    return response(sync?data:{referencia:data.referencia});
  }catch{return response({error:"No pudimos verificar el registro. Reintenta sin cambiar los datos."},503)}
}