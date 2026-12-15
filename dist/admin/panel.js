"use strict";
// Presentation layer for the authenticated admin. No credentials or records are persisted here.
const colombiaDate=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date());
const noMotion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
let panelRoom="",homeMonth=colombiaDate().slice(0,7),originFilter="prueba",alerts=[],lastNotice="",alertTimer,alertSeq=0,homeSeq=0,ready=false;
const previewEnabled=()=>Array.isArray(data?.tarifas_especiales);
const labelRoom=id=>data.alojamientos.rows.find(a=>String(a.id)===String(id))?.nombre||"Alojamiento";
function navigate(key){tab=key;render();window.scrollTo(0,0)}
function resetPanel(){
 $("account").textContent="MA";$("account").setAttribute("aria-label","Mi cuenta");$("page-title").textContent="";ready=false;tab="resumen";panelRoom="";homeMonth=colombiaDate().slice(0,7);originFilter="prueba";alerts=[];alertSeq++;homeSeq++;lastNotice="";
 $("bell").removeAttribute("data-count");$("toast").hidden=true;$("toast").replaceChildren();$("lookup").reset();
 $("dashboard").inert=false;$("login").inert=false;
 for(const id of ["login","tree","signin","dashboard"]){$(id).getAnimations().forEach(x=>x.cancel());$(id).removeAttribute("style")}
 calFilter="all";calMonth=homeMonth;calSelected=colombiaDate();
}
function panelHeading(){
 $("today").textContent=new Intl.DateTimeFormat("es-CO",{timeZone:"America/Bogota",dateStyle:"full"}).format(new Date());
 const name=data.profile?.name||"";
 $("account").textContent=name?name.split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase():"MA";
 $("account").setAttribute("aria-label",name?"Mi cuenta · "+name:"Mi cuenta");
 $("page-title").textContent=tab==="resumen"?(name?"¡Bienvenido, "+name+"!":"¡Bienvenido!"):$("page-title").textContent;
 $("view").dataset.screen=tab;
 if(!noMotion()&&ready)$("view").animate([{opacity:0,transform:"translateY(7px)"},{opacity:1,transform:"none"}],{duration:235,easing:"ease-out"});
}
async function enterPanel(transition,session){
 const gate=$("login"),app=$("dashboard"),logo=$("tree"),signin=$("signin");
 ready=false;app.hidden=false;$("logout").hidden=false;
 const animate=transition&&!noMotion()&&!!logo.animate;
 gate.hidden=!animate;app.inert=animate;gate.inert=animate;
 const rendered=render();
 if(animate){
  const a=logo.getBoundingClientRect(),b=$("mark").getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
  const center="translate("+(innerWidth/2-a.x-a.width/2)+"px,"+(innerHeight/2-a.y-a.height/2)+"px)";
  const corner="translate("+(x-a.x-a.width/2)+"px,"+(y-a.y-a.height/2)+"px) scale("+b.width/a.width+")";
  signin.animate([{opacity:1},{opacity:0,transform:"translateY(15px)"}],{duration:240,fill:"forwards"});
  const fly=logo.animate([{transform:"none",easing:"ease-in-out"},{transform:center,offset:380/2330},{transform:center,offset:1530/2330,easing:"cubic-bezier(.45,0,.2,1)"},{transform:corner}],{duration:2330,fill:"forwards"});
  await Promise.allSettled([fly.finished,Promise.race([rendered,new Promise(resolve=>setTimeout(resolve,3500))])]);
  if(session!==generation)return;
  gate.style.zIndex=1;app.style.cssText="position:relative;z-index:2;background:#edece6";
  const circle=r=>"circle("+r+"px at "+x+"px "+y+"px)";
  const reveal=app.animate([{clipPath:circle(0)},{clipPath:circle(Math.hypot(innerWidth,innerHeight))}],{duration:720,easing:"cubic-bezier(.22,.74,.25,1)"});
  const cards=[...app.querySelectorAll(".summaryCard,.panelBox")].map((node,i)=>node.animate([{opacity:0,transform:"translateY(14px)"},{opacity:1,transform:"none"}],{duration:410,delay:150+i*55,fill:"backwards",easing:"ease-out"}).finished);
  await Promise.allSettled([reveal.finished,...cards]);
  if(session!==generation)return;
  gate.hidden=true;gate.removeAttribute("style");app.removeAttribute("style");app.inert=false;
  [logo,signin].forEach(node=>node.getAnimations().forEach(x=>x.cancel()));
 }
 if(session!==generation)return;
 ready=true;
 if(previewEnabled())checkRefunds();
}
function drawer(title){
 if(document.querySelector("dialog[open]"))return;
 const d=el("dialog",null,"booking-dialog panelDrawer"),head=el("div",null,"panelLine"),body=el("div");
 head.append(el("h2",title),financeButton("Cerrar",()=>d.close()));d.append(head,body);document.body.append(d);
 d.addEventListener("close",()=>d.remove());d.showModal();return {body,exit:()=>{d.close();d.remove()}};
}
function pair(label,value){const p=el("div",null,"panelLine datum");p.append(el("span",label),el("strong",value??"—"));return p}
function clientProfile(r,refresh){
 const d=drawer("Ficha del cliente");if(!d)return;
 const box=d.body,history=el("div");
 box.append(el("h2",[r.nombre,r.apellido].filter(Boolean).join(" ")),pair("ID cliente",r.codigo||r.id),pair("Correo",r.email),pair("Teléfono",r.telefono),pair("Nacimiento",dateDisplay(r.fecha_de_nacimiento)),pair("Registro",dateDisplay(r.fecha_registro)),
 financeButton("Editar cliente",()=>{d.exit();openClientEditor(r,refresh)},"primary"),el("h2","Historial de reservas"),history);
 if(r.reservas_asociadas!==0)box.append(el("p","No se puede eliminar un cliente con reservas vinculadas.","muted"));
 else box.append(financeButton("Eliminar cliente…",()=>{d.exit();openClientEditor(r,refresh);document.querySelector(".client-delete-section")?.scrollIntoView()},"danger-action"));
 async function read(pagina){
  history.replaceChildren(el("p","Consultando historial…","muted"));
  try{
   const result=await request(null,"?"+new URLSearchParams({action:"client_history",id:r.id,origen:r.origen,pagina}));
   if(!history.isConnected)return;
   history.replaceChildren();
   if(!result.rows.length)history.append(el("p","Sin reservas vinculadas.","muted"));
   for(const x of result.rows){
    const line=el("div",null,"historyRow");line.append(accommodationBadge(x.alojamiento_id),pair("#"+x.codigo,reservationStateLabel(reservationState(x))),el("small",dateDisplay(x.fecha_entrada)+" – "+dateDisplay(x.fecha_salida)+" · "+money(x.precio_total)));history.append(line);
   }
   if(pagina>1)history.append(financeButton("Anterior",()=>read(pagina-1)));
   if(result.more)history.append(financeButton("Siguiente",()=>read(pagina+1)));
  }catch(e){if(history.isConnected)financeError(e,history)}
 }
 read(1);
}
function roomPicker(){
 const box=el("div",null,"roomSwitch");
 for(const a of [{id:"",nombre:"Todos"},...data.alojamientos.rows]){
  const id=String(a.id),b=financeButton(a.nombre,()=>{
   panelRoom=id;calFilter=id||"all";listFilters.reservas.alojamiento=id;listFilters.reservas.pagina=1;
   financeFilters.pagos.alojamiento=id;financeFilters.pagos.pagina=1;
   if(dashFilters)dashFilters.alojamiento=id;
   render()
  });
  b.setAttribute("aria-pressed",String(panelRoom===id));if(id)b.style.setProperty("--dot",accommodationColor(a.id));box.append(b);
 }
 return box;
}
function monthRange(m){const [y,n]=m.split("-").map(Number);return {desde:m+"-01",hasta:iso(new Date(Date.UTC(y,n,0)))}}
function homeToolbar(v){
 const line=el("div",null,"panelLine homeToolbar"),month=el("input"),origin=el("select");
 month.type="month";month.min="2000-01";month.max="2099-12";month.value=homeMonth;month.setAttribute("aria-label","Mes del resumen");
 origin.setAttribute("aria-label","Origen de datos");origin.append(new Option("Simulaciones","prueba"),new Option("Registros originales","real"));origin.value=originFilter;
 origin.onchange=()=>{originFilter=origin.value;render()};
 month.onchange=()=>{if(!month.value||!month.validity.valid)return;homeMonth=month.value;calMonth=homeMonth;calSelected=homeMonth+"-01";listFilters.reservas.mes=homeMonth;listFilters.reservas.pagina=1;render()};
 line.append(roomPicker(),month,origin,financeButton("Más filtros",()=>{dashFilters={...dashDefaults(),...monthRange(homeMonth),alojamiento:panelRoom,origen:originFilter,grupo:"dia"};navigate("dashboards")}),financeButton("Exportar",()=>navigate("exportaciones")),financeButton("+ Nueva reserva",()=>openBookingEditor(null,()=>load()),"primary"));v.append(line)
}
function box(title){const x=el("article",null,"panelBox");x.append(el("h2",title));return x}
function kpi(parent,title,value,caption,dest){
 const b=financeButton("",()=>{
  if(dest==="reservas")listFilters.reservas={...defaultFilters(),mes:homeMonth,alojamiento:panelRoom};
  if(dest==="calendario"){calMonth=homeMonth;calFilter=panelRoom||"all";calSelected=colombiaDate().startsWith(homeMonth)?colombiaDate():homeMonth+"-01"}
  if(dest==="dashboards"||(dest==="pagos"&&originFilter==="real")){
   dashFilters={...dashDefaults(),...monthRange(homeMonth),alojamiento:panelRoom,origen:originFilter,grupo:"dia"};navigate("dashboards");return;
  }
  if(title==="Flujo neto")Object.assign(financeFilters.pagos,monthRange(homeMonth),{pagina:1,buscar:"",cliente:"",estado:"",metodo:"",alojamiento:panelRoom});
  navigate(dest)
 },"summaryCard"),head=el("span",null,"panelLine");
 const i=document.querySelector('[data-tab="'+dest+'"] svg').cloneNode(true);head.append(i,el("span",title),el("span","","cardArrow"));
 b.append(head,el("strong",value),el("small",caption));parent.append(b)
}
function homeCharts(body,cash,range){
 const bars=box("Pagos recibidos"),pie=box("Ingresos por alojamiento"),chart=el("div",null,"homeChart");
 const days=Number(range.hasta.slice(-2)),values=Array.from({length:7},(_,i)=>{
 const start=1+Math.floor(days*i/7),end=Math.floor(days*(i+1)/7);
 return {label:start+"–"+end,value:dashSum(cash.filter(x=>+x.periodo.slice(8,10)>=start&&+x.periodo.slice(8,10)<=end),"cobrado")}
 });
 const max=Math.max(...values.map(x=>x.value));
 for(const x of values){
 const bar=el("div",null,"homeBar"),fill=el("div"),tip=el("span",money(x.value));
 fill.style.height=(max?Math.max(1,x.value/max*92):1)+"%";if(max&&x.value===max)fill.className="peak";
 bar.tabIndex=0;bar.setAttribute("aria-label","Días "+x.label+" · "+money(x.value));bar.append(fill,el("small",x.label),tip);chart.append(bar)
 }
 bars.append(el("small","COP · Días del mes · Máximo "+money(max)),chart);
 const total=dashSum(cash,"cobrado"),ring=el("div",null,"homeRing"),center=el("div"),segments=[];let offset=0;
 center.append(el("small","Cobros brutos"),el("strong",money(total)));ring.append(center);pie.append(ring);
 for(const a of data.alojamientos.rows.filter(x=>!panelRoom||String(x.id)===panelRoom)){
 const amount=dashSum(cash.filter(x=>Number(x.alojamiento_id)===Number(a.id)),"cobrado"),pct=total?amount/total*100:0;
 if(pct)segments.push(accommodationColor(a.id)+" "+offset+"% "+(offset+pct)+"%");offset+=pct;
 const line=el("div",null,"panelLine legendLine");line.append(accommodationBadge(a.id),el("strong",Math.round(pct)+" %"));line.title=money(amount);pie.append(line)
 }
 if(segments.length)ring.style.background="conic-gradient("+segments.join(",")+")";body.append(bars,pie)
}
function quickRows(parent,rows){
 if(!rows.length)parent.append(el("p","Sin reservas para esta selección.","muted"));
 for(const r of rows.slice(0,5)){
 const b=financeButton("",()=>openReservationDetails(r),"panelLine quickRow"),person=el("span"),amount=el("span");
 person.append(el("strong",[r.nombre,r.apellido].filter(Boolean).join(" ")||"#"+r.codigo),el("small",dateDisplay(r.fecha_entrada)+" – "+dateDisplay(r.fecha_salida)));
 amount.append(accommodationBadge(r.alojamiento_id),el("small",reservationStateLabel(reservationState(r))));
 b.append(person,amount);parent.append(b);
 }
}
async function renderHome(v){
 const seq=++homeSeq;
 if(!previewEnabled()){
  const info=box("Reservas recientes");
  info.append(el("p","Las herramientas operativas están habilitadas en la vista previa autorizada.","notice"));
  table(info,["ID","Alojamiento","Llegada","Salida","Estado"],data.reservas.rows.slice(0,10).map(r=>[r.id,accommodationBadge(r.alojamiento_id),dateDisplay(r.fecha_entrada),dateDisplay(r.fecha_salida),reservationStateLabel(reservationState(r))]));v.append(info);return;
 }
 homeToolbar(v);
 const msg=el("p",originFilter==="prueba"?"Datos de prueba · Los movimientos son simulados.":"Registros originales · Pueden incluir datos de entrenamiento.","muted"),body=el("div",null,"homeBody"),range=monthRange(homeMonth);
 body.textContent="Cargando resumen…";v.append(msg,body);
 try{
 const [metrics,cal]=await Promise.all([
 request(null,"?"+new URLSearchParams({action:"dashboard",...range,origen:originFilter,alojamiento:panelRoom,grupo:"dia",fecha:"llegada",estado:"todas"})),
 request(null,"?"+new URLSearchParams({action:"admin_calendar",mes:homeMonth,alojamiento:panelRoom||"all"}))]);
 if(seq!==homeSeq||!body.isConnected)return;
 const rows=cal.reservas.filter(r=>r.origen===originFilter),active=rows.filter(r=>["pendiente","confirmada","retenida"].includes(reservationState(r)));
 const days=Number(range.hasta.slice(-2)),nights=new Set(),blocked=new Set();
 function mark(set,id,start,end){for(let d=1;d<=days;d++){const dt=homeMonth+"-"+String(d).padStart(2,"0");if(start<=dt&&dt<end)set.add(id+"-"+d)}}
 active.forEach(r=>mark(nights,r.alojamiento_id,r.fecha_entrada,r.fecha_salida));cal.bloqueos.forEach(r=>mark(blocked,r.alojamiento_id,r.fecha_inicio,r.fecha_fin));
 for(const k of blocked)nights.delete(k);
 const capacity=days*(panelRoom?1:data.alojamientos.rows.length)-blocked.size;
 const cards=el("div",null,"homeCards"),split=el("div",null,"homeSplit");
 kpi(cards,"Flujo neto",money(dashSum(metrics.caja,"cobrado")-dashSum(metrics.caja,"devuelto")),"Cobros menos devoluciones","pagos");
 kpi(cards,"Reservas",active.length,"Estancias activas del mes","reservas");
 kpi(cards,"Ocupación",capacity?Math.round(nights.size/capacity*100)+" %":"—",nights.size+" de "+capacity+" noches disponibles","calendario");
 kpi(cards,"Cancelaciones",dashSum(metrics.cancelaciones,"cantidad"),"Por fecha de cancelación","dashboards");
 homeCharts(split,metrics.caja,range);
 const recent=box("Reservas recientes"),today=colombiaDate(),daily=box(today.startsWith(homeMonth)?"Operación de hoy":"Llegadas del mes");
 quickRows(recent,rows.slice().sort((a,b)=>String(b.fecha_reserva).localeCompare(String(a.fecha_reserva))));
 quickRows(daily,active.filter(r=>!today.startsWith(homeMonth)||r.fecha_entrada===today||r.fecha_salida===today).sort((a,b)=>a.fecha_entrada.localeCompare(b.fecha_entrada)));
 split.append(recent,daily);body.replaceChildren(cards,split);if(originFilter==="prueba")populateBalances(cards,active,seq)
 }catch(e){if(body.isConnected)financeError(e,body)}
}
function specialShortcuts(parent){
 const line=el("div",null,"shortcutLine"),today=colombiaDate();
 for(const title of ["San Valentín","Año Nuevo","Semana Santa"]){
  line.append(financeButton("+ "+title,()=>{
   let y=Number(today.slice(0,4)),start,end;
   do{
    if(title==="San Valentín")start=end=y+"-02-14";
    else if(title==="Año Nuevo"){start=y+"-12-31";end=(y+1)+"-01-01"}
    else{
     const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),v=h+l-7*m+114;
     const sun=Date.UTC(y,Math.floor(v/31)-1,v%31+1);start=iso(new Date(sun-7*86400000));end=iso(new Date(sun));
    }
    y++;
   }while(end<today);
   openSpecialRate(null,{title,start:start<today?today:start,end});
  }));
 }
 parent.append(line);
}
function pricePreview(item){
 const d=drawer("Cotizar estancia");if(!d)return;
 const results=el("div");d.body.append(accommodationBadge(item.id));
 const dates=["Entrada","Salida"].map((label,i)=>{
 const l=el("label",label),x=el("input");x.type="date";x.value=iso(new Date(Date.parse(colombiaDate())+i*86400000));l.append(x);d.body.append(l);x.onchange=update;return x;
 });
 d.body.append(results,el("p","Solo cotización. No comprueba disponibilidad ni crea una reserva.","muted"));
 function update(){
 const [s,e]=dates.map(x=>Date.parse(x.value)),n=(e-s)/86400000;
 results.replaceChildren();if(!(n>=1&&n<=30)){results.textContent="Selecciona entre 1 y 30 noches.";return}
 let total=0;
 for(let i=0;i<n;i++){
 const date=new Date(s+i*86400000),str=iso(date),special=data.tarifas_especiales.find(t=>t.alojamiento_id===item.id&&t.fecha_inicio<=str&&str<=t.fecha_fin),weekend=[0,5,6].includes(date.getUTCDay());
 const price=Number(special?.precio_noche??(weekend?item.precio_noche:item.precio_noche_entre_semana??item.precio_noche));
 total+=price;results.append(pair(dateDisplay(str)+" · "+(special?.nombre||(weekend?"Fin de semana":"Entre semana")),money(price)))
 }
 results.append(pair("Total",money(total)));
 }
 update();
}
async function financeRows(type,valid){
 const records=[];
 for(let page=1;valid();page++){
 const batch=await financeQuery(type,page,"");
 records.push(...batch.rows);
 if(!batch.rows.length||records.length>=batch.total||batch.rows.length<25)break;
 }
 return records;
}
async function populateBalances(cards,rows,seq){
 const target=cards.lastElementChild,valid=()=>data&&seq===homeSeq&&cards.isConnected;
 const codes=new Set(rows.map(r=>r.codigo||"B-"+r.id));
 try{
 const results=codes.size?await financeRows("reservas",valid):[];
 if(!valid())return;
 const matching=results.filter(r=>codes.has(r.codigo)&&Number(r.saldo)>0&&["pendiente","confirmada","retenida"].includes(r.estado));
 const replacement=el("div");kpi(replacement,"Por cobrar",money(dashSum(matching,"saldo")),matching.length+(matching.length===1?" saldo pendiente":" saldos pendientes"),"pagos");target.replaceWith(replacement.firstChild);
 }catch(e){if(valid()&&e.status===401)loggedOut()}
}
const remaining=r=>r.vence_el?calendarDayIndex(String(r.vence_el).slice(0,10))-calendarDayIndex(colombiaDate()):Number(r.dias_restantes??NaN);
function warningText(r){
 const n=remaining(r);return n<0?"Vencido hace "+(-n)+(n===-1?" día":" días"):n===0?"Vence hoy":n===1?"Vence mañana":"Vence en "+n+" días"
}
function openNotifications(){
 $("toast").hidden=true;
 const d=drawer("Notificaciones");if(!d)return;
 d.body.append(el("p","Reembolsos de prueba pendientes · Todos los alojamientos · 5 días o menos","muted"));
 if(!alerts.length)d.body.append(el("p",$("bell").title||"Sin vencimientos próximos."));
 for(const r of alerts){
 const b=financeButton("",()=>{d.exit();openFinanceDetails("reembolso",r)},"noticeEntry");
 b.style.borderLeftColor=accommodationColor(r.alojamiento_id);b.append(el("strong",warningText(r)+" · "+financeMoney(r.importe)),el("small",labelRoom(r.alojamiento_id)+" · "+r.codigo+" · "+dateDisplay(r.vence_el)));d.body.append(b)
 }
 d.body.append(financeButton("Ver reembolsos",()=>{d.exit();navigate("reembolsos")},"primary"));
}
async function checkRefunds(){
 if(!data||!ready||!previewEnabled()||document.hidden)return;
 const id=++alertSeq,valid=()=>id===alertSeq&&ready&&data;
 try{
 const all=await financeRows("reembolsos",valid);if(!valid())return;
 alerts=all.filter(r=>r.estado==="pendiente"&&remaining(r)<=5).sort((a,b)=>remaining(a)-remaining(b));
 const bell=$("bell"),toast=$("toast");
 bell.dataset.count=alerts.length||"";bell.title=alerts.length?"Reembolsos por atender · "+alerts.length:"Sin vencimientos próximos";bell.setAttribute("aria-label","Notificaciones · "+bell.title);
 const key=alerts.map(r=>r.id+":"+remaining(r)).join(",");
 if(key===lastNotice)return;
 lastNotice=key;toast.hidden=true;clearTimeout(alertTimer);
 if(!alerts.length)return;
 const r=alerts[0],color=accommodationColor(r.alojamiento_id);
 toast.style.background=color;toast.style.color=accommodationInk(color);
 const view=financeButton("",openNotifications);
 view.append(el("strong","Reembolso · "+warningText(r)),el("small",labelRoom(r.alojamiento_id)+" · "+financeMoney(r.importe)+" · Ver avisos →"));
 const close=financeButton("×",()=>toast.hidden=true);close.setAttribute("aria-label","Cerrar aviso");toast.replaceChildren(view,close);toast.hidden=false;
 alertTimer=setTimeout(()=>toast.hidden=true,8500)
 }catch(e){if(valid()){if(e.status===401)loggedOut();else $("bell").title="No se pudieron actualizar los avisos."}}
}
$("bell").onclick=openNotifications;
$("account").onclick=()=>{
 const d=drawer("Administración");if(!d)return;
 d.body.append(pair("Nombre",data.profile?.name||"Administración"),pair("Correo",data.profile?.email),el("p","Mirador Arbolino"),financeButton("Cerrar sesión",()=>{d.exit();$("logout").click()},"primary"))
};
$("eye").onclick=()=>{const p=$("password");p.type=p.type==="password"?"text":"password";$("eye").setAttribute("aria-label",p.type==="text"?"Ocultar contraseña":"Mostrar contraseña")};
$("lookup").onsubmit=e=>{e.preventDefault();listFilters.reservas={...defaultFilters(),buscar:$("lookup").querySelector("input").value.trim()};navigate("reservas")};
document.querySelectorAll(".admin-sidebar button").forEach(b=>{b.title=b.textContent.trim();b.setAttribute("aria-label",b.title)});
document.addEventListener("visibilitychange",checkRefunds);
setInterval(checkRefunds,300000);
load();
