// Arbolino back office: scoped admin access. No public sign-up, no service key in the browser.
const cookieName = "__Secure-arbolino-admin";
const headers = {"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Vary":"Cookie"};
function reply(body,status=200,extra={}) {return Response.json(body,{status,headers:{...headers,...extra}});}
function config(env) {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.ARBOLINO_ADMIN_USER_ID||""));
}
function tokenFrom(request) {
  const match=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookieName+"="));
  const token=match?.slice(cookieName.length+1)||"";
  return /^[A-Za-z0-9._-]{20,8192}$/.test(token)?token:"";
}
function cookie(token,seconds) {
  return cookieName+"="+token+"; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age="+seconds;
}
function authHeaders(env,token) {
  return {apikey:env.SUPABASE_PUBLISHABLE_KEY, ...(token?{Authorization:"Bearer "+token}:{}), "Content-Type":"application/json"};
}
async function verify(env,token,profile=null) {
  if(!token) return false;
  const response=await fetch(new URL("/auth/v1/user",env.SUPABASE_URL),{headers:authHeaders(env,token)});
  if(!response.ok) return false;
  const user=await response.json();
  // Only immutable Supabase Auth IDs authorized by the database policies.
  if(user.id!==env.ARBOLINO_ADMIN_USER_ID && user.id!=="fbf01db6-ed44-4c53-ba17-2274777b30e8")return false;
  if(profile){
    const name=user.user_metadata?.full_name;
    profile.name=typeof name==="string"?name.trim().slice(0,80):"";
    profile.email=user.email||"";
  }
  return true;
}
async function rows(env,token,table,select,order) {
  const url=new URL("/rest/v1/"+table,env.SUPABASE_URL);
  url.searchParams.set("select",select);url.searchParams.set("order",order);url.searchParams.set("limit","100");
  const response=await fetch(url,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+token,Accept:"application/json",Prefer:"count=exact"}});
  if(!response.ok) throw new Error("Database request failed");
  const data=await response.json();
  if(!Array.isArray(data)) throw new Error("Invalid database response");
  const count=Number(response.headers.get("content-range")?.split("/")[1]);
  return {rows:data,total:Number.isFinite(count)?count:null};
}

const previewHost = "feature-reservas-politicas-p.mirador-arbolino.pages.dev";
const previewAllowed = request => new URL(request.url).hostname === previewHost;
function validDate(v) {
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
function adultBirthDate(value) {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)return false;
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
  const cutoff=years=>{
    const year=Number(parts.year)-years,month=Number(parts.month),day=Math.min(Number(parts.day),new Date(Date.UTC(year,month,0)).getUTCDate());
    return String(year).padStart(4,"0")+"-"+parts.month+"-"+String(day).padStart(2,"0");
  };
  return value>=cutoff(120)&&value<=cutoff(18);
}
async function previewBooking(request,env,body) {
  if(!previewAllowed(request))return reply({error:"Pruebas deshabilitadas en este sitio."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión en el panel administrativo para realizar una prueba."},401);
  const {solicitud,alojamiento,entrada,salida,huespedes,nombre,apellido,email,telefono,dob,porcentaje,total,acepta_politicas,acepta_privacidad}=body;
  if(!adultBirthDate(dob))return reply({error:"Debes tener al menos 18 años e introducir una fecha de nacimiento válida."},400);
  if(typeof nombre!=="string"||typeof apellido!=="string"||!nombre.trim()||!apellido.trim()||nombre.length>100||apellido.length>100)return reply({error:"Introduce tu nombre y al menos un apellido en Nombre completo.",code:"NOMBRE_INCOMPLETO"},400);
  if(typeof email!=="string"||email.length>150||!/^[^\s@]+@example\.invalid$/i.test(email))return reply({error:"En este entorno utiliza un correo ficticio terminado en @example.invalid.",code:"EMAIL_PRUEBA_INVALIDO"},400);
  if(typeof telefono!=="string"||!/^\+[1-9]\d{7,14}$/.test(telefono))return reply({error:"Introduce un número de teléfono válido con su código de país.",code:"TELEFONO_INVALIDO"},400);
  if(acepta_politicas!==true||acepta_privacidad!==true)return reply({error:"Debes aceptar las dos condiciones de reserva y tratamiento de datos.",code:"CONSENTIMIENTO_REQUERIDO"},400);
  if(typeof solicitud!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(solicitud)||
    !Number.isSafeInteger(alojamiento)||![1,2].includes(alojamiento)||!validDate(entrada)||!validDate(salida)||salida<=entrada||
    !Number.isSafeInteger(huespedes)||huespedes<1||![50,100].includes(porcentaje)||!Number.isFinite(total)||total<=0||
    typeof nombre!=="string"||typeof apellido!=="string"||!nombre.trim()||!apellido.trim()||nombre.length>100||apellido.length>100||
    typeof email!=="string"||email.length>150||!/^[^\s@]+@example\.invalid$/i.test(email)||
    typeof telefono!=="string"||!/^\+[1-9]\d{7,14}$/.test(telefono)||acepta_politicas!==true||acepta_privacidad!==true)
      return reply({error:"Revisa el alojamiento, las fechas, el número de huéspedes y la modalidad de pago.",code:"DATOS_ESTANCIA_INVALIDOS"},400);
  const response=await fetch(new URL("/rest/v1/rpc/arbolino_crear_reserva_prueba_v2",env.SUPABASE_URL),{
    method:"POST",headers:authHeaders(env,token),body:JSON.stringify({
      p_solicitud:solicitud,p_alojamiento:alojamiento,p_entrada:entrada,p_salida:salida,p_huespedes:huespedes,
      p_nombre:nombre,p_apellido:apellido,p_email:email,p_telefono:telefono,p_porcentaje:porcentaje,p_total_esperado:total,
      p_acepta_politicas:true,p_acepta_privacidad:true,p_version_politicas:"reserva-preview-2026-12-08-24h",
      p_version_privacidad:"privacidad-preview-2026-12-01-dob",p_dob:dob})});
  const data=await response.json().catch(()=>null);
  if(!response.ok){
    if(data?.code==="23P01")return reply({error:"Las fechas ya están ocupadas, retenidas o bloqueadas.",code:"FECHAS_NO_DISPONIBLES"},409);
    if(data?.message==="TARIFA_ACTUALIZADA")return reply({error:"La tarifa cambió. Actualiza la página y revisa el nuevo total.",code:"TARIFA_ACTUALIZADA"},409);
    if(["RETENCION_VENCIDA","SOLICITUD_NO_ACTIVA","SOLICITUD_REUTILIZADA"].includes(data?.message))return reply({error:"La solicitud anterior ya no es válida. Selecciona nuevamente las fechas.",code:data.message},409);
    if(data?.message==="EDAD_INVALIDA")return reply({error:"Debes tener al menos 18 años."},400);
    if(data?.code==="22023")return reply({error:"Revisa las fechas, capacidad, datos ficticios y aceptación de las políticas."},400);
    return reply({error:"No se pudo registrar la prueba. Reintenta con los mismos datos."},502);
  }
  if(!data||typeof data.referencia!=="string"||data.estado!=="retenida"||!Number.isSafeInteger(data.cliente_id)||typeof data.identidad_revision!=="boolean"||!data.retencion_hasta||!Number.isFinite(Number(data.total))||!Number.isFinite(Number(data.importe_anticipo))||!Number.isFinite(Number(data.saldo)))return reply({error:"No se pudo verificar el resultado. Reintenta con los mismos datos."},502);
  return reply({prueba:true,referencia:data.referencia,estado:data.estado,cliente_id:data.cliente_id,identidad_revision:data.identidad_revision,total:Number(data.total),importe_anticipo:Number(data.importe_anticipo),saldo:Number(data.saldo),retencion_hasta:data.retencion_hasta},201);
}
async function previewCalendar(request,env,token) {
  if(!previewAllowed(request))return reply({error:"Pruebas deshabilitadas en este sitio."},403);
  if(!await verify(env,token))return reply({error:"Inicia sesión para consultar la disponibilidad."},401);
  const params=new URL(request.url).searchParams;
  const id=Number(params.get("alojamiento_id")),mes=params.get("mes")||"";
  if(![1,2].includes(id)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes))return reply({error:"Parámetros inválidos."},400);
  const result=await unifiedQuery(env,token,{p_tipo:"calendario",p_buscar:"",p_mes:mes+"-01",p_estado:null,p_alojamiento:id,p_pagina:1});
  if(result.total>result.rows.length)return reply({error:"Demasiadas reservas."},422);
  return reply({reservas:result.rows.filter(r=>r.fecha_salida>mes+"-01"&&!(r.origen==="real"&&r.estado==="confirmada")).map(r=>({fecha_entrada:r.fecha_entrada,fecha_salida:r.fecha_salida,retencion_hasta:r.estado==="retenida"?r.retencion_hasta:null}))});
}


async function specialRates(env,token){
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const url=new URL("/rest/v1/tarifas_especiales",env.SUPABASE_URL);
  url.searchParams.set("select","id,alojamiento_id,nombre,fecha_inicio,fecha_fin,precio_noche,version");
  url.searchParams.set("activo","eq.true");url.searchParams.set("fecha_fin","gte."+today);url.searchParams.set("order","fecha_inicio.asc,id.asc");url.searchParams.set("limit","1000");
  const res=await fetch(url,{headers:authHeaders(env,token)});
  if(!res.ok)throw Error("Special rates unavailable");
  const rows=await res.json();if(!Array.isArray(rows)||rows.length>=1000)throw Error("Invalid special rates");return rows;
}
async function adminSpecialRate(request,env,body){
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {operacion,id,version,alojamiento,inicio,fin,nombre,precio}=body;
  if(!["crear","editar","eliminar"].includes(operacion)||typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||(operacion!=="crear"&&(!Number.isSafeInteger(version)||version<1)))return reply({error:"Solicitud inválida."},400);
  if(operacion!=="eliminar"&&(![1,2].includes(alojamiento)||!validDate(inicio)||!validDate(fin)||fin<inicio||typeof nombre!=="string"||!nombre.trim()||nombre.length>100||!Number.isSafeInteger(precio)||precio<1||precio>1000000000))return reply({error:"Revisa los datos de la tarifa."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_tarifa_especial",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,id,version,alojamiento,inicio,fin,nombre,precio}})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    if(result?.code==="23P01")return reply({error:"Ya existe una tarifa especial para este alojamiento en parte de esas fechas."},409);
    if(result?.message==="TARIFA_CAMBIO")return reply({error:"La tarifa cambió. Actualiza el panel."},409);
    if(result?.code==="22023")return reply({error:"Revisa el importe y las fechas: desde hoy hasta los próximos 365 días."},400);
    return reply({error:"No se pudo guardar la tarifa especial."},502);
  }
  if(result?.id!==id||result?.activo!==(operacion!=="eliminar"))return reply({error:"No se pudo verificar el resultado."},502);
  return reply(result);
}
const accommodationColors=new Set(["#193a2c","#34634b","#527c58","#78936b","#a9bd7a","#c4cfa7","#46524d","#68736e","#8c9690","#a5a9a0","#bfc5bf","#d0d4cf","#634a36","#85664a","#a38464","#b69a62","#c1a58b","#d8c6ae"]);
async function saveAccommodationColor(request,env,body){
 if(!previewAllowed(request))return reply({error:"Personalización disponible solo en Preview."},403);
 const token=tokenFrom(request);if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
 const {id,color,expected}=body;
 if(![1,2].includes(id)||!accommodationColors.has(color)||!accommodationColors.has(expected))return reply({error:"Selecciona un color de la paleta."},400);
 const url=new URL("/rest/v1/alojamientos",env.SUPABASE_URL);url.searchParams.set("id","eq."+id);url.searchParams.set("color_admin","eq."+expected);url.searchParams.set("select","id,color_admin");
 const res=await fetch(url,{method:"PATCH",headers:{...authHeaders(env,token),Prefer:"return=representation"},body:JSON.stringify({color_admin:color})});
 const rows=await res.json().catch(()=>null);
 if(!res.ok)return reply({error:"No se pudo guardar el color."},502);
 if(!Array.isArray(rows)||rows.length!==1||rows[0].color_admin!==color)return reply({error:"El color cambió en otra sesión. Actualiza el panel."},409);
 return reply({alojamiento:rows[0]});
}
async function saveRates(request,env,body) {
  if(!previewAllowed(request))return reply({error:"Edición disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {id,weekday,weekend,expectedWeekday,expectedWeekend}=body;
  const price=v=>Number.isSafeInteger(v)&&v>=1&&v<=1000000000;
  if(![1,2].includes(id)||!price(weekday)||!price(weekend)||!(expectedWeekday===null||price(expectedWeekday))||!price(expectedWeekend))return reply({error:"Introduce tarifas enteras positivas en COP."},400);
  const url=new URL("/rest/v1/alojamientos",env.SUPABASE_URL);
  url.searchParams.set("id","eq."+id);
  url.searchParams.set("precio_noche","eq."+expectedWeekend);
  url.searchParams.set("precio_noche_entre_semana",expectedWeekday===null?"is.null":"eq."+expectedWeekday);
  url.searchParams.set("select","id,nombre,capacidad,precio_noche,precio_noche_entre_semana,color_admin");
  const res=await fetch(url,{method:"PATCH",headers:{...authHeaders(env,token),Prefer:"return=representation"},body:JSON.stringify({precio_noche:weekend,precio_noche_entre_semana:weekday})});
  if(!res.ok)return reply({error:"No se pudieron guardar las tarifas."},502);
  const updated=await res.json();
  if(!Array.isArray(updated)||updated.length!==1)return reply({error:"Las tarifas cambiaron desde la última consulta. Actualiza el panel antes de guardar."},409);
  return reply({alojamiento:updated[0]});
}

async function unifiedQuery(env,token,params){
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_unificado",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify(params)});
  if(!res.ok)throw Error("Database request failed");
  const result=await res.json();
  if(!result||!Array.isArray(result.rows)||!Number.isSafeInteger(result.total)||result.total<0)throw Error("Invalid database response");
  return result;
}

async function adminBlockAction(request,env,body){
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {operacion,id,alojamiento,inicio,fin,motivo,observaciones}=body;
  if(!["crear","liberar"].includes(operacion)||typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({error:"Solicitud inválida."},400);
  if(operacion==="crear"&&(![1,2].includes(alojamiento)||!validDate(inicio)||!validDate(fin)||fin<=inicio||!["Mantenimiento","Uso personal","Remodelación","Otro"].includes(motivo)||typeof observaciones!=="string"||observaciones.length>500))return reply({error:"Revisa los datos del bloqueo."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_bloqueo",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,id,alojamiento,inicio,fin,motivo,observaciones}})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    if(result?.code==="23P01")return reply({error:"Las fechas se cruzan con una reserva o bloqueo existente."},409);
    if(result?.message==="BLOQUEO_NO_ENCONTRADO")return reply({error:"El bloqueo ya no está activo. Actualiza el calendario."},409);
    if(result?.code==="22023")return reply({error:"Revisa las fechas: hasta 365 noches, dentro de los próximos 730 días."},400);
    return reply({error:"No se pudo completar la operación."},502);
  }
  if(result?.id!==id||result?.activo!==(operacion==="crear"))return reply({error:"No se pudo verificar el resultado."},502);
  return reply(result);
}
async function calendarBlocks(env,token,mes,filter){
  const [year,month]=mes.split("-").map(Number),end=new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
  const url=new URL("/rest/v1/bloqueos",env.SUPABASE_URL);
  url.searchParams.set("select","id,alojamiento_id,fecha_inicio,fecha_fin,motivo,observaciones");
  url.searchParams.set("activo","eq.true");url.searchParams.set("fecha_inicio","lt."+end);url.searchParams.set("fecha_fin","gt."+mes+"-01");url.searchParams.set("order","fecha_inicio.asc");url.searchParams.set("limit","1000");
  if(filter!=="all")url.searchParams.set("alojamiento_id","eq."+filter);
  const res=await fetch(url,{headers:authHeaders(env,token)});
  if(!res.ok)throw Error("Block query failed");
  const rows=await res.json();if(!Array.isArray(rows)||rows.length>=1000)throw Error("Invalid blocks");return rows;
}
async function adminCalendar(request,env,token) {
  if(!previewAllowed(request))return reply({error:"Calendario disponible solo en Preview."},403);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const params=new URL(request.url).searchParams;
  const mes=params.get("mes")||"",filter=params.get("alojamiento")||"all";
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)||!["all","1","2"].includes(filter))return reply({error:"Parámetros inválidos."},400);
  const result=await unifiedQuery(env,token,{p_tipo:"calendario",p_buscar:"",p_mes:mes+"-01",p_estado:null,p_alojamiento:filter==="all"?null:Number(filter),p_pagina:1});
  if(result.total>result.rows.length)return reply({error:"Demasiadas reservas. Filtra por alojamiento."},422);
  return reply({reservas:result.rows,bloqueos:await calendarBlocks(env,token,mes,filter),mes});
}
async function adminListAction(request,env,body) {
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const type=body.tipo,q=body.buscar,month=body.mes,state=body.estado,accommodation=body.alojamiento,page=body.pagina;
  if(!["clientes","reservas"].includes(type)||typeof q!=="string"||q.length>120||
     !(month===null||typeof month==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))||
     !(state===null||["pendiente","confirmada","retenida","vencida","cancelada"].includes(state))||
     !(accommodation===null||[1,2].includes(accommodation))||!Number.isSafeInteger(page)||page<1||page>100000)
    return reply({error:"Revisa los filtros de búsqueda."},400);
  return reply(await unifiedQuery(env,token,{p_tipo:type,p_buscar:q.trim(),p_mes:month===null?null:month+"-01",p_estado:state,p_alojamiento:accommodation,p_pagina:page}));
}
async function adminSaveBooking(request,env,body){
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {id,origen,solicitud,alojamiento,entrada,salida,huespedes,nombre,apellido,email,telefono,dob,estado,entrada_anterior,salida_anterior,alojamiento_anterior}=body;
  if(!(id===null||Number.isSafeInteger(id)&&id>0)||!["real","prueba"].includes(origen)||id===null&&origen!=="prueba"||
     typeof solicitud!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(solicitud)||
     ![1,2].includes(alojamiento)||!validDate(entrada)||!validDate(salida)||salida<=entrada||
     !Number.isSafeInteger(huespedes)||huespedes<1||typeof nombre!=="string"||!nombre.trim()||nombre.length>100||
     typeof apellido!=="string"||!apellido.trim()||apellido.length>100||typeof email!=="string"||email.length>150||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||
     typeof telefono!=="string"||!/^\+[1-9]\d{7,14}$/.test(telefono)||!adultBirthDate(dob)||
     id!==null&&(!["pendiente","confirmada","retenida"].includes(estado)||!validDate(entrada_anterior)||!validDate(salida_anterior)||![1,2].includes(alojamiento_anterior)))
    return reply({error:"Revisa los datos, teléfono internacional, mayoría de edad y fechas."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_guardar",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{id,origen,solicitud,alojamiento,entrada,salida,huespedes,nombre,apellido,email,telefono,dob,estado,entrada_anterior,salida_anterior,alojamiento_anterior}})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    if(result?.code==="23P01")return reply({error:"Las fechas se cruzan con otra reserva de este alojamiento. Selecciona otras fechas."},409);
    if(result?.message==="RESERVA_CAMBIO")return reply({error:"La reserva cambió. Cierra el formulario y actualiza."},409);
    if(result?.message==="CAPACIDAD_INVALIDA")return reply({error:"El número de huéspedes supera la capacidad del alojamiento."},400);
    if(result?.message==="EDICION_NO_HABILITADA")return reply({error:"La reserva ya no admite modificaciones."},409);
    if(result?.code==="22023")return reply({error:"Revisa la edad, los datos y las fechas (hasta 30 noches y 365 días de anticipación)."},400);
    return reply({error:"No se pudo guardar la reserva."},502);
  }
  if(!Number.isSafeInteger(result?.id))return reply({error:"No se pudo verificar el resultado. Actualiza el calendario."},502);
  return reply(result);
}
async function adminCancelAction(request,env,body) {
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {modo,id,estado,categoria,nota}=body;
  if(!["real","prueba"].includes(modo)||!Number.isSafeInteger(id)||id<1||!["reagendamiento","emergencia_medica","motivos_economicos","otros"].includes(categoria)||typeof nota!=="string"||nota.length>400||
     !(modo==="real"?estado==="pendiente":["pendiente","retenida","confirmada"].includes(estado)))
    return reply({error:"Esta reserva no puede cancelarse desde el panel por ahora."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_cancelar_v3",env.SUPABASE_URL),{
    method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p_modo:modo,p_id:id,p_estado:estado,p_categoria:categoria,p_nota:nota.trim()})});
  const result=await res.json().catch(()=>null);
  if(!res.ok)return reply({error:result?.message==="RESERVA_CAMBIO"?"La reserva cambió. Actualiza los resultados e inténtalo nuevamente.":"No se pudo cancelar la reserva."},result?.message==="RESERVA_CAMBIO"?409:502);
  if(result?.id!==id||result?.estado!=="cancelada")return reply({error:"No se pudo verificar la cancelación. Actualiza los resultados."},502);
  return reply(result);
}


async function adminClientAction(request,env,body){
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {operacion,origen,id,nombre,apellido,email,telefono,dob,nombre_anterior,apellido_anterior,email_anterior,telefono_anterior,dob_anterior}=body;
  if(!["crear","editar","eliminar"].includes(operacion)||!["real","prueba"].includes(origen)||
    (operacion==="crear"?(id!==null||origen!=="prueba"):(!Number.isSafeInteger(id)||id<1)))return reply({error:"Solicitud inválida."},400);
  if(operacion!=="eliminar"&&(typeof nombre!=="string"||!nombre.trim()||nombre.length>100||typeof apellido!=="string"||!apellido.trim()||apellido.length>100||
    typeof email!=="string"||email.length>150||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof telefono!=="string"||!/^\+[1-9]\d{7,14}$/.test(telefono)||!adultBirthDate(dob)))
    return reply({error:"Revisa los datos del cliente, teléfono internacional y fecha de nacimiento (18 años o más)."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_cliente",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,origen,id,nombre,apellido,email,telefono,dob,nombre_anterior,apellido_anterior,email_anterior,telefono_anterior,dob_anterior}})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    if(result?.code==="23503")return reply({error:"No se puede eliminar un cliente con reservas asociadas. Se debe conservar su historial."},409);
    if(result?.message==="CLIENTE_DUPLICADO")return reply({error:"Ya existe un cliente con esta fecha de nacimiento y teléfono o correo. Busca el perfil existente."},409);
    if(["CLIENTE_CAMBIO","CLIENTE_NO_ENCONTRADO"].includes(result?.message))return reply({error:"El cliente cambió o ya no existe. Actualiza el panel."},409);
    if(result?.code==="22023")return reply({error:"Revisa los datos del cliente."},400);
    return reply({error:"No se pudo completar la operación."},502);
  }
  if(!Number.isSafeInteger(result?.id)||result.operacion!==operacion)return reply({error:"No se pudo verificar el resultado. Actualiza el panel."},502);
  return reply(result);
}

async function adminPurgeBooking(request,env,body){
  if(!previewAllowed(request))return reply({error:"Gestión disponible solo en Preview."},403);
  const token=tokenFrom(request);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {origen,id,confirmacion,estado,entrada,salida,referencia}=body;
  if(!["real","prueba"].includes(origen)||!Number.isSafeInteger(id)||id<1||confirmacion!=="ELIMINAR "+(origen==="real"?"A-":"B-")+id||
    !["cancelada","vencida","retenida","pendiente","confirmada"].includes(estado)||!validDate(entrada)||!validDate(salida)||
    !(referencia===null||typeof referencia==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(referencia)))return reply({error:"Confirmación o datos de reserva inválidos."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_purgar_reserva",env.SUPABASE_URL),{
    method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p_origen:origen,p_id:id,p_confirmacion:confirmacion,p_estado:estado,p_entrada:entrada,p_salida:salida,p_referencia:referencia})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    if(result?.message==="RESERVA_CAMBIO")return reply({error:"La reserva cambió o ya no existe. Actualiza el panel."},409);
    if(result?.message==="RESERVA_ACTIVA")return reply({error:"Cancela la reserva antes de eliminarla permanentemente."},409);
    if(["GESTION_FINANCIERA_REQUERIDA","DEPENDENCIAS_REQUERIDAS"].includes(result?.message)||result?.code==="23503")return reply({error:"La eliminación está protegida por registros relacionados o financieros."},409);
    if(result?.code==="42501")return reply({error:"Acceso no autorizado."},403);
    return reply({error:"No se pudo eliminar la reserva. Actualiza y comprueba su estado."},502);
  }
  if(result?.id!==id||result?.eliminada!==true)return reply({error:"No se pudo verificar la eliminación. Actualiza el panel."},502);
  return reply(result);
}

async function financeList(request,env,token){
  if(!previewAllowed(request))return reply({error:"Finanzas disponible solo en Preview."},403);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const params=new URL(request.url).searchParams,tipo=params.get("tipo"),pagina=Number(params.get("pagina")||1),buscar=params.get("buscar")||"";
  if(!["pagos","reembolsos","reservas"].includes(tipo)||!Number.isSafeInteger(pagina)||pagina<1||pagina>10000||buscar.length>120)return reply({error:"Filtros inválidos."},400);
  
  let rpc="arbolino_admin_finanzas_listar",payload={p_tipo:tipo,p_pagina:pagina,p_buscar:buscar};
  if(tipo==="pagos"){
    const desde=params.get("desde")||null,hasta=params.get("hasta")||null,cliente=params.get("cliente")||"",estado=params.get("estado")||null,metodo=params.get("metodo")||null,alojamiento=params.get("alojamiento")||null;
    if((desde&&!validDate(desde))||(hasta&&!validDate(hasta))||(desde&&hasta&&desde>hasta)||cliente.length>120||(estado&&!["pendiente","aprobado","rechazado","vencido"].includes(estado))||(metodo&&!["Efectivo","Transferencia","Nequi","Tarjeta","Otro"].includes(metodo))||(alojamiento&&!["1","2"].includes(alojamiento)))return reply({error:"Filtros de pagos inválidos."},400);
    rpc="arbolino_admin_pagos_filtrar";payload={p_buscar:buscar,p_pagina:pagina,p_desde:desde,p_hasta:hasta,p_cliente:cliente,p_estado:estado,p_metodo:metodo,p_alojamiento:alojamiento?Number(alojamiento):null};
  }
  const res=await fetch(new URL("/rest/v1/rpc/"+rpc,env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify(payload)});
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result||!Array.isArray(result.rows)||!Number.isSafeInteger(result.total)||!result.resumen)return reply({error:"No se pudieron consultar los movimientos financieros."},502);
  return reply(result);
}
async function financeAction(request,env,body){
  if(!previewAllowed(request))return reply({error:"Finanzas disponible solo en Preview."},403);
  const token=tokenFrom(request);if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const {operacion,id,reserva_id,pago_id,importe,metodo,estado,motivo,referencia}=body;
  const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  if(!["crear_pago","resolver_pago","crear_reembolso","resolver_reembolso"].includes(operacion)||!uuid(id))return reply({error:"Solicitud inválida."},400);
  if(operacion.startsWith("crear")&&(!Number.isFinite(importe)||importe<=0||importe>1000000000||Math.abs(importe*100-Math.round(importe*100))>0.00001||!["Efectivo","Transferencia","Nequi","Tarjeta","Otro"].includes(metodo)||typeof referencia!=="string"||referencia.length>120))return reply({error:"Revisa el importe, método y referencia."},400);
  if(operacion==="crear_pago"&&(!Number.isSafeInteger(reserva_id)||reserva_id<1||!["pendiente","aprobado","rechazado","vencido"].includes(estado)))return reply({error:"Selecciona una reserva de prueba y un estado válido."},400);
  if(operacion==="crear_reembolso"&&(!uuid(pago_id)||typeof motivo!=="string"||!motivo.trim()||motivo.length>500||!["pendiente","completado","rechazado"].includes(estado)))return reply({error:"Revisa el pago, motivo y estado del reembolso."},400);
  if((operacion==="resolver_pago"&&!["aprobado","rechazado","vencido"].includes(estado))||(operacion==="resolver_reembolso"&&!["completado","rechazado"].includes(estado)))return reply({error:"Resultado inválido."},400);
  const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_finanzas",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,id,reserva_id,pago_id,importe,metodo,estado,motivo,referencia}})});
  const result=await res.json().catch(()=>null);
  if(!res.ok){
    const messages={RESERVA_PRUEBA_REQUERIDA:"Selecciona una reserva válida de prueba (B-).",RESERVA_NO_ACTIVA:"La reserva ya no está activa. No se puede aprobar este pago.",IMPORTE_SUPERA_SALDO:"El importe supera el saldo pendiente.",ANTICIPO_INSUFICIENTE:"El primer pago debe cubrir el anticipo requerido.",REEMBOLSO_PENDIENTE:"Resuelve primero el reembolso pendiente.",PAGO_NO_APROBADO:"Solo se pueden reembolsar pagos aprobados.",REEMBOLSO_SUPERA_PAGO:"El importe supera el saldo disponible para devolver.",MOVIMIENTO_CAMBIO:"El movimiento cambió. Actualiza el panel.",DATOS_INVALIDOS:"Revisa los datos del movimiento."};
    return reply({error:messages[result?.message]||"No se pudo registrar el movimiento."},result?.code==="22023"?409:result?.code==="42501"?403:502);
  }
  if(result?.id!==id||result?.estado!==estado)return reply({error:"No se pudo verificar el movimiento. Actualiza antes de reintentar."},502);
  return reply(result);
}

async function dashboardQuery(request,env,token){
 if(!previewAllowed(request))return reply({error:"Dashboards disponibles solo en Preview."},403);
 if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
 const q=new URL(request.url).searchParams,desde=q.get("desde"),hasta=q.get("hasta"),origen=q.get("origen"),acc=q.get("alojamiento")||null,grupo=q.get("grupo"),fecha=q.get("fecha"),estado=q.get("estado");
 if(!validDate(desde)||!validDate(hasta)||hasta<desde||(Date.parse(hasta)-Date.parse(desde))/86400000>1095||!["prueba","real"].includes(origen)||(acc&&!["1","2"].includes(acc))||!["mes","semana","dia"].includes(grupo)||(grupo==="dia"&&(Date.parse(hasta)-Date.parse(desde))/86400000>92)||!["creacion","llegada"].includes(fecha)||!["todas","confirmada","cancelada","pendiente","retenida","vencida"].includes(estado))return reply({error:"Revisa los filtros: máximo 3 años, o 93 días para agrupación diaria."},400);
 const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_dashboard",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p_desde:desde,p_hasta:hasta,p_origen:origen,p_alojamiento:acc?Number(acc):null,p_grupo:grupo,p_fecha_reserva:fecha,p_estado_reserva:estado})});
 const result=await res.json().catch(()=>null);
 if(!res.ok||!result||!["caja","reservas","cancelaciones"].every(x=>Array.isArray(result[x])))return reply({error:"No se pudieron consultar las métricas."},502);
 return reply(result);
}

async function rescheduleAction(request,env,body){
 if(!previewAllowed(request))return reply({error:"Reagendamiento disponible solo en Preview."},403);
 const token=tokenFrom(request);if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
 const {operacion,reserva_id,id,entrada,salida,motivo,pago,metodo,simular_aprobado,precio_esperado,pagado_esperado,entrada_anterior,salida_anterior}=body;
 const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!["cotizar","confirmar","historial"].includes(operacion)||!Number.isSafeInteger(reserva_id)||reserva_id<1||(operacion!=="historial"&&(!uuid(id)||!validDate(entrada)||!validDate(salida)||entrada>=salida)))return reply({error:"Revisa los datos y las fechas."},400);
 if(operacion==="confirmar"&&(!validDate(entrada_anterior)||!validDate(salida_anterior)||typeof motivo!=="string"||!motivo.trim()||motivo.length>400||!["minimo","total"].includes(pago)||!Number.isFinite(precio_esperado)||!Number.isFinite(pagado_esperado)))return reply({error:"Cotiza primero el cambio de fechas."},400);
 const res=await fetch(new URL("/rest/v1/rpc/arbolino_admin_reagendar",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,reserva_id,id,entrada,salida,motivo,pago,metodo,simular_aprobado,precio_esperado,pagado_esperado,entrada_anterior,salida_anterior}})});
 const result=await res.json().catch(()=>null);
 if(!res.ok){
 const errors={PLAZO_REAGENDAMIENTO:"No es posible reagendar: se superó el tiempo límite de la política aplicable.",FECHAS_NO_DISPONIBLES:"Las fechas seleccionadas están ocupadas o bloqueadas.",FECHAS_INVALIDAS:"Selecciona nuevas fechas futuras y una estancia de 1 a 30 noches.",RESERVA_NO_ACTIVA:"Solo se pueden reagendar reservas de prueba confirmadas.",MOVIMIENTOS_PENDIENTES:"Resuelve primero los pagos o reembolsos pendientes.",COTIZACION_CAMBIO:"La cotización cambió. Vuelve a consultar las fechas.",PAGO_ADICIONAL_REQUERIDO:"Se necesita aprobar el pago adicional simulado antes de confirmar.",REEMBOLSO_NO_CUBIERTO:"No se pudo asignar el excedente a los pagos existentes."};
 return reply({error:errors[result?.message]||"No se pudo completar el reagendamiento."},result?.code==="22023"||result?.code==="23P01"?409:result?.code==="42501"?403:502);
 }return reply(result);
}

async function checkoutPreview(request,env,body){
 if(!previewAllowed(request))return reply({error:"El simulador solo está disponible en Preview."},403);
 const token=tokenFrom(request);if(!await verify(env,token))return reply({error:"Inicia sesión como administrador para continuar la prueba."},401);
 const {operacion,referencia,solicitud,intento,resultado,metodo}=body;
 const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!["estado","intentar","resolver"].includes(operacion)||!uuid(referencia)||!uuid(solicitud)||(operacion!=="estado"&&(!uuid(intento)||!["aprobado","rechazado","pendiente","vencido"].includes(resultado)))||(operacion==="intentar"&&!["Nequi","Tarjeta","Transferencia"].includes(metodo))||(operacion==="resolver"&&resultado==="pendiente"))return reply({error:"Solicitud de pago inválida."},400);
 const res=await fetch(new URL("/rest/v1/rpc/arbolino_checkout_prueba",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token),body:JSON.stringify({p:{operacion,referencia,solicitud,intento,resultado,metodo}})});
 const data=await res.json().catch(()=>null);
 if(!res.ok){
 const errors={CHECKOUT_NO_ENCONTRADO:"La sesión de prueba no está disponible.",PAGO_EN_PROCESO:"Ya existe un pago pendiente. Consulta su estado antes de intentar nuevamente.",INTENTO_INVALIDO:"El intento de pago no corresponde a esta reserva.",INTENTO_RESUELTO:"El intento ya tiene un resultado definitivo.",LIMITE_INTENTOS:"Se alcanzó el límite de intentos de esta prueba.",PAGO_YA_REGISTRADO:"Ya existe un pago registrado. Consulta el estado.",RESERVA_NO_ACTIVA:"La retención ya no está activa."};
 return reply({error:errors[data?.message]||"No se pudo verificar el pago. Consulta el estado o reintenta la misma operación.",code:data?.message||"CHECKOUT_ERROR"},data?.code==="42501"?403:data?.code==="22023"||data?.code==="23P01"?409:502);
 }
 if(data?.prueba!==true||data.referencia!==referencia||!["retenida","confirmada","vencida","cancelada","pendiente"].includes(data.estado)||!Number.isFinite(Number(data.total))||!Number.isFinite(Number(data.pagado))||!Number.isFinite(Number(data.saldo))||!Number.isFinite(Date.parse(data.ahora)))return reply({error:"No se pudo verificar el resultado del simulador."},502);
 return reply(data);
}

/* Read-only export, fixed allowlists, existing authenticated RLS. No service credentials. */
const exportDefinitions={
 alojamientos:{table:"alojamientos",common:"id,nombre,capacidad,precio_noche,precio_noche_entre_semana,color_admin",shared:true,description:"Catálogo actual compartido; sin filtro temporal."},
 clientes:{table:"clientes",common:"id,fecha_registro",personal:"nombre,apellido,email,telefono,fecha_de_nacimiento",dimension:true,description:"Dimensión de clientes completa, sin filtro temporal, para conservar las relaciones."},
 reservas:{table:"reservas",common:"id,cliente_id,alojamiento_id,fecha_entrada,fecha_salida,huespedes,precio_total,estado,fecha_reserva,retencion_hasta,cancelada_en,categoria_cancelacion,version_politicas",test:"porcentaje_pago,importe_anticipo,tarifa_entre_semana,tarifa_fin_semana",personal:"referencia,motivo_cancelacion",overlap:["fecha_entrada","fecha_salida",false],description:"Estancias que cruzan el rango, salida excluida. Estado efectivo de retención al exportar."},
 cancelaciones:{table:"reservas",common:"id,cliente_id,alojamiento_id,fecha_entrada,fecha_salida,precio_total,cancelada_en,categoria_cancelacion",personal:"motivo_cancelacion",filter:{estado:"eq.cancelada"},date:"cancelada_en",timestamp:true,description:"Cancelaciones comerciales por fecha de cancelación; sin fecha solo aparecen sin filtro temporal."},
 pagos:{table:"pagos",common:"id,reserva_id,reserva_prueba_id,importe,moneda,metodo,proveedor,estado,simulado,creado_en,pagado_en,actualizado_en",personal:"referencia",date:"creado_en",timestamp:true,financial:true,description:"Movimientos por fecha de registro (Colombia), incluidos intentos no aprobados."},
 reembolsos:{table:"reembolsos",common:"id,pago_id,importe,moneda,metodo,estado,simulado,creado_en,devuelto_en,vence_el,actualizado_en",personal:"motivo,referencia",date:"creado_en",timestamp:true,financial:true,description:"Devoluciones por fecha de registro (Colombia); solo completadas son salidas de efectivo."},
 reagendamientos:{table:"reagendamientos",common:"id,reserva_prueba_id,entrada_anterior,salida_anterior,entrada_nueva,salida_nueva,precio_anterior,precio_nuevo,pagado_previo,pago_adicional,reembolso_pendiente,creado_en",personal:"motivo",date:"creado_en",timestamp:true,testOnly:true,description:"Historial de cambios por fecha de modificación (Colombia); disponible solo para pruebas."},
 bloqueos:{table:"bloqueos",common:"id,alojamiento_id,fecha_inicio,fecha_fin,motivo,activo,creado_en,desactivado_en",personal:"observaciones",overlap:["fecha_inicio","fecha_fin",false],shared:true,description:"Bloqueos compartidos que cruzan el período; fin excluido. Incluye historial inactivo."},
 tarifas_especiales:{table:"tarifas_especiales",common:"id,alojamiento_id,nombre,fecha_inicio,fecha_fin,precio_noche,activo,version,creado_en,actualizado_en",overlap:["fecha_inicio","fecha_fin",true],shared:true,description:"Tarifas especiales compartidas que cruzan el período; ambos extremos incluidos."}
};
function exportSafeId(origin,id){return id==null?null:(origin==="real"?"A-":"B-")+id;}
function exportNumeric(column,value){return value==null?null:/^(id|cliente_id|alojamiento_id|capacidad|huespedes|version|porcentaje_pago|precio_noche.*|precio_total|importe.*|tarifa_.*|precio_anterior|precio_nuevo|pagado_previo|pago_adicional|reembolso_pendiente)$/.test(column)&&typeof value!=="boolean"&&Number.isFinite(Number(value))?Number(value):value;}
async function exportData(request,env,body){
 if(!previewAllowed(request))return reply({error:"Exportación disponible solo en Preview."},403);
 const token=tokenFrom(request);if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
 const {tabla,origen,desde,hasta,privado}=body,def=Object.hasOwn(exportDefinitions,tabla)?exportDefinitions[tabla]:null;
 if(!def||!["real","prueba"].includes(origen)||typeof privado!=="boolean"||!(desde===null||validDate(desde))||!(hasta===null||validDate(hasta))||(desde&&hasta&&desde>hasta)||[desde,hasta].some(x=>x&&(x<"1900-01-01"||x>"2099-12-31")))return reply({error:"Revisa los filtros de exportación."},400);
 const table=(["clientes","reservas"].includes(def.table)&&origen==="prueba")?def.table+"_prueba":def.table;
 const fields=[...def.common.split(","),...(def.test&&origen==="prueba"?def.test.split(","):[]),...(privado&&def.personal?def.personal.split(","):[])];
 const columns=[...(def.shared?["origen"]:["origen"]),...fields];
 if(["reservas","cancelaciones","clientes"].includes(tabla))columns.push("codigo");
 if(["reservas","cancelaciones"].includes(tabla))columns.push("cliente_codigo");
 if(["pagos","reagendamientos"].includes(tabla))columns.push("reserva_codigo");
 const result=[];const now=Date.now();
 if(def.testOnly&&origen==="real")return reply({tabla,columns,rows:[],description:def.description,origen});
 let expected=null;const seen=new Set();
 const nextDay=value=>new Date(Date.parse(value+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 for(let offset=0;;){
   const url=new URL("/rest/v1/"+table,env.SUPABASE_URL);url.searchParams.set("select",fields.join(","));url.searchParams.set("order","id.asc");url.searchParams.set("limit","500");url.searchParams.set("offset",String(offset));
   for(const [key,value] of Object.entries(def.filter||{}))url.searchParams.append(key,value);
   if(def.financial)url.searchParams.set("simulado","eq."+(origen==="prueba"));
   if(def.overlap){const [start,end,inclusive]=def.overlap;if(desde)url.searchParams.append(end,(inclusive?"gte.":"gt.")+desde);if(hasta)url.searchParams.append(start,"lte."+hasta);}
   if(def.date){if(desde)url.searchParams.append(def.date,"gte."+desde+(def.timestamp?"T00:00:00-05:00":""));if(hasta)url.searchParams.append(def.date,"lt."+nextDay(hasta)+(def.timestamp?"T00:00:00-05:00":""));}
   const response=await fetch(url,{headers:{...authHeaders(env,token),Accept:"application/json",Prefer:"count=exact"}});
   if(!response.ok)return reply({error:"No se pudo consultar "+tabla+". No se generó un archivo parcial."},502);
   const countHeader=response.headers.get("content-range"),count=countHeader&&/\/(\d+)$/.exec(countHeader);
   if(!count)return reply({error:"No se pudo verificar el total de registros."},502);
   const n=Number(count[1]);if(n>5000)return reply({error:"La tabla "+tabla+" supera 5.000 registros. Reduce el rango o exporta por períodos."},413);
   if(expected===null)expected=n;else if(expected!==n)return reply({error:"Los datos cambiaron durante la exportación. Vuelve a intentarlo."},409);
   const batch=await response.json();if(!Array.isArray(batch)||offset+batch.length>expected||(!batch.length&&offset<expected))return reply({error:"La exportación está incompleta. Vuelve a intentarlo."},502);
   for(const raw of batch){
     if(raw.id==null||seen.has(String(raw.id)))return reply({error:"Los registros cambiaron durante la lectura. Vuelve a intentarlo."},409);seen.add(String(raw.id));
     const row={origen:def.shared?"compartido":origen};for(const col of fields)row[col]=exportNumeric(col,raw[col]);
     if(tabla==="reservas"&&row.estado==="retenida"&&Date.parse(row.retencion_hasta)<=now)row.estado="vencida";
     if(columns.includes("codigo"))row.codigo=exportSafeId(origen,raw.id);
     if(columns.includes("cliente_codigo"))row.cliente_codigo=exportSafeId(origen,raw.cliente_id);
     if(columns.includes("reserva_codigo"))row.reserva_codigo=exportSafeId(origen,origen==="prueba"?raw.reserva_prueba_id:raw.reserva_id);
     result.push(columns.map(k=>row[k]??null));
   }
   offset+=batch.length;if(offset===expected)break;
 }
 return reply({tabla,columns,rows:result,description:def.description,origen:def.shared?"compartido":origen});
}

// Same administrator session and Preview scope as the client directory.
async function clientHistory(request,env,token){
  if(!previewAllowed(request))return reply({error:"Historial disponible solo en Preview."},403);
  if(!await verify(env,token))return reply({error:"Inicia sesión nuevamente."},401);
  const q=new URL(request.url).searchParams,id=Number(q.get("id")),origin=q.get("origen"),page=Number(q.get("pagina")||1);
  if(!Number.isSafeInteger(id)||id<1||!["real","prueba"].includes(origin)||!Number.isSafeInteger(page)||page<1||page>100000)return reply({error:"Cliente o página inválidos."},400);
  const url=new URL(origin==="real"?"/rest/v1/reservas":"/rest/v1/reservas_prueba",env.SUPABASE_URL);
  url.search=new URLSearchParams({select:"id,alojamiento_id,fecha_entrada,fecha_salida,precio_total,estado,retencion_hasta",cliente_id:"eq."+id,order:"fecha_entrada.desc,id.desc",offset:String((page-1)*25),limit:"26"});
  const res=await fetch(url,{headers:authHeaders(env,token)});
  if(!res.ok)throw Error("No se pudo consultar el historial.");
  const list=await res.json();
  return reply({rows:list.slice(0,25).map(r=>({...r,codigo:exportSafeId(origin,r.id)})),more:list.length>25});
}

export async function onRequest({request,env}) {
  if(!config(env)) return reply({error:"Panel pendiente de configuración."},503);
  try {
    if(request.method==="POST") {
      if(request.headers.get("Origin")!==new URL(request.url).origin) return reply({error:"Solicitud no autorizada."},403);
      if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return reply({error:"Formato inválido."},415);
      const raw=await request.text();
      if(raw.length>4096) return reply({error:"Solicitud inválida."},400);
      let body;try {body=JSON.parse(raw);} catch {return reply({error:"Solicitud inválida."},400);}
      if(body?.action==="export_data") return await exportData(request,env,body);
      if(body?.action==="admin_reschedule") return await rescheduleAction(request,env,body);
      if(body?.action==="admin_finance") return await financeAction(request,env,body);
      if(body?.action==="admin_block") return await adminBlockAction(request,env,body);
      if(body?.action==="admin_purge_booking") return await adminPurgeBooking(request,env,body);
      if(body?.action==="admin_client") return await adminClientAction(request,env,body);
      if(body?.action==="admin_save_booking") return await adminSaveBooking(request,env,body);
      if(body?.action==="admin_list") return await adminListAction(request,env,body);
      if(body?.action==="admin_cancel") return await adminCancelAction(request,env,body);
      if(body?.action==="admin_special_rate") return await adminSpecialRate(request,env,body);
      if(body?.action==="save_accommodation_color") return await saveAccommodationColor(request,env,body);
      if(body?.action==="save_rates") return await saveRates(request,env,body);
      if(body?.action==="test_checkout") return await checkoutPreview(request,env,body);
      if(body?.action==="test_booking") return await previewBooking(request,env,body);
      if(body?.action==="logout") {
        const token=tokenFrom(request);
        if(token) {try {await fetch(new URL("/auth/v1/logout?scope=local",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env,token)});} catch {}}
        return reply({ok:true},200,{"Set-Cookie":cookie("",0)});
      }
      if(body?.action!=="login" || typeof body.email!=="string" || typeof body.password!=="string" || !body.email.trim() || !body.password || body.email.length>254 || body.password.length>1024) return reply({error:"Introduce tus credenciales."},400);
      const response=await fetch(new URL("/auth/v1/token?grant_type=password",env.SUPABASE_URL),{method:"POST",headers:authHeaders(env),body:JSON.stringify({email:body.email.trim(),password:body.password})});
      if(!response.ok) return reply({error:response.status===429?"Demasiados intentos. Espera e inténtalo nuevamente.":"Credenciales incorrectas o acceso no autorizado."},response.status===429?429:401);
      const session=await response.json();
      const token=session.access_token;
      if(typeof token!=="string" || !/^[A-Za-z0-9._-]{20,8192}$/.test(token) || !await verify(env,token)) return reply({error:"Credenciales incorrectas o acceso no autorizado."},401);
      const duration=Math.max(1,Math.min(3600,Math.floor(Number(session.expires_in)||3600)));
      return reply({ok:true},200,{"Set-Cookie":cookie(token,duration)});
    }
    if(request.method!=="GET") return reply({error:"Método no permitido."},405,{Allow:"GET, POST"});
    const token=tokenFrom(request);
    if(new URL(request.url).searchParams.get("action")==="client_history") return await clientHistory(request,env,token);
    if(new URL(request.url).searchParams.get("action")==="dashboard") return await dashboardQuery(request,env,token);
    if(new URL(request.url).searchParams.get("action")==="finance_list") return await financeList(request,env,token);
    if(new URL(request.url).searchParams.get("action")==="admin_calendar") return await adminCalendar(request,env,token);
    if(new URL(request.url).searchParams.get("action")==="test_calendar") return await previewCalendar(request,env,token);
    const profile={};
    if(!await verify(env,token,profile)) return reply({error:"Inicia sesión con una cuenta autorizada."},401,{"Set-Cookie":cookie("",0)});
    // Fixed table and column lists; no arbitrary queries or mutations from the browser.
    const [alojamientos,reservas,clientes]=await Promise.all([
      rows(env,token,"alojamientos","id,nombre,capacidad,precio_noche,precio_noche_entre_semana,color_admin","id.asc"),
      rows(env,token,"reservas","id,cliente_id,alojamiento_id,fecha_entrada,fecha_salida,huespedes,precio_total,estado,fecha_reserva","fecha_entrada.desc,id.desc"),
      rows(env,token,"clientes","id,nombre,apellido,email,telefono,fecha_registro","id.desc")
    ]);
    if(previewAllowed(request)){
      const [r,c]=await Promise.all([unifiedQuery(env,token,{p_tipo:"reservas",p_buscar:"",p_mes:null,p_estado:null,p_alojamiento:null,p_pagina:1}),unifiedQuery(env,token,{p_tipo:"clientes",p_buscar:"",p_mes:null,p_estado:null,p_alojamiento:null,p_pagina:1})]);
      return reply({profile,alojamientos,reservas:r,clientes:c,tarifas_especiales:await specialRates(env,token)});
    }
    return reply({profile,alojamientos,reservas,clientes});
  } catch {return reply({error:"No se pudo completar la solicitud. Intenta nuevamente."},502);}
}
