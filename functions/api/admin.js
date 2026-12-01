// Arbolino back office: read-only MVP. No public sign-up, no service key in the browser.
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
async function verify(env,token) {
  if(!token) return false;
  const response=await fetch(new URL("/auth/v1/user",env.SUPABASE_URL),{headers:authHeaders(env,token)});
  if(!response.ok) return false;
  const user=await response.json();
  return user.id===env.ARBOLINO_ADMIN_USER_ID;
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
export async function onRequest({request,env}) {
  if(!config(env)) return reply({error:"Panel pendiente de configuración."},503);
  try {
    if(request.method==="POST") {
      if(request.headers.get("Origin")!==new URL(request.url).origin) return reply({error:"Solicitud no autorizada."},403);
      if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return reply({error:"Formato inválido."},415);
      const raw=await request.text();
      if(raw.length>4096) return reply({error:"Solicitud inválida."},400);
      let body;try {body=JSON.parse(raw);} catch {return reply({error:"Solicitud inválida."},400);}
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
    if(!await verify(env,token)) return reply({error:"Inicia sesión con una cuenta autorizada."},401,{"Set-Cookie":cookie("",0)});
    // Fixed table and column lists; no arbitrary queries or mutations from the browser.
    const [alojamientos,reservas,clientes]=await Promise.all([
      rows(env,token,"alojamientos","id,nombre,capacidad,precio_noche,precio_noche_entre_semana","id.asc"),
      rows(env,token,"reservas","id,cliente_id,alojamiento_id,fecha_entrada,fecha_salida,huespedes,precio_total,estado,fecha_reserva","fecha_entrada.desc,id.desc"),
      rows(env,token,"clientes","id,nombre,apellido,email,telefono,fecha_registro","id.desc")
    ]);
    return reply({alojamientos,reservas,clientes});
  } catch {return reply({error:"No se pudo completar la solicitud. Intenta nuevamente."},502);}
}
