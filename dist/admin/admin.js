"use strict";
const $=id=>document.getElementById(id);
let data=null,tab="resumen",generation=0;
const money=v=>v==null?"—":new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(Number(v));
function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=String(text);if(cls)node.className=cls;return node;}
async function request(body,query=""){const options={cache:"no-store",credentials:"same-origin"};if(body){options.method="POST";options.headers={"Content-Type":"application/json"};options.body=JSON.stringify(body)}const res=await fetch("/api/admin"+query,options);const payload=await res.json().catch(()=>({error:"No se pudo conectar con el panel."}));if(!res.ok){const e=new Error(payload.error||"Error de conexión");e.status=res.status;throw e;}return payload;}
function loggedOut(){generation++;data=null;$("view").replaceChildren();$("dashboard").hidden=true;$("logout").hidden=true;$("login").hidden=false;}
async function load(){const current=++generation;$("refresh").disabled=true;$("status").textContent="";try{const next=await request();if(current!==generation)return;data=next;$("login").hidden=true;$("dashboard").hidden=false;$("logout").hidden=false;render();}catch(e){if(current!==generation)return;loggedOut();if(e.status!==401)$("status").textContent=e.message;}finally{$("refresh").disabled=false;}}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;$("status").textContent="";try{await request({action:"login",email:$("email").value,password:$("password").value});$("password").value="";await load();}catch(e){$("status").textContent=e.message;}finally{$("password").value="";button.disabled=false;}});
$("logout").addEventListener("click",async()=>{try{await request({action:"logout"});loggedOut();$("status").textContent="";}catch(e){loggedOut();$("status").textContent="No se pudo confirmar el cierre de sesión en el servidor. Inténtalo nuevamente.";}});$("refresh").addEventListener("click",load);
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{tab=b.dataset.tab;render();}));
function table(parent,columns,rows){const wrap=el("div",null,"tablewrap"),t=el("table"),head=el("thead"),tr=el("tr");columns.forEach(c=>tr.append(el("th",c)));head.append(tr);t.append(head);const body=el("tbody");if(!rows.length){const r=el("tr"),c=el("td","Sin registros");c.colSpan=columns.length;r.append(c);body.append(r);}else rows.forEach(row=>{const r=el("tr");row.forEach(v=>r.append(el("td",v??"—")));body.append(r);});t.append(body);wrap.append(t);parent.append(wrap);}
function countText(x){return x.total==null?String(x.rows.length)+" visibles":String(x.total);}
function note(parent,x){parent.append(el("p","Se muestran hasta 100 registros recientes. Total: "+countText(x)+".","muted"));}
function render(){if(!data)return;const v=$("view");v.replaceChildren();const titles={resumen:"Resumen",reservas:"Reservas",clientes:"Clientes",alojamientos:"Alojamientos y tarifas",calendario:"Calendario"};$("page-title").textContent=titles[tab];document.querySelectorAll("[data-tab]").forEach(b=>{if(b.dataset.tab===tab)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});const a=data.alojamientos,r=data.reservas,c=data.clientes;const names=new Map(a.rows.map(x=>[x.id,x.nombre]));const reservationRows=r.rows.map(x=>["#"+x.id,names.get(x.alojamiento_id)||x.alojamiento_id,x.fecha_entrada,x.fecha_salida,x.huespedes,money(x.precio_total),x.estado]);if(tab==="resumen"){const cards=el("div",null,"cards");[["Alojamientos",countText(a)],["Reservas",countText(r)],["Clientes",countText(c)]].forEach(([title,n])=>{const m=el("div",null,"metric");m.append(el("span",title,"muted"),el("strong",n));cards.append(m);});v.append(cards,el("h2","Reservas registradas"));table(v,["Referencia","Alojamiento","Llegada","Salida","Huéspedes","Total","Estado"],reservationRows.slice(0,5));v.append(el("p","Los ingresos cobrados, saldos y devoluciones se incorporarán cuando exista el registro de pagos. No se estiman a partir de reservas pendientes.","muted"));}else if(tab==="reservas"){note(v,r);table(v,["Referencia","Alojamiento","Llegada","Salida","Huéspedes","Total","Estado"],reservationRows);}else if(tab==="clientes"){note(v,c);table(v,["ID","Nombre","Correo","Teléfono"],c.rows.map(x=>[x.id,[x.nombre,x.apellido].filter(Boolean).join(" "),x.email,x.telefono]));}else if(tab==="calendario"){renderCalendarAdmin(v);}else{renderRates(v,a);}}

const calNow=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
const calParts=Object.fromEntries(calNow.map(x=>[x.type,x.value]));
let calMonth=calParts.year+"-"+calParts.month,calSelected=calMonth+"-"+calParts.day,calMode="real",calFilter="all",calGeneration=0;
function renderRates(v,a){
  v.append(el("p","Las tarifas se guardan en la base de datos compartida. Los cambios afectan el catálogo de reservas, incluso en Production. Las reservas existentes conservan sus importes.","notice"));
  for(const item of a.rows){
    const card=el("form",null,"rate-card"),heading=el("h2",item.nombre);
    const grid=el("div",null,"rate-fields"),result=el("p",null,"muted"),status=el("p",null,"rate-status");status.setAttribute("role","status");
    function field(label,value){const l=el("label",label),i=el("input");i.type="number";i.min="1";i.max="1000000000";i.step="1";i.required=true;i.value=String(value??"");l.append(i);grid.append(l);return i;}
    const wd=field("Lunes a jueves · COP",item.precio_noche_entre_semana??item.precio_noche),we=field("Viernes a domingo · COP",item.precio_noche);
    const save=el("button","Guardar tarifas","primary");save.type="submit";
    const update=()=>{result.textContent=wd.valueAsNumber>0&&we.valueAsNumber>0?"Estancia combinada de 2 noches: "+money(wd.valueAsNumber+we.valueAsNumber):"Introduce ambas tarifas."};
    wd.addEventListener("input",update);we.addEventListener("input",update);update();
    card.append(heading,el("p","Capacidad: "+item.capacidad+" huéspedes · Valor por noche","muted"),grid,result,save,status);
    card.addEventListener("submit",async e=>{
      e.preventDefault();if(!card.reportValidity()||save.disabled)return;
      const weekday=wd.valueAsNumber,weekend=we.valueAsNumber;
      if(!window.confirm("¿Guardar las nuevas tarifas de "+item.nombre+"? Se actualizarán los precios del catálogo compartido con Production."))return;
      save.disabled=wd.disabled=we.disabled=true;status.textContent="Guardando...";
      const sessionGeneration=generation;
      try{
        const r=await request({action:"save_rates",id:item.id,weekday,weekend,expectedWeekday:item.precio_noche_entre_semana==null?null:Number(item.precio_noche_entre_semana),expectedWeekend:Number(item.precio_noche)});
        if(sessionGeneration!==generation||!data)return;
        Object.assign(item,r.alojamiento);
        status.textContent="Tarifas guardadas correctamente.";status.className="rate-status ok";
      }catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else{status.textContent=e.message;status.className="rate-status error";}}
      finally{save.disabled=wd.disabled=we.disabled=false;}
    });v.append(card);
  }
}
function iso(d){return d.toISOString().slice(0,10);}
function shiftMonth(n){const [y,m]=calMonth.split("-").map(Number),d=new Date(Date.UTC(y,m-1+n,1));if(d.getUTCFullYear()<2000||d.getUTCFullYear()>2099)return;calMonth=iso(d).slice(0,7);calSelected=calMonth+"-01";render();}
function reservationState(r){if(r.estado==="retenida"&&(!r.retencion_hasta||Date.parse(r.retencion_hasta)<=Date.now()))return "vencida";return r.estado||"sin estado";}
function renderCalendarAdmin(v){
  const toolbar=el("div",null,"cal-toolbar");
  function selector(label,choices,value,change){const l=el("label",label),s=el("select");for(const [k,t] of choices){const o=el("option",t);o.value=k;s.append(o);}s.value=value;s.addEventListener("change",()=>change(s.value));l.append(s);toolbar.append(l);}
  selector("Datos",[["real","Reservas reales"],["prueba","Reservas de prueba"]],calMode,x=>{calMode=x;render();});
  selector("Alojamiento",[["all","Todos"],["1","Casa del Árbol"],["2","La Cabaña"]],calFilter,x=>{calFilter=x;render();});
  const nav=el("div",null,"cal-nav"),prev=el("button","←"),next=el("button","→"),today=el("button","Hoy");
  prev.type=next.type=today.type="button";prev.setAttribute("aria-label","Mes anterior");next.setAttribute("aria-label","Mes siguiente");
  prev.addEventListener("click",()=>shiftMonth(-1));next.addEventListener("click",()=>shiftMonth(1));today.addEventListener("click",()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));calMonth=p.year+"-"+p.month;calSelected=calMonth+"-"+p.day;render();});
  const [y,m]=calMonth.split("-").map(Number),first=new Date(Date.UTC(y,m-1,1));
  const title=el("h2",new Intl.DateTimeFormat("es-CO",{month:"long",year:"numeric",timeZone:"UTC"}).format(first));
  nav.append(prev,title,next,today);v.append(toolbar,nav,el("p",calMode==="prueba"?"Modo prueba · Estas reservas no afectan la disponibilidad real.":"Modo real · Las reservas pendientes no bloquean fechas.","muted"));
  const legend=el("div",null,"cal-legend");for(const [cls,label] of [["tree","Casa del Árbol"],["cabin","La Cabaña"],["pending","Pendiente / no bloquea"],["held","Retención activa"]])legend.append(el("span",label,cls));v.append(legend);
  const area=el("div",null,"cal-area"),details=el("div",null,"cal-details");v.append(area,details);area.textContent="Cargando calendario...";
  const current=++calGeneration;
  const query="?"+new URLSearchParams({action:"admin_calendar",mes:calMonth,modo:calMode,alojamiento:calFilter});
  request(null,query).then(payload=>{
    if(current!==calGeneration||tab!=="calendario"||!area.isConnected)return;
    const all=payload.reservas;
    if(!Array.isArray(all))throw Error("Respuesta inválida del calendario.");
    const names=new Map(data.alojamientos.rows.map(r=>[r.id,r.nombre]));
    const nightRows=all.filter(r=>["confirmada","pendiente","retenida"].includes(reservationState(r)));
    const dayRows=d=>nightRows.filter(r=>r.fecha_entrada<=d&&d<r.fecha_salida);
    const grid=el("div",null,"cal-grid");
    function showDate(date){
      calSelected=date;grid.querySelectorAll("button[data-date]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===date)));
      details.replaceChildren(el("h2",new Intl.DateTimeFormat("es-CO",{dateStyle:"full",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"))));
      const rows=all.filter(r=>(r.fecha_entrada<=date&&date<r.fecha_salida)||r.fecha_salida===date);
      if(!rows.length)details.append(el("p","Sin registros en esta fecha.","muted"));
      for(const r of rows){
        const line=el("article",null,"cal-detail-row"),state=reservationState(r);
        line.append(el("strong",(names.get(r.alojamiento_id)||"Alojamiento "+r.alojamiento_id)+" · #"+r.id),
          el("p",r.fecha_entrada+" → "+r.fecha_salida+" · "+r.huespedes+" huéspedes · "+money(r.precio_total)),
          el("span",(r.fecha_salida===date?"Salida · ":"")+(state==="retenida"?"Retención activa":state),"muted"));
        if(state==="retenida")line.append(el("p","Vence: "+new Intl.DateTimeFormat("es-CO",{dateStyle:"short",timeStyle:"short",timeZone:"America/Bogota"}).format(new Date(r.retencion_hasta))+" (Colombia)","muted"));details.append(line);
      }
    }
    for(const d of ["L","M","X","J","V","S","D"])grid.append(el("span",d,"cal-week"));
    const offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(y,m,0)).getUTCDate();
    for(let i=0;i<offset;i++)grid.append(el("span",null,"cal-empty"));
    for(let i=1;i<=days;i++){
      const date=calMonth+"-"+String(i).padStart(2,"0"),b=el("button",null,"cal-day");
      b.type="button";b.dataset.date=date;b.setAttribute("aria-pressed",String(calSelected===date));b.setAttribute("aria-label",date+" · "+dayRows(date).length+" registros");b.append(el("strong",i));
      for(const id of [1,2]){const rows=dayRows(date).filter(r=>r.alojamiento_id===id);
        for(const state of ["confirmada","retenida","pendiente"])if(rows.some(r=>reservationState(r)===state)){const bar=el("span",id===1?"Árbol":"Cabaña",(id===1?"tree":"cabin")+" "+(state==="retenida"?"held":state==="pendiente"?"pending":""));bar.title=state;b.append(bar);}}
      b.addEventListener("click",()=>showDate(date));grid.append(b);
    }
    area.replaceChildren(grid);showDate(calSelected.startsWith(calMonth)?calSelected:calMonth+"-01");
  }).catch(e=>{if(current!==calGeneration||!area.isConnected)return;if(e.status===401){loggedOut();$("status").textContent=e.message;}else area.textContent=e.message;});
}
setInterval(()=>{if(data&&tab==="calendario"&&document.visibilityState==="visible")render();},60000);
load();
