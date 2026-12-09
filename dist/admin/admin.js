"use strict";
const $=id=>document.getElementById(id);
let data=null,tab="resumen",generation=0;
const money=v=>v==null?"—":new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(Number(v));
function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=String(text);if(cls)node.className=cls;return node;}
async function request(body,query=""){const options={cache:"no-store",credentials:"same-origin"};if(body){options.method="POST";options.headers={"Content-Type":"application/json"};options.body=JSON.stringify(body)}const res=await fetch("/api/admin"+query,options);const payload=await res.json().catch(()=>({error:"No se pudo conectar con el panel."}));if(!res.ok){const e=new Error(payload.error||"Error de conexión");e.status=res.status;throw e;}return payload;}
function loggedOut(){generation++;document.querySelectorAll("dialog.booking-dialog").forEach(d=>d.remove());data=null;listFilters={reservas:defaultFilters(),clientes:defaultFilters()};financeFilters={pagos:{buscar:"",pagina:1},reembolsos:{buscar:"",pagina:1},reservas:{buscar:"",pagina:1}};dashFilters=null;if(typeof resetExports==="function")resetExports();$("view").replaceChildren();$("dashboard").hidden=true;$("logout").hidden=true;$("login").hidden=false;}
async function load(){const current=++generation;$("refresh").disabled=true;$("status").textContent="";try{const next=await request();if(current!==generation)return;data=next;$("login").hidden=true;$("dashboard").hidden=false;$("logout").hidden=false;render();}catch(e){if(current!==generation)return;loggedOut();if(e.status!==401)$("status").textContent=e.message;}finally{$("refresh").disabled=false;}}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;$("status").textContent="";try{await request({action:"login",email:$("email").value,password:$("password").value});$("password").value="";await load();}catch(e){$("status").textContent=e.message;}finally{$("password").value="";button.disabled=false;}});
$("logout").addEventListener("click",async()=>{try{await request({action:"logout"});loggedOut();$("status").textContent="";}catch(e){loggedOut();$("status").textContent="No se pudo confirmar el cierre de sesión en el servidor. Inténtalo nuevamente.";}});$("refresh").addEventListener("click",load);
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{tab=b.dataset.tab;render();}));
function table(parent,columns,rows){const wrap=el("div",null,"tablewrap"),t=el("table"),head=el("thead"),tr=el("tr");columns.forEach(c=>tr.append(el("th",c)));head.append(tr);t.append(head);const body=el("tbody");if(!rows.length){const r=el("tr"),c=el("td","Sin registros");c.colSpan=columns.length;r.append(c);body.append(r);}else rows.forEach(row=>{const r=el("tr");row.forEach(v=>{const cell=el("td");if(v instanceof Node)cell.append(v);else cell.textContent=v??"—";r.append(cell);});body.append(r);});t.append(body);wrap.append(t);parent.append(wrap);}
function countText(x){return x.total==null?String(x.rows.length)+" visibles":String(x.total);}
function note(parent,x){parent.append(el("p","Se muestran hasta 100 registros recientes. Total: "+countText(x)+".","muted"));}
function render(){if(!data)return;const v=$("view");v.replaceChildren();const titles={resumen:"Resumen",reservas:"Reservas",clientes:"Clientes",alojamientos:"Alojamientos y tarifas",calendario:"Calendario",pagos:"Pagos",reembolsos:"Reembolsos",dashboards:"Dashboards",exportaciones:"Exportación de datos"};$("page-title").textContent=titles[tab];document.querySelectorAll("[data-tab]").forEach(b=>{if(b.dataset.tab===tab)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});const a=data.alojamientos,r=data.reservas,c=data.clientes;const names=new Map(a.rows.map(x=>[x.id,x.nombre]));const reservationRows=r.rows.map(x=>["#"+(x.codigo||x.id),accommodationBadge(x.alojamiento_id),x.fecha_entrada,x.fecha_salida,x.huespedes,money(x.precio_total),x.estado]);if(tab==="resumen"){const cards=el("div",null,"cards");[["Alojamientos",countText(a)],["Reservas",countText(r)],["Clientes",countText(c)]].forEach(([title,n])=>{const m=el("div",null,"metric");m.append(el("span",title,"muted"),el("strong",n));cards.append(m);});v.append(cards,el("h2","Reservas registradas"));table(v,["Referencia","Alojamiento","Llegada","Salida","Huéspedes","Total","Estado"],reservationRows.slice(0,5));v.append(el("p","Consulta Pagos y Reembolsos para revisar movimientos simulados. Una reserva confirmada no acredita dinero recibido.","muted"));}else if(tab==="reservas"||tab==="clientes"){renderAdminList(v,tab);}else if(tab==="calendario"){renderCalendarAdmin(v);}else if(tab==="exportaciones"){renderExports(v);}else if(tab==="dashboards"){renderDashboard(v);}else if(tab==="pagos"||tab==="reembolsos"){renderFinance(v,tab);}else{renderRates(v,a);}}



const financeDate=v=>v?new Intl.DateTimeFormat("es-CO",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(v)):"—";
const financeMoney=v=>v==null?"—":new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
const financeMethods=["Efectivo","Transferencia","Nequi","Tarjeta","Otro"];
const financeState={pendiente:"Pendiente",aprobado:"Aprobado",rechazado:"Rechazado",vencido:"Vencido",completado:"Completado"};
let financeFilters={pagos:{buscar:"",pagina:1},reembolsos:{buscar:"",pagina:1},reservas:{buscar:"",pagina:1}};
function financeQuery(tipo,pagina=1,buscar=""){const f=financeFilters[tipo]||{};return request(null,"?"+new URLSearchParams({action:"finance_list",tipo,pagina:String(pagina),buscar,...(tipo==="pagos"?{desde:f.desde||"",hasta:f.hasta||"",cliente:f.cliente||"",estado:f.estado||"",metodo:f.metodo||"",alojamiento:f.alojamiento||""}:{})}));}
function financeTag(state){return el("span",financeState[state]||state,"state-tag finance-state-"+state);}
function financeButton(label,fn,cls=""){const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;}
function financeReference(id){const x=el("div",null,"finance-reference");x.append(el("small",id));return x;}
function financeError(e,target){if(e.status===401){loggedOut();$("status").textContent=e.message;}else target.textContent=e.message;}
function financeCards(v,s,type){const cards=el("div",null,"cards finance-cards");const values=type==="pagos"?[["Cobros filtrados",s.cobrado],["Pagos pendientes filtrados",s.pendiente],["Neto de pagos filtrados",Number(s.cobrado)-Number(s.devuelto)]]:[["Reembolsos completados",s.devuelto],["Reembolsos pendientes",s.reembolsos_pendientes],["Neto simulado",Number(s.cobrado)-Number(s.devuelto)]];for(const [title,amount] of values){const card=el("div",null,"metric");card.append(el("span",title,"muted"),el("strong",financeMoney(amount)));cards.append(card);}v.append(cards);}
function renderFinance(v,type){
  v.append(el("p","MODO DE PRUEBA · Todos los movimientos de esta sección son simulados. No cobran ni devuelven dinero y no forman parte de los ingresos reales.","notice finance-notice"));
  const body=el("section",null,"finance-view");v.append(body);body.textContent="Cargando movimientos...";
  const f=financeFilters[type];
  financeQuery(type,f.pagina,f.buscar).then(result=>{
    if(!body.isConnected||tab!==type)return;
    body.replaceChildren();financeCards(body,result.resumen,type);if(type==="reembolsos"&&Number(result.resumen.reembolsos_urgentes)>0)body.append(el("p",result.resumen.reembolsos_urgentes+" reembolsos pendientes requieren atención: vencidos o con 3 días o menos.","refund-alert"));
    const toolbar=el("div",null,"finance-header"),title=el("h2",type==="pagos"?"Movimientos de pago":"Movimientos de reembolso");
    toolbar.append(title,financeButton(type==="pagos"?"+ Registrar pago simulado":"+ Registrar reembolso simulado",()=>openFinanceEditor(type==="pagos"?"pago":"reembolso",null),"primary"),financeButton("Exportar resultados",()=>openFilteredExport(type)));body.append(toolbar);
    financeTable(body,type,result);
    if(type==="pagos"){const balances=el("section",null,"finance-balances");body.append(balances);renderBalances(balances);}
    else body.append(el("p","Para elegir un pago aprobado y conocer el importe disponible para devolver, también puedes abrir Pagos y pulsar Reembolsar.","muted"));
  }).catch(e=>{if(body.isConnected)financeError(e,body);});
}
function financeSearch(parent,type,result,callback){
  if(type==="pagos")return paymentFilters(parent,result,callback);
  const f=financeFilters[type],form=el("form",null,"finance-search"),input=el("input"),search=el("button","Buscar"),clear=financeButton("Limpiar",()=>{f.buscar="";f.pagina=1;callback();});
  input.type="search";input.placeholder=type==="reservas"?"ID B- o nombre del cliente":"ID de reserva, movimiento o referencia";input.maxLength=120;input.value=f.buscar;input.setAttribute("aria-label","Buscar");search.type="submit";form.append(input,search,clear);parent.append(form);
  form.addEventListener("submit",e=>{e.preventDefault();f.buscar=input.value.trim();f.pagina=1;callback();});
  return ()=>{const pager=el("div",null,"list-pager"),prev=financeButton("Anterior",()=>{f.pagina--;callback();}),next=financeButton("Siguiente",()=>{f.pagina++;callback();});prev.disabled=f.pagina<=1;next.disabled=f.pagina*25>=result.total;pager.append(prev,el("span","Página "+f.pagina+" · "+result.total+" registros","muted"),next);parent.append(pager);};
}

function paymentFilters(parent,result,callback){
 const f=financeFilters.pagos,form=el("form",null,"list-filters payment-filters"),controls={};
 function field(key,label,type,opts){const l=el("label",label),i=el(type==="select"?"select":"input");if(type==="select"){for(const [v,t] of opts){const o=el("option",t);o.value=v;i.append(o);}}else{i.type=type;if(type==="search")i.maxLength=120;}i.value=f[key]||"";l.append(i);form.append(l);controls[key]=i;return i;}
 field("buscar","ID / referencia","search").placeholder="Reserva, pago, referencia";
 field("cliente","Cliente","search").placeholder="Nombre o apellido";
 field("desde","Fecha de registro desde","date");field("hasta","Fecha de registro hasta","date");
 field("alojamiento","Alojamiento","select",[["","Todos"],...data.alojamientos.rows.map(a=>[String(a.id),a.nombre])]);
 field("estado","Estado","select",[["","Todos"],...["pendiente","aprobado","rechazado","vencido"].map(x=>[x,financeState[x]])]);
 field("metodo","Método de pago","select",[["","Todos"],...financeMethods.map(x=>[x,x])]);
 const actions=el("div",null,"filter-actions"),apply=el("button","Aplicar filtros","primary"),clear=financeButton("Limpiar",()=>{financeFilters.pagos={buscar:"",pagina:1};callback();});apply.type="submit";actions.append(apply,clear);form.append(actions);const msg=el("p",null,"rate-status");form.append(msg);
 form.addEventListener("submit",e=>{e.preventDefault();if(controls.desde.value&&controls.hasta.value&&controls.hasta.value<controls.desde.value){msg.textContent="La fecha final no puede ser anterior a la inicial.";return;}for(const [k,i] of Object.entries(controls))f[k]=i.value.trim();f.pagina=1;callback();});parent.append(form);
 return ()=>{const pager=el("div",null,"list-pager"),prev=financeButton("Anterior",()=>{f.pagina--;callback();}),next=financeButton("Siguiente",()=>{f.pagina++;callback();});prev.disabled=f.pagina<=1;next.disabled=f.pagina*25>=result.total;pager.append(prev,el("span","Página "+f.pagina+" · "+result.total+" registros","muted"),next);parent.append(pager);};
}
function refundDeadline(r){if(r.estado!=="pendiente")return el("span","—","muted");const days=Number(r.dias_restantes);if(r.dias_restantes==null||!Number.isFinite(days))return el("span","Sin fecha","muted");const badge=el("span",days<0?"Vencido · "+Math.abs(days)+" d":days===0?"Vence hoy":days+" d restantes","refund-deadline"+(days<=3?" urgent":""));badge.title="Fecha límite: "+dateDisplay(r.vence_el);return badge;}
function financeTable(parent,type,result){
  const finish=financeSearch(parent,type,result,render);
  if(type==="pagos")table(parent,["Pago ID","Reserva","Cliente","Alojamiento","Método","Importe","Estado","Registro","Acciones"],result.rows.map(r=>{
    const actions=el("div",null,"finance-row-actions");
    actions.append(financeButton("Ver",()=>openFinanceDetails("pago",r)));
    if(r.estado==="pendiente")actions.append(financeButton("Resolver",()=>openFinanceResolve("pago",r)));
    if(r.estado==="aprobado"&&Number(r.disponible_reembolso)>0)actions.append(financeButton("Reembolsar",()=>openFinanceEditor("reembolso",r)));
    return [financeReference(r.id),r.codigo,r.cliente,accommodationBadge(r.alojamiento_id),r.metodo,financeMoney(r.importe),financeTag(r.estado),financeDate(r.creado_en),actions];
  }));
  else table(parent,["Reembolso ID","Reserva","Alojamiento","Método","Importe","Estado","Registro","Plazo","Acciones"],result.rows.map(r=>{
    const actions=el("div",null,"finance-row-actions");actions.append(financeButton("Ver",()=>openFinanceDetails("reembolso",r)));if(r.estado==="pendiente")actions.append(financeButton("Resolver",()=>openFinanceResolve("reembolso",r)));
    return [financeReference(r.id),r.codigo,accommodationBadge(r.alojamiento_id),r.metodo,financeMoney(r.importe),financeTag(r.estado),financeDate(r.creado_en),refundDeadline(r),actions];
  }));finish();
}
function renderBalances(parent){
  parent.replaceChildren(el("h2","Saldos por reserva de prueba"),el("p","El saldo exigible de una reserva cancelada o vencida no se calcula automáticamente; la penalización y el reembolso requieren revisión.","muted"));
  const area=el("div");parent.append(area);area.textContent="Cargando reservas...";
  const f=financeFilters.reservas;
  financeQuery("reservas",f.pagina,f.buscar).then(result=>{
    if(!area.isConnected)return;area.replaceChildren();const finish=financeSearch(area,"reservas",result,()=>renderBalances(parent));
    table(area,["Reserva","Cliente","Alojamiento","Estado","Total","Cobrado","Devuelto","Saldo","Acciones"],result.rows.map(r=>{
      const active=["confirmada","pendiente","retenida"].includes(r.estado);
      const b=financeButton("Registrar pago",()=>openFinanceEditor("pago",r));b.disabled=!active||Number(r.saldo)<=0;
      return [r.codigo,r.cliente,accommodationBadge(r.alojamiento_id),reservationStateLabel(r.estado),financeMoney(r.precio_total),financeMoney(r.pagado),financeMoney(r.devuelto),active?financeMoney(r.saldo):"Revisar",b];
    }));finish();
  }).catch(e=>{if(area.isConnected)financeError(e,area);});
}
function financeDialog(title,description){
  if(document.querySelector("dialog.booking-dialog"))return null;
  const d=el("dialog",null,"booking-dialog finance-dialog"),form=el("form",null,"booking-form"),fields=el("div",null,"booking-fields"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");
  form.append(el("h2",title),el("p",description,"notice finance-notice"),fields,msg);d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());
  function field(label,control){const l=el("label",label);l.append(control);fields.append(l);return control;}
  function input(label,type,value,required=true){const i=el("input");i.type=type;i.value=value??"";i.required=required;return field(label,i);}
  function select(label,values,selected){const s=el("select");for(const [id,title] of values){const o=el("option",title);o.value=id;s.append(o);}s.value=selected;return field(label,s);}
  return {d,form,fields,msg,input,select,field};
}
function financeSubmit(dialog,buttonLabel,payload){
  const {d,form,msg}=dialog,actions=el("div",null,"booking-actions"),close=financeButton("Cerrar",()=>d.close()),save=el("button",buttonLabel,"primary");save.type="submit";actions.append(close,save);form.append(actions);d.addEventListener("cancel",e=>{if(save.disabled)e.preventDefault();});d.showModal();
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(save.disabled||!form.reportValidity())return;
    let body;try{body=payload();}catch(e){msg.textContent=e.message;return;}
    if(!window.confirm("¿Registrar este movimiento SIMULADO? No se procesará dinero real."))return;
    save.disabled=close.disabled=true;msg.textContent="Guardando...";
    try{await request({action:"admin_finance",...body});d.close();await load();$("status").textContent="Movimiento simulado registrado correctamente.";}
    catch(e){financeError(e,msg);}finally{save.disabled=close.disabled=false;}
  });
}
function openFinanceEditor(kind,r){
  const isPayment=kind==="pago",dialog=financeDialog(isPayment?"Registrar pago simulado":"Registrar reembolso simulado","Solo para pruebas. El sistema no enviará dinero ni datos a una pasarela.");
  if(!dialog)return;
  const {input,select}=dialog;
  const target=input(isPayment?"ID de reserva de prueba (B-)":"ID del pago aprobado","text",isPayment?r?.codigo:r?.id);if(r)target.readOnly=true;
  const amount=input("Importe · COP","number",isPayment?(r?Math.min(Number(r.saldo),r.estado==="retenida"&&r.importe_anticipo!=null?Number(r.importe_anticipo):Number(r.saldo)):null):r?.disponible_reembolso);amount.min="0.01";amount.step="0.01";amount.max=String((isPayment?r?.saldo:r?.disponible_reembolso)??1000000000);
  const method=select("Método simulado",financeMethods.map(x=>[x,x]),r?.metodo||"Transferencia");
  const states=isPayment?["aprobado","pendiente","rechazado","vencido"]:["pendiente","completado","rechazado"];
  const state=select("Estado",states.map(s=>[s,financeState[s]]),isPayment?"aprobado":"pendiente");
  const reference=input("Referencia externa (opcional)","text","",false);reference.maxLength=120;
  const reason=isPayment?null:input("Motivo de devolución","text","");if(reason)reason.maxLength=500;
  const id=crypto.randomUUID();
  financeSubmit(dialog,isPayment?"Registrar pago":"Registrar reembolso",()=>{
    if(isPayment){const match=target.value.trim().match(/^B-([1-9]\d*)$/i);if(!match)throw Error("Introduce una reserva de prueba con ID B- seguido de su número.");return {operacion:"crear_pago",id,reserva_id:Number(match[1]),importe:amount.valueAsNumber,metodo:method.value,estado:state.value,referencia:reference.value.trim()};}
    const pid=target.value.trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pid))throw Error("Introduce el ID completo de un pago aprobado.");return {operacion:"crear_reembolso",id,pago_id:pid,importe:amount.valueAsNumber,metodo:method.value,estado:state.value,referencia:reference.value.trim(),motivo:reason.value.trim()};
  });
}
function openFinanceResolve(kind,r){
  const d=financeDialog("Resolver "+kind+" pendiente","Movimiento simulado de "+financeMoney(r.importe)+" · Reserva "+r.codigo+".");if(!d)return;
  const state=d.select("Resultado", (kind==="pago"?["aprobado","rechazado","vencido"]:["completado","rechazado"]).map(s=>[s,financeState[s]]),kind==="pago"?"aprobado":"completado");
  financeSubmit(d,"Confirmar resultado",()=>({operacion:kind==="pago"?"resolver_pago":"resolver_reembolso",id:r.id,estado:state.value}));
}
function openFinanceDetails(kind,r){
  const d=financeDialog(kind==="pago"?"Detalle de pago":"Detalle de reembolso","Registro simulado · No representa dinero real.");if(!d)return;
  for(const [label,value] of [["ID",r.id],["Reserva",r.codigo],["Importe",financeMoney(r.importe)],["Método",r.metodo],["Estado",financeState[r.estado]],["Cliente",r.cliente],["Alojamiento",r.alojamiento_id?accommodationBadge(r.alojamiento_id):null],["Referencia",r.referencia],["Fecha de registro",financeDate(r.creado_en)],["Pago asociado",r.pago_id],["Motivo",r.motivo],["Fecha efectiva",financeDate(r.pagado_en||r.devuelto_en)],["Vencimiento",r.vence_el?dateDisplay(r.vence_el):null]]){if(value==null)continue;const cell=el("div",null,"finance-detail-field");const strong=el("strong");if(value instanceof Node)strong.append(value);else strong.textContent=String(value);cell.append(el("small",label,"muted"),strong);d.fields.append(cell);}
  d.form.append(financeButton("Cerrar",()=>d.d.close(),"primary"));d.d.showModal();
}
function defaultFilters(){return {buscar:"",mes:"",estado:"",alojamiento:"",pagina:1};}
let listFilters={reservas:defaultFilters(),clientes:defaultFilters()};
let listGeneration=0;
function dateDisplay(v){if(!v)return "—";const parts=String(v).slice(0,10).split("-");return parts.length===3?parts.reverse().join("/"):v;}
function renderAdminList(v,type){
  const add=el("button",type==="clientes"?"+ Agregar cliente":"+ Agregar reserva","primary");add.type="button";add.addEventListener("click",()=>type==="clientes"?openClientEditor(null,()=>load()):openBookingEditor(null,()=>load()));const bar=el("div",null,"list-create");bar.append(add,financeButton("Exportar resultados",()=>openFilteredExport(type)));v.append(bar);
  const f=listFilters[type],form=el("form",null,"list-filters"),search=el("input"),controls=el("div",null,"filter-actions");
  function field(label,control){const l=el("label",label);l.append(control);form.append(l);return control;}
  function select(label,choices,value){const s=el("select");for(const [id,title] of choices){const o=el("option",title);o.value=id;s.append(o);}s.value=value;return field(label,s);}
  search.type="search";search.maxLength=120;search.value=f.buscar;search.placeholder=type==="reservas"?"ID, referencia, nombre, teléfono o correo":"ID, nombre, teléfono o correo";search.autocomplete="off";field("Buscar",search);
  let month=null,state=null,acc=null;
  if(type==="reservas"){
    month=el("input");month.type="month";month.placeholder="AAAA-MM";month.pattern="20[0-9]{2}-(0[1-9]|1[0-2])";month.min="2000-01";month.max="2099-12";month.value=f.mes;field("Mes de estancia",month);
    state=select("Estado",[["","Todos"],["pendiente","Pendiente"],["confirmada","Confirmada"],["retenida","Retención activa"],["vencida","Vencida"],["cancelada","Cancelada"]],f.estado);
    acc=select("Alojamiento",[["","Todos"],...data.alojamientos.rows.map(x=>[String(x.id),x.nombre])],f.alojamiento);
  }
  const apply=el("button","Buscar","primary"),clear=el("button","Limpiar filtros");apply.type="submit";clear.type="button";controls.append(apply,clear);form.append(controls);v.append(form);
  if(type==="reservas")v.append(el("p","El filtro mensual incluye todas las estancias con al menos una noche dentro del mes. Las cancelaciones conservan el registro; no generan reembolsos automáticamente.","muted"));
  else v.append(el("p","La fecha de nacimiento está restringida al administrador. Los registros anteriores sin fecha aparecerán como —.","muted"));
  const area=el("div"),status=el("p",null,"muted");status.setAttribute("role","status");v.append(status,area);
  function readFilters(){return {buscar:search.value.trim(),mes:month?.value||"",estado:state?.value||"",alojamiento:acc?.value||"",pagina:1};}
  form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity())return;listFilters[type]=readFilters();loadPage();});
  clear.addEventListener("click",()=>{listFilters[type]=defaultFilters();render();});
  async function loadPage(){
    const filters={...listFilters[type]},current=++listGeneration,sessionGeneration=generation;
    status.textContent="Buscando registros...";area.replaceChildren();apply.disabled=true;
    try{
      const payload=await request({action:"admin_list",tipo:type,buscar:filters.buscar,mes:filters.mes||null,estado:filters.estado||null,alojamiento:filters.alojamiento?Number(filters.alojamiento):null,pagina:filters.pagina});
      if(current!==listGeneration||sessionGeneration!==generation||!area.isConnected)return;
      const total=payload.total,rows=payload.rows,pages=Math.max(1,Math.ceil(total/25));
      if(filters.pagina>pages){listFilters[type].pagina=pages;return loadPage();}
      status.textContent=(total===0?"0 resultados":"Mostrando "+((filters.pagina-1)*25+1)+"–"+Math.min(filters.pagina*25,total)+" de "+total+" resultados");
      const names=new Map(data.alojamientos.rows.map(x=>[x.id,x.nombre]));
      if(type==="clientes"){
        area.classList.add("client-list");
        table(area,["Client ID","Nombre completo","Fecha de nacimiento","Correo","Teléfono","Registro","Reservas","Acciones"],rows.map(x=>{const action=el("div",null,"row-action");clientActions(action,x,()=>load());return ["#"+(x.codigo||x.id),[x.nombre,x.apellido].filter(Boolean).join(" "),dateDisplay(x.fecha_de_nacimiento),x.email,x.telefono,dateDisplay(x.fecha_registro),Number.isSafeInteger(x.reservas_asociadas)?x.reservas_asociadas:"—",action];}));
      }else{
        area.classList.add("reservation-list");
        table(area,["Reserva / ref.","Cliente","Teléfono","Aloj.","Llegada","Salida","Huésp.","Total","Estado","Acciones"],rows.map(x=>{
          const ref=el("div",null,"ref-cell compact-ref");ref.append(el("strong","#"+(x.codigo||x.id)));
          if(x.referencia){const copy=el("button","Copiar ref.","small-action");copy.type="button";copy.title="Copiar referencia completa";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(x.referencia);copy.textContent="Copiada";}catch{openReservationDetails(x);}});ref.append(copy);}
          const action=el("div",null,"row-action"),stateCell=el("div",null,"reservation-state");const state=reservationState(x);stateCell.append(el("span",reservationStateLabel(state),"state-tag state-"+(["pendiente","confirmada","retenida","vencida","cancelada"].includes(state)?state:"other")));
          if(x.cancelada_en)stateCell.append(el("small",dateDisplay(x.cancelada_en),"muted"));
          bookingActions(action,x,()=>load());
          return [ref,[x.nombre,x.apellido].filter(Boolean).join(" ")||"—",x.telefono,accommodationBadge(x.alojamiento_id),dateDisplay(x.fecha_entrada),dateDisplay(x.fecha_salida),x.huespedes,money(x.precio_total),stateCell,action];
        }));
      }
      const pager=el("div",null,"list-pager"),prev=el("button","← Anterior"),next=el("button","Siguiente →");prev.type=next.type="button";prev.disabled=filters.pagina<=1;next.disabled=filters.pagina>=pages;
      prev.addEventListener("click",()=>{listFilters[type].pagina=filters.pagina-1;loadPage();});
      next.addEventListener("click",()=>{listFilters[type].pagina=filters.pagina+1;loadPage();});
      pager.append(prev,el("span","Página "+filters.pagina+" de "+pages,"muted"),next);area.append(pager);
    }catch(e){if(current!==listGeneration||!area.isConnected)return;if(e.status===401){loggedOut();$("status").textContent=e.message;}else status.textContent=e.message;}
    finally{if(current===listGeneration)apply.disabled=false;}
  }
  loadPage();
}

const calNow=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
const calParts=Object.fromEntries(calNow.map(x=>[x.type,x.value]));
let calMonth=calParts.year+"-"+calParts.month,calSelected=calMonth+"-"+calParts.day,calFilter="all",calGeneration=0;

function renderSpecialRates(v,a){
  const section=el("section",null,"special-rates"),header=el("div",null,"special-rates-header"),add=el("button","+ Agregar tarifa especial","primary");
  add.type="button";add.addEventListener("click",()=>openSpecialRate(null));header.append(el("h2","Tarifas especiales"),add);
  section.append(header,el("p","Estas tarifas prevalecen durante las noches seleccionadas. Al finalizar se aplican los precios habituales. Las reservas existentes conservan su importe.","muted"));
  const rates=data.tarifas_especiales;
  if(!Array.isArray(rates)){section.append(el("p","No se pudieron cargar las tarifas especiales.","muted"));v.append(section);return;}
  table(section,["Nombre","Alojamiento","Desde","Hasta (incl.)","COP / noche","Acciones"],rates.map(r=>{
    const action=el("div",null,"row-action"),edit=iconButton("edit","Editar","edit-action");
    edit.addEventListener("click",()=>openSpecialRate(r));action.append(edit);
    return [r.nombre,accommodationBadge(r.alojamiento_id),dateDisplay(r.fecha_inicio),dateDisplay(r.fecha_fin),money(r.precio_noche),action];
  }));
  v.append(section);
}
function openSpecialRate(r){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog"),form=el("form",null,"booking-form"),fields=el("div",null,"booking-fields"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");
  function field(label,control){const l=el("label",label);l.append(control);fields.append(l);return control;}
  function input(label,type,value){const i=el("input");i.type=type;i.value=value??"";i.required=true;return field(label,i);}
  const acc=el("select");for(const a of data.alojamientos.rows){const o=el("option",a.nombre);o.value=String(a.id);acc.append(o);}acc.value=String(r?.alojamiento_id||1);field("Alojamiento",acc);
  const name=input("Nombre de la tarifa","text",r?.nombre);name.maxLength=100;name.placeholder="Ej. Semana Santa";
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const start=input("Desde (incluido)","date",r?.fecha_inicio>=today?r.fecha_inicio:today),end=input("Hasta (incluido)","date",r?.fecha_fin||today);start.min=end.min=today;
  const price=input("Precio por noche · COP","number",r?.precio_noche);price.min="1";price.max="1000000000";price.step="1";
  const actions=el("div",null,"booking-actions"),close=el("button","Cerrar"),save=el("button","Guardar tarifa especial","primary");close.type="button";save.type="submit";close.addEventListener("click",()=>d.close());actions.append(close,save);
  form.append(el("h2",r?"Editar tarifa especial":"Agregar tarifa especial"),el("p","La fecha final también recibe la tarifa especial. Los importes de reservas anteriores no cambian.","muted"),fields,msg,actions);
  const id=r?.id||crypto.randomUUID();let busy=false,remove=null;
  function setBusy(v){busy=v;save.disabled=close.disabled=v;if(remove)remove.disabled=v;}
  async function submit(payload,success){
    setBusy(true);msg.textContent="Guardando...";
    try{await request({action:"admin_special_rate",id,...payload});d.close();await load();$("status").textContent=success;}
    catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{setBusy(false);}
  }
  if(r){const danger=el("div",null,"client-delete-section");remove=iconButton("trash","Eliminar tarifa especial","danger-action");remove.addEventListener("click",()=>{if(!busy&&window.confirm("¿Eliminar esta tarifa especial? Las futuras reservas volverán a la tarifa habitual."))submit({operacion:"eliminar",version:r.version},"Tarifa eliminada.");});danger.append(el("p","Al eliminarla se recuperan los precios habituales para futuras reservas.","muted"),remove);form.append(danger);}
  d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());d.addEventListener("cancel",e=>{if(busy)e.preventDefault();});d.showModal();
  form.addEventListener("submit",e=>{e.preventDefault();if(busy||!form.reportValidity())return;if(end.value<start.value){msg.textContent="La fecha final debe ser igual o posterior al inicio.";return;}if(!window.confirm("¿Guardar esta tarifa para futuras reservas?"))return;submit({operacion:r?"editar":"crear",version:r?.version,alojamiento:Number(acc.value),nombre:name.value.trim(),inicio:start.value,fin:end.value,precio:price.valueAsNumber},"Tarifa especial guardada.");});
}
const accommodationPalette=[["Verdes",[["Bosque","#193a2c"],["Helecho","#34634b"],["Musgo","#527c58"],["Salvia","#78936b"],["Oliva","#a9bd7a"],["Liquen","#c4cfa7"]]],["Grises",[["Pizarra","#46524d"],["Piedra","#68736e"],["Ceniza","#8c9690"],["Niebla","#a5a9a0"],["Guijarro","#bfc5bf"],["Perla","#d0d4cf"]]],["Cafés",[["Nogal","#634a36"],["Corteza","#85664a"],["Tierra","#a38464"],["Arena dorada","#b69a62"],["Arcilla clara","#c1a58b"],["Lino","#d8c6ae"]]]];
const validAccommodationColors=new Set(accommodationPalette.flatMap(g=>g[1].map(x=>x[1])));
function accommodationColor(id){const item=data?.alojamientos?.rows.find(x=>x.id===Number(id));return validAccommodationColors.has(item?.color_admin)?item.color_admin:Number(id)===2?"#a9bd7a":"#34634b";}
function accommodationInk(hex){const channels=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));const luminance=.2126*channels[0]+.7152*channels[1]+.0722*channels[2];return (luminance+.05)/.05>=4.5?"#000000":"#ffffff";}
function accommodationBadge(id,label){const item=data?.alojamientos?.rows.find(x=>x.id===Number(id));if(!item)return el("span",label??"—");const color=accommodationColor(id),chip=el("span",label??item.nombre,"accommodation-badge");chip.style.setProperty("--acc-color",color);chip.style.setProperty("--acc-ink",accommodationInk(color));return chip;}
function paintAccommodationBar(bar,id,state){const color=accommodationColor(id);bar.style.setProperty("--acc-color",color);bar.style.setProperty("--acc-ink",accommodationInk(color));bar.classList.add("accommodation-calendar");if(state==="confirmada")bar.classList.add("accommodation-calendar-confirmed");else bar.classList.add("accommodation-calendar-state");return bar;}
function accommodationPicker(item){
 const picker=el("span",null,"accommodation-picker"),trigger=el("button",null,"accommodation-color-trigger"),panel=el("div",null,"accommodation-palette"),message=el("span",null,"accommodation-color-message");message.setAttribute("role","status");trigger.type="button";trigger.setAttribute("aria-label","Cambiar color de "+item.nombre);trigger.setAttribute("aria-expanded","false");trigger.title="Cambiar color";panel.hidden=true;
 const setColor=()=>{const color=accommodationColor(item.id);trigger.style.background=color;trigger.style.setProperty("--acc-ink",accommodationInk(color));trigger.setAttribute("aria-label","Cambiar color de "+item.nombre+" ("+color+")");panel.querySelectorAll("button[data-color]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.color===color)));};
 const close=()=>{panel.hidden=true;trigger.setAttribute("aria-expanded","false");};
 const open=()=>{document.querySelectorAll(".accommodation-palette:not([hidden])").forEach(p=>{p.hidden=true;p.parentElement.querySelector(".accommodation-color-trigger")?.setAttribute("aria-expanded","false");});panel.hidden=false;trigger.setAttribute("aria-expanded","true");panel.querySelector('button[aria-pressed="true"]')?.focus();};
 trigger.addEventListener("click",()=>panel.hidden?open():close());picker.addEventListener("keydown",e=>{if(e.key==="Escape"){close();trigger.focus();}});
 picker.addEventListener("focusout",e=>{if(!picker.contains(e.relatedTarget))close();});
 panel.append(el("strong","Color del alojamiento"));
 for(const [group,entries] of accommodationPalette){
   const section=el("div",null,"accommodation-color-group"),swatches=el("div",null,"accommodation-swatches");section.append(el("p",group,"muted"),swatches);
   for(const [name,color] of entries){const b=el("button",null,"accommodation-swatch");b.type="button";b.dataset.color=color;b.style.background=color;b.style.setProperty("--acc-ink",accommodationInk(color));b.title=name+" · "+color;b.setAttribute("aria-label",name+" "+color);b.setAttribute("aria-pressed","false");
     b.addEventListener("click",async()=>{
       if(trigger.disabled)return;const expected=accommodationColor(item.id);if(color===expected){close();trigger.focus();return;}
       if(data.alojamientos.rows.some(x=>x.id!==item.id&&accommodationColor(x.id)===color)){message.textContent="Este color ya identifica otro alojamiento. Elige otro tono.";return;}
       const sessionGeneration=generation;trigger.disabled=true;panel.querySelectorAll("button").forEach(x=>x.disabled=true);message.textContent="Guardando...";
       try{const response=await request({action:"save_accommodation_color",id:item.id,color,expected});if(sessionGeneration!==generation||!data)return;const current=data.alojamientos.rows.find(x=>x.id===item.id);Object.assign(current,response.alojamiento);Object.assign(item,response.alojamiento);setColor();message.textContent="Color guardado.";close();trigger.disabled=false;trigger.focus();if(tab!=="alojamientos")render();}
       catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else message.textContent=e.message;}
       finally{trigger.disabled=false;panel.querySelectorAll("button").forEach(x=>x.disabled=false);}
     });swatches.append(b);
   }panel.append(section);
 }
 panel.append(el("p","El color se aplica al panel y los gráficos.","muted"));picker.append(trigger,panel,message);setColor();return picker;
}
function renderRates(v,a){
  v.append(financeButton("Exportar alojamientos y tarifas",()=>openDatasetExport(["alojamientos","tarifas_especiales"])));
  v.append(el("p","Las tarifas se guardan en la base de datos compartida. Los cambios afectan el catálogo de reservas, incluso en Production. Las reservas existentes conservan sus importes.","notice"));
  for(const item of a.rows){
    const card=el("form",null,"rate-card"),heading=el("h2",item.nombre);heading.classList.add("accommodation-heading");heading.append(accommodationPicker(item));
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
  renderSpecialRates(v,a);
}
function iso(d){return d.toISOString().slice(0,10);}
function shiftMonth(n){const [y,m]=calMonth.split("-").map(Number),d=new Date(Date.UTC(y,m-1+n,1));if(d.getUTCFullYear()<2000||d.getUTCFullYear()>2099)return;calMonth=iso(d).slice(0,7);calSelected=calMonth+"-01";render();}
function reservationState(r){if(r.estado==="retenida"&&(!r.retencion_hasta||Date.parse(r.retencion_hasta)<=Date.now()))return "vencida";return r.estado||"sin estado";}

function iconButton(kind,label,cls){
  const b=el("button",null,cls);b.type="button";
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("width","17");svg.setAttribute("height","17");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.setAttribute("aria-hidden","true");
  const paths=kind==="detail"?["M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z","M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"]:kind==="cancel"?["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18","M9 9l6 6m0-6-6 6"]:kind==="trash"?["M4 7h16","M9 7V4h6v3","M6 7l1 14h10l1-14","M10 10v7m4-7v7"]:["M5 5h14v16H5z","M8 3v4m8-4v4M5 10h14","M9 15h6m-6 3h4"];
  for(const d of paths){const p=document.createElementNS("http://www.w3.org/2000/svg","path");p.setAttribute("d",d);svg.append(p);}const actionLabel=el("span",label,"action-label");b.title=label;b.setAttribute("aria-label",label);b.append(svg,actionLabel);return b;
}


function clientActions(parent,r,refresh){
  const edit=iconButton("edit","Editar","edit-action");
  edit.addEventListener("click",()=>openClientEditor(r,refresh));
  parent.append(edit);
}
function openClientEditor(r,refresh){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog"),form=el("form",null,"booking-form"),fields=el("div",null,"booking-fields"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");
  function field(label,type,value,attrs={}){
    const l=el("label",label),i=el("input");i.type=type;i.value=value??"";i.required=true;
    for(const [k,v] of Object.entries(attrs))i.setAttribute(k,String(v));l.append(i);fields.append(l);return i;
  }
  const nombre=field("Nombre","text",r?.nombre,{maxlength:100,autocomplete:"given-name"}),apellido=field("Apellido","text",r?.apellido,{maxlength:100,autocomplete:"family-name"});
  const dob=field("Fecha de nacimiento","date",r?.fecha_de_nacimiento,{autocomplete:"bday"}),tel=field("Teléfono internacional","tel",r?.telefono,{placeholder:"+573001234567",maxlength:24}),email=field("Correo electrónico","email",r?.email,{maxlength:150});
  const actions=el("div",null,"booking-actions"),close=el("button","Cerrar"),save=el("button",r?"Guardar cambios":"Crear cliente","primary");close.type="button";save.type="submit";close.addEventListener("click",()=>d.close());actions.append(close,save);
  form.append(el("h2",r?"Editar cliente #"+(r.codigo||r.id):"Agregar cliente"),el("p",r?"Las correcciones se reflejarán en las reservas de este cliente.":"Registra al cliente sin necesidad de crear una reserva.","muted"),fields,msg,actions);
  let busy=false,remove=null;
  const linked=!!r&&r.reservas_asociadas!==0;
  function setBusy(value){busy=value;save.disabled=close.disabled=value;if(remove)remove.disabled=value||linked;}
  if(r){
    const danger=el("div",null,"client-delete-section"),hint=el("p",null,"purge-hint"),feedback=el("p",null,"purge-message");feedback.setAttribute("role","status");
    remove=iconButton("trash","Eliminar permanentemente","danger-action");
    remove.disabled=linked;
    hint.textContent=linked?(Number.isSafeInteger(r.reservas_asociadas)?"Este cliente tiene "+r.reservas_asociadas+" reserva"+(r.reservas_asociadas===1?" asociada":"s asociadas")+". No se puede eliminar mientras conserve ese historial.":"No se pudo verificar el historial de reservas. Actualiza el panel."):"Elimina únicamente perfiles creados por error o capacitación. Esta operación no se puede deshacer.";
    remove.addEventListener("click",async()=>{
      if(busy||linked)return;
      const code=r.codigo||r.id,phrase="ELIMINAR "+code;
      const typed=window.prompt("Se eliminará definitivamente al cliente #"+code+".\n\nEscribe "+phrase+" para confirmar.");
      if(typed===null)return;
      if(typed.trim()!==phrase){feedback.textContent="Confirmación incorrecta. No se eliminó el cliente.";return;}
      setBusy(true);feedback.textContent="Eliminando…";
      try{
        await request({action:"admin_client",operacion:"eliminar",origen:r.origen,id:r.id});
        d.close();await refresh();$("status").textContent="Cliente eliminado correctamente.";
      }catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else feedback.textContent=e.message;}
      finally{setBusy(false);}
    });
    danger.append(hint,feedback,remove);form.append(danger);
  }
  d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());d.addEventListener("cancel",e=>{if(busy)e.preventDefault();});d.showModal();
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!form.reportValidity()||save.disabled)return;
    const phone=tel.value.replace(/[\s().-]/g,"");if(!/^\+[1-9]\d{7,14}$/.test(phone)){msg.textContent="Incluye el indicativo internacional, por ejemplo +57.";return;}
    setBusy(true);msg.textContent="Guardando...";
    try{
      await request({action:"admin_client",operacion:r?"editar":"crear",origen:r?.origen??"prueba",id:r?.id??null,nombre:nombre.value.trim(),apellido:apellido.value.trim(),dob:dob.value,email:email.value.trim(),telefono:phone,nombre_anterior:r?.nombre??null,apellido_anterior:r?.apellido??null,email_anterior:r?.email??null,telefono_anterior:r?.telefono??null,dob_anterior:r?.fecha_de_nacimiento??null});
      d.close();await refresh();$("status").textContent=r?"Cliente actualizado.":"Cliente creado correctamente.";
    }catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{setBusy(false);}
  });
}


function reservationStateLabel(state){return ({pendiente:"Pendiente",confirmada:"Confirmada",retenida:"Retención activa",vencida:"Vencida",cancelada:"Cancelada"})[state]||state||"—";}
function openReservationDetails(r){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog reservation-details-dialog"),section=el("section",null,"booking-form"),grid=el("dl",null,"detail-grid");
  const accommodation=data?.alojamientos?.rows.find(x=>x.id===r.alojamiento_id);
  function item(label,value){const cell=el("div");const dd=el("dd");if(value instanceof Node)dd.append(value);else dd.textContent=value==null||value===""?"—":String(value);cell.append(el("dt",label),dd);grid.append(cell);}
  section.append(el("h2","Reserva #"+(r.codigo||r.id)),el("p",reservationStateLabel(reservationState(r)),"muted"));
  item("Cliente",[r.nombre,r.apellido].filter(Boolean).join(" "));
  item("Alojamiento",accommodationBadge(r.alojamiento_id));
  item("Fecha de nacimiento",dateDisplay(r.fecha_de_nacimiento));
  item("Teléfono",r.telefono);item("Correo electrónico",r.email);
  item("Llegada",dateDisplay(r.fecha_entrada));item("Salida",dateDisplay(r.fecha_salida));item("Huéspedes",r.huespedes);
  item("Importe de la reserva",money(r.precio_total));item("Referencia",r.referencia);
  if(r.retencion_hasta){const date=new Date(r.retencion_hasta);if(Number.isFinite(date.getTime()))item("Vencimiento de retención (Colombia)",new Intl.DateTimeFormat("es-CO",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Bogota"}).format(date));}
  if(r.cancelada_en)item("Fecha de cancelación",financeDate(r.cancelada_en));
  if(r.motivo_cancelacion)item("Motivo de cancelación",r.motivo_cancelacion);
  section.append(grid);
  if(r.origen==="prueba"){const history=el("div",null,"reschedule-history");section.append(history);request({action:"admin_reschedule",operacion:"historial",reserva_id:r.id}).then(result=>{if(!history.isConnected||!result.historial?.length)return;history.append(el("h2","Historial de reagendamientos"));for(const item of result.historial){history.append(el("p",financeDate(item.creado_en)+" · "+dateDisplay(item.entrada_anterior)+" – "+dateDisplay(item.salida_anterior)+" → "+dateDisplay(item.entrada_nueva)+" – "+dateDisplay(item.salida_nueva)+" · "+financeMoney(item.precio_anterior)+" → "+financeMoney(item.precio_nuevo)+" · "+item.motivo,"muted"));}}).catch(()=>{});}
  const close=el("button","Cerrar","primary");close.type="button";close.addEventListener("click",()=>d.close());
  const actions=el("div",null,"detail-footer"),danger=iconButton("trash","Eliminar permanentemente","danger-action");
  const hint=el("p",null,"purge-hint"),msg=el("p",null,"purge-message");msg.setAttribute("role","status");
  const code=r.codigo||((r.origen==="real"?"A-":"B-")+r.id),state=reservationState(r);
  const allowed=["real","prueba"].includes(r.origen);
  danger.disabled=!allowed;hint.textContent="Solo para registros creados por error o capacitación. No es una cancelación comercial. Se eliminará la reserva y quedará excluida de los informes; el cliente se conservará. Si existen movimientos financieros, la eliminación estará protegida.";
  danger.addEventListener("click",async()=>{
    if(!allowed||danger.disabled)return;
    const phrase="ELIMINAR "+code;
    const typed=window.prompt("Esta operación es permanente y no genera reembolsos. Utilízala únicamente para registros incorrectos o de capacitación.\n\nEscribe "+phrase+" para confirmar.");
    if(typed===null)return;
    if(typed.trim()!==phrase){msg.textContent="Confirmación incorrecta. No se eliminó la reserva.";return;}
    danger.disabled=close.disabled=true;msg.textContent="Eliminando…";
    try{
      await request({action:"admin_purge_booking",origen:r.origen,id:r.id,confirmacion:phrase,estado:r.estado_original||r.estado,entrada:r.fecha_entrada,salida:r.fecha_salida,referencia:r.referencia??null});
      d.close();await load();$("status").textContent="Reserva #"+code+" eliminada permanentemente.";
    }catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}
    finally{danger.disabled=!allowed;close.disabled=false;}
  });
  actions.append(danger,close);section.append(hint,msg,actions);
  d.append(section);document.body.append(d);d.addEventListener("close",()=>d.remove());d.addEventListener("cancel",e=>{if(close.disabled)e.preventDefault();});d.showModal();
}

function bookingActions(parent,r,refresh){
  const state=reservationState(r);
  const allowed=r.origen==="real"?state==="pendiente":["pendiente","retenida","confirmada"].includes(state);
  const detail=iconButton("detail","Ver detalle","detail-action");detail.addEventListener("click",()=>openReservationDetails(r));parent.append(detail);
  if(!allowed)return;
  const edit=iconButton("edit","Editar","edit-action"),remove=iconButton("cancel","Cancelar reserva","danger-action");
  edit.addEventListener("click",()=>openBookingEditor(r,refresh));
  remove.addEventListener("click",()=>openCancellation(r,refresh));parent.append(edit,remove);
}

const cancellationReasons={reagendamiento:"Modificación de fechas (Reagendamiento)",emergencia_medica:"Emergencia médica",motivos_economicos:"Motivos económicos",otros:"Otros",sin_clasificar:"Sin clasificar"};
function openCancellation(r,refresh){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog"),form=el("form",null,"booking-form"),label=el("label","Motivo de cancelación"),s=el("select"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");s.required=true;
  const empty=el("option","Selecciona un motivo");empty.value="";s.append(empty);
  for(const [id,title] of Object.entries(cancellationReasons)){if(id==="sin_clasificar")continue;const o=el("option",title);o.value=id;s.append(o);}label.append(s);
  const fields=el("div",null,"booking-fields"),noteLabel=el("label","Nota interna (opcional)"),note=el("textarea");note.maxLength=400;note.rows=3;note.placeholder="Evita incluir datos médicos o información sensible.";noteLabel.append(note);fields.append(label,noteLabel);
  const actions=el("div",null,"booking-actions"),close=el("button","Volver"),save=el("button","Confirmar cancelación","danger-action");close.type="button";save.type="submit";close.addEventListener("click",()=>d.close());actions.append(close,save);
  form.append(el("h2","Cancelar reserva #"+(r.codigo||r.id)),el("p","Se liberarán las fechas y se conservará el registro para análisis de cancelaciones. Se calculará la devolución que corresponda y se registrará como pendiente; no se enviará dinero automáticamente.","muted"),fields,msg,actions);
  d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());d.addEventListener("cancel",e=>{if(save.disabled)e.preventDefault();});d.showModal();
  form.addEventListener("submit",async e=>{e.preventDefault();if(save.disabled||!form.reportValidity())return;if(!window.confirm("¿Confirmar cancelación de la reserva?"))return;save.disabled=close.disabled=true;msg.textContent="Guardando...";try{const result=await request({action:"admin_cancel",modo:r.origen,id:r.id,estado:r.estado_original||r.estado,categoria:s.value,nota:note.value.trim()});d.close();await refresh();$("status").textContent="Reserva cancelada. "+(Number(result.penalidad)>0?"Penalidad: "+financeMoney(result.penalidad)+". ":"")+(Number(result.reembolso)>0?"Reembolso pendiente: "+financeMoney(result.reembolso):"");}catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{save.disabled=close.disabled=false;}});
}

function openReschedule(r,refresh){
 if(document.querySelector("dialog.booking-dialog"))return;
 const d=financeDialog("Reagendar reserva #"+r.codigo,"El ID y los pagos aprobados se conservan. Los nuevos importes y fechas se verifican en el servidor.");if(!d)return;
 const {form,fields,msg,input,select}=d;
 const entry=input("Nueva llegada","date",r.fecha_entrada),exit=input("Nueva salida","date",r.fecha_salida),reason=input("Motivo del cambio","text","");reason.maxLength=400;entry.min=exit.min=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const options=el("div",null,"reschedule-quote"),quoteBtn=financeButton("Consultar disponibilidad y tarifa",quote,"primary"),actions=el("div",null,"booking-actions"),close=financeButton("Volver",()=>{d.d.close();d.d.remove();openBookingEditor(r,refresh);}),save=el("button","Confirmar reagendamiento","primary");
 save.type="submit";save.disabled=true;actions.append(close,save);form.append(quoteBtn,options,actions);let q=null,seq=0,id=crypto.randomUUID(),mode,method,approve;
 function reset(){seq++;q=null;save.disabled=true;options.replaceChildren();msg.textContent="";}entry.addEventListener("change",reset);exit.addEventListener("change",reset);
 function row(label,value,dimWhenZero=false){const line=el("div",null,"reschedule-line");if(dimWhenZero&&value!=null&&Number(value)===0)line.classList.add("is-zero");line.append(el("span",label),el("strong",financeMoney(value)));options.append(line);}
 async function quote(){if(!entry.value||!exit.value||exit.value<=entry.value){msg.textContent="Introduce fechas válidas.";return;}const current=++seq;save.disabled=true;quoteBtn.disabled=true;options.replaceChildren();msg.textContent="Consultando...";try{
 const result=await request({action:"admin_reschedule",operacion:"cotizar",reserva_id:r.id,id,entrada:entry.value,salida:exit.value});if(current!==seq||!d.d.isConnected)return;q=result;msg.textContent="";
 row("Precio original",q.precio_anterior);row("Nuevo precio",q.total);row("Pagos netos conservados",q.pagado);row("Adicional mínimo para cubrir el 50 %",q.minimo_adicional,true);row("Excedente a reembolsar",q.reembolso,true);
 const payLabel=el("label","Pago adicional (simulado)"),s=el("select");for(const [v,t] of [["minimo","Completar anticipo mínimo"],["total","Pagar el saldo completo"]]){const o=el("option",t);o.value=v;s.append(o);}mode=s;payLabel.append(s);options.append(payLabel);
 const mlabel=el("label","Método simulado"),ms=el("select");for(const m of financeMethods){const o=el("option",m);o.value=m;ms.append(o);}method=ms;mlabel.append(ms);options.append(mlabel);
 const checkLabel=el("label",null,"reschedule-approval"),check=el("input");check.type="checkbox";approve=check;checkLabel.append(check,el("span","Simular aprobación del pago adicional"));options.append(checkLabel);
 const balance=el("p",null,"booking-estimate");options.append(balance);function calc(){const amount=Number(mode.value==="total"?q.saldo:q.minimo_adicional);balance.textContent="Pago adicional: "+financeMoney(amount)+" · Saldo en el sitio: "+financeMoney(Math.max(0,Number(q.saldo)-amount));checkLabel.hidden=mlabel.hidden=amount<=0;check.required=amount>0;save.disabled=amount>0&&!check.checked;}s.addEventListener("change",calc);check.addEventListener("change",calc);calc();if(Number(q.reembolso)>0)options.append(el("p","El excedente se registrará como reembolso pendiente con plazo de 10 días calendario.","notice"));
 }catch(e){if(current===seq)financeError(e,msg);}finally{quoteBtn.disabled=false;}}
 form.addEventListener("submit",async e=>{e.preventDefault();if(!q||save.disabled||!form.reportValidity())return;if(!window.confirm("¿Confirmar el cambio de fechas y los movimientos simulados indicados?"))return;save.disabled=close.disabled=quoteBtn.disabled=true;msg.textContent="Confirmando...";try{const result=await request({action:"admin_reschedule",operacion:"confirmar",reserva_id:r.id,id,entrada:entry.value,salida:exit.value,motivo:reason.value.trim(),pago:mode.value,metodo:method.value,simular_aprobado:approve.checked,precio_esperado:Number(q.total),pagado_esperado:Number(q.pagado),entrada_anterior:q.entrada_anterior,salida_anterior:q.salida_anterior});calMonth=entry.value.slice(0,7);calSelected=entry.value;d.d.close();await refresh();$("status").textContent="Reserva reagendada con el mismo ID. "+(Number(result.reembolso)>0?"Reembolso pendiente: "+financeMoney(result.reembolso):"");}catch(e){financeError(e,msg);save.disabled=false;}finally{close.disabled=quoteBtn.disabled=false;}});
 d.d.addEventListener("cancel",e=>{if(close.disabled)e.preventDefault();});d.d.showModal();
}
function openBookingEditor(r,refresh,calendarAdd=false){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog"),form=el("form",null,"booking-form"),fields=el("div",null,"booking-fields"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");
  const heading=el("h2",r?"Editar reserva #"+(r.codigo||r.id):"Agregar reserva");
  function field(label,type,value,attrs={}){
    const l=el("label",label),i=el("input");i.type=type;i.value=value??"";i.required=true;
    for(const [k,v] of Object.entries(attrs))i.setAttribute(k,String(v));l.append(i);fields.append(l);return i;
  }
  function selectField(label,values,selected){const l=el("label",label),s=el("select");for(const [v,t] of values){const o=el("option",t);o.value=String(v);s.append(o);}s.value=String(selected);l.append(s);fields.append(l);return s;}
  const nombre=field("Nombre","text",r?.nombre,{maxlength:100,autocomplete:"given-name"}),apellido=field("Apellido","text",r?.apellido,{maxlength:100,autocomplete:"family-name"});
  const dob=field("Fecha de nacimiento","date",r?.fecha_de_nacimiento,{autocomplete:"bday"});
  const tel=field("Teléfono internacional","tel",r?.telefono,{placeholder:"+573001234567",maxlength:20});
  const email=field("Correo electrónico","email",r?.email,{maxlength:150});
  const acc=selectField("Alojamiento",data.alojamientos.rows.map(x=>[x.id,x.nombre]),r?.alojamiento_id||(calFilter==="all"?1:Number(calFilter)));
  const selected=calSelected||calMonth+"-01",today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const arrival=r?.fecha_entrada||(selected>=today?selected:today);
  const nextDate=new Date(arrival+"T00:00:00Z");nextDate.setUTCDate(nextDate.getUTCDate()+1);
  const ent=field("Llegada","date",arrival),sal=field("Salida","date",r?.fecha_salida||iso(nextDate)),guests=field("Huéspedes","number",r?.huespedes||1,{min:1,step:1});
  const total=el("p",null,"booking-estimate");
  if(r){ent.readOnly=sal.readOnly=true;acc.disabled=true;}
  function estimate(){
    const a=data.alojamientos.rows.find(x=>x.id===Number(acc.value));if(!a)return;
    guests.max=String(a.capacidad);const start=new Date(ent.value+"T00:00:00Z"),end=new Date(sal.value+"T00:00:00Z"),n=(end-start)/86400000;
    if(!(n>=1&&n<=30)){total.textContent="Selecciona entre 1 y 30 noches.";return;}
    let v=0;if(r&&r.alojamiento_id===Number(acc.value)&&r.fecha_entrada===ent.value&&r.fecha_salida===sal.value&&r.precio_total!=null)v=Number(r.precio_total);
    else for(let i=0;i<n;i++){const day=(start.getUTCDay()+i)%7,date=iso(new Date(start.getTime()+i*86400000));const rate=data.tarifas_especiales.find(t=>t.alojamiento_id===a.id&&t.fecha_inicio<=date&&date<=t.fecha_fin);v+=Number(rate?rate.precio_noche:[0,5,6].includes(day)?a.precio_noche:a.precio_noche_entre_semana??a.precio_noche);}
    total.textContent=n+" noche"+(n!==1?"s":"")+" · Total estimado: "+money(v);
  }
  [acc,ent,sal].forEach(i=>i.addEventListener("change",estimate));estimate();
  const buttons=el("div",null,"booking-actions"),close=el("button","Cerrar"),save=el("button",r?"Guardar cambios":"Crear reserva","primary");close.type="button";save.type="submit";close.addEventListener("click",()=>d.close());buttons.append(close,save);
  form.append(heading,el("p",r?"Las correcciones de datos personales se aplican al perfil del cliente y sus reservas. Para cambiar fechas, utiliza Reagendar.":"Reserva manual confirmada administrativamente; no implica que se haya recibido un pago.","muted"),fields,total,msg,buttons);
  if(r){const line=el("div",null,"reschedule-entry"),b=financeButton("Reagendar",()=>{d.close();d.remove();openReschedule(r,refresh);},"primary"),hint=el("p",null,"muted");const hours=r.version_politicas==="reserva-preview-2026-12-01"?72:24;const expired=Date.now()>Date.parse(r.fecha_entrada+"T15:00:00-05:00")-hours*3600000;b.disabled=expired||r.origen!=="prueba"||reservationState(r)!=="confirmada";hint.textContent=expired?"No es posible reagendar debido al tiempo límite de "+hours+" horas antes de la entrada.":b.disabled?"Reagendamiento disponible para reservas de prueba confirmadas.":"Cambiar fechas sin duplicar la reserva ni los pagos. Límite: "+hours+" horas antes de la entrada.";line.append(b,hint);form.insertBefore(line,total);}
  if(calendarAdd&&!r){const selector=calendarTypeSelector("reserva",()=>{d.close();d.remove();openBlockEditor(refresh);});form.insertBefore(selector,fields);heading.textContent="Agregar al calendario";}
  d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());d.showModal();
  const solicitud=crypto.randomUUID();
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(!form.reportValidity()||save.disabled)return;
    const phone=tel.value.replace(/[\s().-]/g,"");
    if(!/^\+[1-9]\d{7,14}$/.test(phone)){msg.textContent="Incluye el indicativo internacional, por ejemplo +57.";return;}
    if(sal.value<=ent.value){msg.textContent="La salida debe ser posterior a la llegada.";return;}
    save.disabled=true;close.disabled=true;msg.textContent="Guardando...";
    try{
      await request({action:"admin_save_booking",id:r?.id??null,origen:r?.origen??"prueba",solicitud,alojamiento:Number(acc.value),entrada:ent.value,salida:sal.value,huespedes:guests.valueAsNumber,nombre:nombre.value.trim(),apellido:apellido.value.trim(),email:email.value.trim(),telefono:phone,dob:dob.value,estado:r?.estado_original||r?.estado||null,entrada_anterior:r?.fecha_entrada||null,salida_anterior:r?.fecha_salida||null,alojamiento_anterior:r?.alojamiento_id||null});
      calMonth=ent.value.slice(0,7);calSelected=ent.value;d.close();await refresh();$("status").textContent=r?"Cambios guardados.":"Reserva creada correctamente.";
    }catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{save.disabled=close.disabled=false;}
  });
}


function calendarTypeSelector(value,onChange){
  const l=el("label","Tipo de registro","calendar-type"),s=el("select");
  for(const [id,label] of [["reserva","Reserva de cliente"],["bloqueo","Bloqueo de fechas"]]){const o=el("option",label);o.value=id;s.append(o);}s.value=value;s.addEventListener("change",()=>onChange(s.value));l.append(s);return l;
}
function openBlockEditor(refresh){
  if(document.querySelector("dialog.booking-dialog"))return;
  const d=el("dialog",null,"booking-dialog"),form=el("form",null,"booking-form"),fields=el("div",null,"booking-fields"),msg=el("p",null,"rate-status");msg.setAttribute("role","status");
  function field(label,control){const l=el("label",label);l.append(control);fields.append(l);return control;}
  function select(label,values,selected){const s=el("select");for(const [v,t] of values){const o=el("option",t);o.value=String(v);s.append(o);}s.value=String(selected);return field(label,s);}
  const acc=select("Alojamiento",data.alojamientos.rows.map(x=>[x.id,x.nombre]),calFilter==="all"?1:Number(calFilter));
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),first=calSelected>=today?calSelected:today;
  const next=new Date(first+"T00:00:00Z");next.setUTCDate(next.getUTCDate()+1);
  const ent=field("Desde (incluido)",el("input")),sal=field("Hasta (día disponible)",el("input"));
  ent.type=sal.type="date";ent.required=sal.required=true;ent.min=today;ent.value=first;sal.value=iso(next);
  const reason=select("Motivo",["Mantenimiento","Uso personal","Remodelación","Otro"].map(x=>[x,x]),"Mantenimiento");
  const notes=field("Observaciones (opcional)",el("textarea"));notes.maxLength=500;notes.rows=3;notes.placeholder="Información interna";
  const selector=calendarTypeSelector("bloqueo",()=>{d.close();d.remove();openBookingEditor(null,refresh,true);});
  const actions=el("div",null,"booking-actions"),close=el("button","Cerrar"),save=el("button","Bloquear fechas","primary");close.type="button";save.type="submit";close.addEventListener("click",()=>d.close());actions.append(close,save);
  form.append(el("h2","Agregar al calendario"),selector,el("p","No se creará una reserva, cliente ni importe. La fecha final vuelve a estar disponible.","muted"),fields,msg,actions);
  d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove());d.addEventListener("cancel",e=>{if(save.disabled)e.preventDefault();});d.showModal();
  const id=crypto.randomUUID();
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(save.disabled||!form.reportValidity())return;
    if(sal.value<=ent.value){msg.textContent="La fecha final debe ser posterior al inicio.";return;}
    save.disabled=close.disabled=true;selector.querySelector("select").disabled=true;msg.textContent="Guardando...";
    try{await request({action:"admin_block",operacion:"crear",id,alojamiento:Number(acc.value),inicio:ent.value,fin:sal.value,motivo:reason.value,observaciones:notes.value.trim()});calMonth=ent.value.slice(0,7);calSelected=ent.value;d.close();await refresh();$("status").textContent="Fechas bloqueadas correctamente.";}
    catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{save.disabled=close.disabled=false;selector.querySelector("select").disabled=false;}
  });
}

/* Calendar visual coordinates are independent of availability: nights remain [arrival, departure).
   An occupied stay is drawn from noon of arrival to noon of checkout, not a full checkout night. */
function calendarDayIndex(date){return Date.parse(date+"T00:00:00Z")/86400000;}
function calendarSpan(start,end,weekStart,weekEnd){
  const first=Math.max(start,weekStart),last=Math.min(end,weekEnd);
  if(last<=first)return null;
  return {left:(first-weekStart)/7*100,right:(weekEnd-last)/7*100,start:first===start,end:last===end};
}
function calendarTracks(reservations,blocks,accommodations){
  const items=[];let lane=0;
  for(const a of accommodations){
    const stays=reservations.filter(r=>Number(r.alojamiento_id)===Number(a.id)).map(r=>({kind:"stay",record:r,accommodation:a.id,start:calendarDayIndex(r.fecha_entrada)+.5,end:calendarDayIndex(r.fecha_salida)+.5})).sort((x,y)=>x.start-y.start||x.end-y.end||String(x.record.codigo||x.record.id).localeCompare(String(y.record.codigo||y.record.id)));
    const ends=[];
    for(const item of stays){let track=ends.findIndex(end=>end<=item.start);if(track<0)track=ends.length;ends[track]=item.end;items.push({...item,lane:lane+track});}
    lane+=Math.max(1,ends.length);
    const blocked=blocks.filter(b=>Number(b.alojamiento_id)===Number(a.id)).map(b=>({kind:"block",record:b,accommodation:a.id,start:calendarDayIndex(b.fecha_inicio),end:calendarDayIndex(b.fecha_fin)}));
    if(blocked.length){for(const item of blocked)items.push({...item,lane});lane++;}
  }
  return {items,lanes:Math.max(lane,1)};
}
function renderCalendarAdmin(v){
  const toolbar=el("div",null,"cal-toolbar");
  function selector(label,choices,value,change){const l=el("label",label),s=el("select");for(const [k,t] of choices){const o=el("option",t);o.value=k;s.append(o);}s.value=value;s.addEventListener("change",()=>change(s.value));l.append(s);toolbar.append(l);}
  selector("Alojamiento",[["all","Todos"],["1","Casa del Árbol"],["2","La Cabaña"]],calFilter,x=>{calFilter=x;render();});
  const nav=el("div",null,"cal-nav"),prev=el("button","←"),next=el("button","→"),today=el("button","Hoy");
  prev.type=next.type=today.type="button";prev.setAttribute("aria-label","Mes anterior");next.setAttribute("aria-label","Mes siguiente");
  prev.addEventListener("click",()=>shiftMonth(-1));next.addEventListener("click",()=>shiftMonth(1));today.addEventListener("click",()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));calMonth=p.year+"-"+p.month;calSelected=calMonth+"-"+p.day;render();});
  const [y,m]=calMonth.split("-").map(Number),first=new Date(Date.UTC(y,m-1,1));
  const title=el("h2",new Intl.DateTimeFormat("es-CO",{month:"long",year:"numeric",timeZone:"UTC"}).format(first));
  const add=el("button","+ Agregar al calendario","primary");add.type="button";add.addEventListener("click",()=>openBookingEditor(null,()=>load(),true));toolbar.append(add);
  nav.append(prev,title,next,today);v.append(toolbar,nav);
  const legend=el("div",null,"cal-legend");for(const item of data.alojamientos.rows)legend.append(paintAccommodationBar(el("span",item.nombre),item.id,"confirmada"));for(const [cls,label] of [["pending","Pendiente"],["held","Retención activa"],["blocked","Bloqueo administrativo"]])legend.append(el("span",label,cls));v.append(legend);
  const area=el("div",null,"cal-area"),details=el("div",null,"cal-details");v.append(area,details);area.textContent="Cargando calendario...";
  const current=++calGeneration;
  const query="?"+new URLSearchParams({action:"admin_calendar",mes:calMonth,alojamiento:calFilter});
  request(null,query).then(payload=>{
    if(current!==calGeneration||tab!=="calendario"||!area.isConnected)return;
    const all=payload.reservas,blocks=payload.bloqueos;
    if(!Array.isArray(all)||!Array.isArray(blocks))throw Error("Respuesta inválida del calendario.");
    const dayBlocks=date=>blocks.filter(b=>b.fecha_inicio<=date&&date<b.fecha_fin);
    const names=new Map(data.alojamientos.rows.map(r=>[r.id,r.nombre]));
    const nightRows=all.filter(r=>["confirmada","pendiente","retenida"].includes(reservationState(r)));
    const dayRows=d=>nightRows.filter(r=>r.fecha_entrada<=d&&d<=r.fecha_salida);
    const grid=el("div",null,"cal-grid");
    function showDate(date){
      calSelected=date;grid.querySelectorAll("button[data-date]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===date)));
      details.replaceChildren(el("h2",new Intl.DateTimeFormat("es-CO",{dateStyle:"full",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"))));
      const rows=all.filter(r=>(r.fecha_entrada<=date&&date<r.fecha_salida)||r.fecha_salida===date);
      const blocked=dayBlocks(date);
      if(!rows.length&&!blocked.length)details.append(el("p","Sin registros en esta fecha.","muted"));
      for(const r of rows){
        const line=el("article",null,"cal-detail-row"),state=reservationState(r);
        line.append(accommodationBadge(r.alojamiento_id),el("strong"," · #"+(r.codigo||r.id)),
          el("p",r.fecha_entrada+" → "+r.fecha_salida+" · "+r.huespedes+" huéspedes · "+money(r.precio_total)),
          el("span",(r.fecha_salida===date?"Check-out · ":r.fecha_entrada===date?"Check-in · ":"Estancia · ")+(state==="retenida"?"Retención activa":state),"muted"));
        line.append(el("p",[r.nombre,r.apellido].filter(Boolean).join(" ")||"—"),el("p",r.telefono||"—","muted"));
        if(state==="retenida")line.append(el("p","Vence: "+new Intl.DateTimeFormat("es-CO",{dateStyle:"short",timeStyle:"short",timeZone:"America/Bogota"}).format(new Date(r.retencion_hasta))+" (Colombia)","muted"));const actions=el("div",null,"booking-actions");bookingActions(actions,r,()=>load());line.append(actions);details.append(line);
      }
      for(const b of blocked){
        const line=el("article",null,"cal-detail-row block-detail"),actions=el("div",null,"booking-actions"),release=iconButton("trash","Liberar fechas","danger-action"),msg=el("p",null,"purge-message");msg.setAttribute("role","status");
        line.append(accommodationBadge(b.alojamiento_id),el("strong"," · Bloqueo administrativo"),el("p",dateDisplay(b.fecha_inicio)+" → "+dateDisplay(b.fecha_fin)+" (fin no incluido)"),el("p",b.motivo));
        if(b.observaciones)line.append(el("p",b.observaciones,"muted"));
        release.addEventListener("click",async()=>{
          if(!window.confirm("¿Liberar las fechas de este bloqueo? Volverán a estar disponibles si no hay otra restricción."))return;
          release.disabled=true;try{await request({action:"admin_block",operacion:"liberar",id:b.id});await load();$("status").textContent="Bloqueo liberado correctamente.";}
          catch(e){if(e.status===401){loggedOut();$("status").textContent=e.message;}else msg.textContent=e.message;}finally{release.disabled=false;}
        });
        actions.append(release);line.append(actions,msg);details.append(line);
      }
    }
    for(const d of ["L","M","X","J","V","S","D"])grid.append(el("span",d,"cal-week"));

    const offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(y,m,0)).getUTCDate();
    const monthStart=calendarDayIndex(calMonth+"-01"),monthEnd=monthStart+days;
    const accommodations=data.alojamientos.rows.filter(a=>calFilter==="all"||String(a.id)===calFilter);
    const layout=calendarTracks(nightRows,blocks,accommodations);
    for(let w=0;w<Math.ceil((offset+days)/7);w++){
      const weekStart=monthStart-offset+w*7,weekEnd=weekStart+7;
      const week=el("div",null,"cal-week-row");week.style.setProperty("--cal-lanes",layout.lanes);
      const dates=[];
      for(let col=0;col<7;col++){
        const dayIndex=weekStart+col;
        if(dayIndex<monthStart||dayIndex>=monthEnd){week.append(el("div",null,"cal-empty"));dates.push(null);continue;}
        const date=iso(new Date(dayIndex*86400000)),b=el("button",null,"cal-day"),rows=dayRows(date),blocked=dayBlocks(date);
        b.type="button";b.dataset.date=date;b.setAttribute("aria-pressed",String(calSelected===date));
        const descriptions=rows.map(r=>[r.nombre,r.apellido].filter(Boolean).join(" ")+" · #"+(r.codigo||r.id)+" · "+(r.fecha_entrada===date?"Check-in":r.fecha_salida===date?"Check-out":"Estancia")+" · "+(names.get(r.alojamiento_id)||"Alojamiento")).concat(blocked.map(x=>"Bloqueo · "+(names.get(x.alojamiento_id)||"Alojamiento")+" · "+x.motivo));
        b.setAttribute("aria-label",date+" · "+(rows.length+blocked.length)+" registros"+(descriptions.length?" · "+descriptions.join("; "):""));
        if(descriptions.length)b.title=descriptions.join("\n");
        b.append(el("strong",dayIndex-monthStart+1));
        b.addEventListener("click",()=>showDate(date));week.append(b);dates.push(date);
      }
      for(const item of layout.items){
        // Clip to both the displayed week and the displayed month, including partial first/last weeks.
        const clippedStart=Math.max(item.start,monthStart),clippedEnd=Math.min(item.end,monthEnd);
        const segment=calendarSpan(clippedStart,clippedEnd,weekStart,weekEnd);if(!segment)continue;
        const begins=segment.start&&clippedStart===item.start,ends=segment.end&&clippedEnd===item.end;
        const r=item.record,state=item.kind==="stay"?reservationState(r):"bloqueado";
        const name=item.kind==="stay"?[r.nombre,r.apellido].filter(Boolean).join(" "):"Bloqueo";
        const label=item.kind==="stay"?(name||"Reserva")+" · #"+(r.codigo||r.id):"Bloqueo · "+(names.get(item.accommodation)||"Alojamiento");
        const bar=el("span",label,"cal-booking-bar"+(begins?" is-start":"")+(ends?" is-end":"")+(state==="retenida"?" held":state==="pendiente"?" pending":state==="bloqueado"?" blocked":""));
        bar.style.setProperty("--cal-lane",item.lane);
        bar.style.left="calc("+segment.left+"% + "+(begins?2:0)+"px)";
        bar.style.right="calc("+segment.right+"% + "+(ends?2:0)+"px)";
        bar.title=label+" · "+(names.get(item.accommodation)||"Alojamiento")+" · "+(item.kind==="stay"?r.fecha_entrada+" → "+r.fecha_salida+" · "+reservationStateLabel(state):r.fecha_inicio+" → "+r.fecha_fin+" · "+r.motivo);
        // Keep day buttons as the keyboard-accessible controls; the bar also forwards mouse clicks to the day beneath it.
        bar.setAttribute("aria-hidden","true");paintAccommodationBar(bar,item.accommodation,state);
        bar.addEventListener("click",e=>{const bounds=week.getBoundingClientRect();const col=Math.max(0,Math.min(6,Math.floor((e.clientX-bounds.left)/bounds.width*7)));if(dates[col])showDate(dates[col]);});
        week.append(bar);
      }
      grid.append(week);
    }
    area.replaceChildren(grid);showDate(calSelected.startsWith(calMonth)?calSelected:calMonth+"-01");
  }).catch(e=>{if(current!==calGeneration||!area.isConnected)return;if(e.status===401){loggedOut();$("status").textContent=e.message;}else area.textContent=e.message;});
}
setInterval(()=>{if(data&&tab==="calendario"&&document.visibilityState==="visible"&&!document.querySelector("dialog[open]"))render();},60000);
load();

/* Dashboard: server aggregates; native accessible SVG charts, no external scripts. */
let dashFilters=null;
function dashDefaults(){const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());return {desde:today.slice(0,4)+"-01-01",hasta:today.slice(0,4)+"-12-31",origen:"prueba",alojamiento:"",grupo:"mes",fecha:"creacion",estado:"todas",comparar:"separados",caja:"cobrado",cancel:"circular"};}
const dashColors=["#34634b","#a9bd7a","#b69a62","#a66c64","#a5a9a0"];
function dashSvg(tag,attrs={},text){const n=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!=null)n.textContent=String(text);return n;}
function dashSum(rows,key){return rows.reduce((s,r)=>s+Number(r[key]||0),0);}
function dashPeriods(f){
 let d=new Date(f.desde+"T00:00:00Z"),end=new Date(f.hasta+"T00:00:00Z");
 if(f.grupo==="mes")d.setUTCDate(1);else if(f.grupo==="semana")d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 const out=[];while(d<=end){out.push(d.toISOString().slice(0,10));if(f.grupo==="mes")d.setUTCMonth(d.getUTCMonth()+1);else d.setUTCDate(d.getUTCDate()+(f.grupo==="semana"?7:1));}return out;
}
function dashPeriodLabel(p,group){return new Intl.DateTimeFormat("es-CO",group==="mes"?{month:"short",year:"2-digit",timeZone:"UTC"}:{day:"2-digit",month:"short",timeZone:"UTC"}).format(new Date(p+"T00:00:00Z"));}
function dashSeries(rows,key,f,periods){
 const accommodations=data.alojamientos.rows.filter(x=>!f.alojamiento||String(x.id)===f.alojamiento);
 if(f.comparar==="total"||accommodations.length===1)return [{name:accommodations.length===1?accommodations[0].nombre:"Total",color:accommodations.length===1?accommodationColor(accommodations[0].id):dashColors[0],values:periods.map(p=>dashSum(rows.filter(r=>r.periodo===p),key))}];
 return accommodations.map((a,i)=>({name:a.nombre,color:accommodationColor(a.id),values:periods.map(p=>dashSum(rows.filter(r=>r.periodo===p&&r.alojamiento_id===a.id),key))}));
}
function dashBar(parent,labels,series,format){
 const visible=new Set(series.map((_,i)=>i)),legend=el("div",null,"dash-legend"),wrap=el("div",null,"dash-chart-scroll"),chart=el("div"),tip=el("p","Selecciona o pasa el cursor sobre una barra para ver el valor.","dash-tooltip");tip.setAttribute("role","status");wrap.append(chart);parent.append(legend,wrap,tip);
 const detail=el("details",null,"dash-values");detail.append(el("summary","Ver datos de la gráfica"));table(detail,["Periodo",...series.map(s=>s.name)],labels.map((l,i)=>[l,...series.map(s=>format(s.values[i]))]));parent.append(detail);
 series.forEach((s,i)=>{const b=el("button",null,"dash-legend-btn"),sw=el("span",null,"dash-swatch");sw.style.background=s.color;b.type="button";b.setAttribute("aria-pressed","true");b.append(sw,el("span",s.name));b.addEventListener("click",()=>{if(visible.has(i)){if(visible.size===1)return;visible.delete(i);}else visible.add(i);b.setAttribute("aria-pressed",String(visible.has(i)));draw();});legend.append(b);});
 function draw(){
  chart.replaceChildren();const active=series.filter((s,i)=>visible.has(i)),values=active.flatMap(s=>s.values),max=Math.max(0,...values),min=Math.min(0,...values);
  if(!values.some(v=>v!==0)){chart.append(el("p","Sin movimientos para los filtros seleccionados.","dash-empty"));return;}
  const width=Math.max(660,labels.length*54+90),height=275,left=82,right=14,top=16,bottom=50,plotW=width-left-right,plotH=height-top-bottom;
  const upper=max||0,lower=min||0,range=upper-lower||1,y=v=>top+(upper-v)/range*plotH,zero=y(0),groupW=plotW/Math.max(1,labels.length),barW=Math.min(32,groupW*.72/active.length);
  const svg=dashSvg("svg",{viewBox:"0 0 "+width+" "+height,role:"group","aria-label":"Gráfica de barras","class":"dash-svg"});svg.style.minWidth=width+"px";
  for(let i=0;i<=4;i++){const value=lower+range*i/4,yy=y(value);svg.append(dashSvg("line",{x1:left,y1:yy,x2:width-right,y2:yy,stroke:"#dce1d2","stroke-dasharray":"3 4"}),dashSvg("text",{x:left-8,y:yy+4,"text-anchor":"end","font-size":10,fill:"#647060"},new Intl.NumberFormat("es-CO",{notation:"compact",maximumFractionDigits:1}).format(value)));}
  svg.append(dashSvg("line",{x1:left,y1:zero,x2:width-right,y2:zero,stroke:"#82927c"}));
  labels.forEach((label,i)=>{const mid=left+(i+.5)*groupW;svg.append(dashSvg("text",{x:mid,y:height-16,"text-anchor":"middle","font-size":10,fill:"#647060"},label));
    active.forEach((s,k)=>{const value=s.values[i],x=mid+(k-active.length/2)*barW+1,rect=dashSvg("rect",{x,y:Math.min(zero,y(value)),width:Math.max(2,barW-2),height:Math.max(1,Math.abs(y(value)-zero)),rx:3,fill:s.color,tabindex:0,role:"button","aria-label":label+" · "+s.name+" · "+format(value)});
      const show=()=>{tip.textContent=label+" · "+s.name+" · "+format(value);};rect.append(dashSvg("title",{},label+" · "+s.name+" · "+format(value)));rect.addEventListener("mouseenter",show);rect.addEventListener("focus",show);rect.addEventListener("click",show);rect.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();show();}});svg.append(rect);});});
  chart.append(svg);
 }draw();
}
function dashPie(parent,rows){
 const total=dashSum(rows,"cantidad"),items=Object.entries(cancellationReasons).map(([id,name],i)=>({name,count:dashSum(rows.filter(r=>r.categoria===id),"cantidad"),color:dashColors[i]}));
 if(!total){parent.append(el("p","No hay cancelaciones en este período.","dash-empty"));return;}
 const shell=el("div",null,"dash-pie-layout"),svg=dashSvg("svg",{viewBox:"0 0 220 220",role:"group","aria-label":"Motivos de cancelación",class:"dash-pie"}),legend=el("div",null,"dash-pie-legend"),tip=el("p","Selecciona un motivo para consultar su proporción.","dash-tooltip");tip.setAttribute("role","status");let start=0;
 for(const item of items){const share=item.count/total,pct=new Intl.NumberFormat("es-CO",{style:"percent",maximumFractionDigits:1}).format(share),show=()=>{tip.textContent=item.name+" · "+item.count+" cancelaciones · "+pct;};if(item.count){const circle=dashSvg("circle",{cx:110,cy:110,r:77,fill:"none",stroke:item.color,"stroke-width":43,pathLength:100,"stroke-dasharray":share*100+" "+(100-share*100),"stroke-dashoffset":-start*100,transform:"rotate(-90 110 110)",tabindex:0,role:"button","aria-label":item.name+" "+pct});circle.append(dashSvg("title",{},item.name+" · "+item.count));circle.addEventListener("mouseenter",show);circle.addEventListener("focus",show);circle.addEventListener("click",show);circle.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();show();}});svg.append(circle);start+=share;}
 const line=el("button",null,"dash-pie-item"),sw=el("span",null,"dash-swatch");sw.style.background=item.color;line.type="button";line.append(sw,el("span",item.name),el("strong",item.count+" · "+pct));line.addEventListener("click",show);legend.append(line);}
 svg.append(dashSvg("text",{x:110,y:109,"text-anchor":"middle",fill:"#193a2c","font-size":30,"font-weight":600},total),dashSvg("text",{x:110,y:129,"text-anchor":"middle",fill:"#647060","font-size":11},"Cancelaciones"));shell.append(svg,legend);parent.append(shell,tip);
}
function dashCard(parent,title,description){
 const card=el("section",null,"dashboard-card"),header=el("div",null,"dashboard-card-header"),labels=el("div");labels.append(el("h2",title),el("p",description,"muted"));header.append(labels);card.append(header);parent.append(card);return {card,header};
}
function dashSelect(parent,label,options,value,change){
 const l=el("label",label),s=el("select");for(const [v,t] of options){const o=el("option",t);o.value=v;s.append(o);}s.value=value;l.append(s);parent.append(l);if(change)s.addEventListener("change",()=>change(s.value));return s;
}
function renderDashboard(v){
 if(!dashFilters)dashFilters=dashDefaults();const f=dashFilters;
 v.append(financeButton("Exportar datos de análisis",()=>openDatasetExport(["reservas","pagos","reembolsos","cancelaciones"],{origen:f.origen,desde:f.desde,hasta:f.hasta})));const intro=el("p","Explora y compara alojamientos y períodos. Los cobros se muestran por fecha efectiva de pago, los reembolsos por fecha de devolución y las cancelaciones por fecha de cancelación (Colombia).","muted");v.append(intro);
 const form=el("form",null,"list-filters dashboard-filters"),controls={};
 for(const [key,title] of [["desde","Desde"],["hasta","Hasta"]]){const l=el("label",title),i=el("input");i.type="date";i.required=true;i.value=f[key];l.append(i);form.append(l);controls[key]=i;}
 controls.origen=dashSelect(form,"Origen de datos",[["prueba","Pruebas / simulaciones"],["real","Originales (no certificados)"]],f.origen);
 controls.alojamiento=dashSelect(form,"Alojamiento",[["","Ambos"],...data.alojamientos.rows.map(a=>[String(a.id),a.nombre])],f.alojamiento);
 controls.grupo=dashSelect(form,"Agrupar por",[["mes","Mes"],["semana","Semana"],["dia","Día"]],f.grupo);
 controls.comparar=dashSelect(form,"Comparación",[["separados","Barras simultáneas"],["total","Total combinado"]],f.comparar);
 controls.fecha=dashSelect(form,"Contar reservas por",[["creacion","Fecha de creación"],["llegada","Fecha de llegada"]],f.fecha);
 controls.estado=dashSelect(form,"Estado de las reservas",[["todas","Todas"],["confirmada","Confirmadas"],["cancelada","Canceladas"],["pendiente","Pendientes"],["retenida","Retenidas"],["vencida","Vencidas"]],f.estado);
 const actions=el("div",null,"filter-actions"),apply=el("button","Aplicar filtros","primary"),reset=financeButton("Restablecer",()=>{dashFilters=dashDefaults();render();});apply.type="submit";actions.append(apply,reset);form.append(actions);const msg=el("p",null,"rate-status");msg.setAttribute("role","status");form.append(msg);v.append(form);
 const body=el("div",null,"dashboard-results");body.textContent="Cargando análisis...";v.append(body);
 form.addEventListener("submit",e=>{e.preventDefault();const next=Object.fromEntries(Object.entries(controls).map(([k,i])=>[k,i.value]));const days=(Date.parse(next.hasta)-Date.parse(next.desde))/86400000;if(!Number.isFinite(days)||days<0||days>1095||(next.grupo==="dia"&&days>92)){msg.textContent="Elige un rango válido de hasta 3 años (máximo 93 días si agrupas por día).";return;}Object.assign(f,next);render();});
 request(null,"?"+new URLSearchParams({action:"dashboard",desde:f.desde,hasta:f.hasta,origen:f.origen,alojamiento:f.alojamiento,grupo:f.grupo,fecha:f.fecha,estado:f.estado})).then(result=>{
 if(!body.isConnected||tab!=="dashboards")return;body.replaceChildren();
 body.append(el("p",f.origen==="prueba"?"DATOS DE PRUEBA · Los importes son simulados. No representan ingresos reales.":"DATOS ORIGINALES · Pueden incluir registros de entrenamiento pendientes de depuración; no son cifras comerciales certificadas.","notice finance-notice"));
 const cards=el("div",null,"cards dashboard-metrics"),gross=dashSum(result.caja,"cobrado"),refund=dashSum(result.caja,"devuelto");
 for(const [label,value] of [["Cobros",financeMoney(gross)],["Reembolsos",financeMoney(refund)],["Flujo neto",financeMoney(gross-refund)],["Reservas",dashSum(result.reservas,"cantidad")],["Cancelaciones",dashSum(result.cancelaciones,"cantidad")]]){const card=el("div",null,"metric");card.append(el("span",label,"muted"),el("strong",value));cards.append(card);}body.append(cards);
 const periods=dashPeriods(f),labels=periods.map(p=>dashPeriodLabel(p,f.grupo));
 const cash=dashCard(body,"Ingresos cobrados y flujo de caja","No equivale a ingresos devengados. Solo pagos aprobados y devoluciones completadas.");
 const cashBody=el("div");cash.card.append(cashBody);function drawCash(){cashBody.replaceChildren();dashBar(cashBody,labels,dashSeries(result.caja,f.caja,f,periods),financeMoney);}
 dashSelect(cash.header,"Indicador",[["cobrado","Cobros brutos"],["neto","Flujo neto"],["devuelto","Reembolsos"]],f.caja,x=>{f.caja=x;drawCash();});drawCash();
 const bookings=dashCard(body,"Número de reservas",f.fecha==="creacion"?"Por fecha de creación y estado actual.":"Por fecha de llegada y estado actual.");dashBar(bookings.card,labels,dashSeries(result.reservas,"cantidad",f,periods),n=>String(n));
 const cancels=dashCard(body,"Análisis de cancelaciones","Solo cancelaciones registradas. La eliminación de errores no cuenta como cancelación.");const cancelBody=el("div");cancels.card.append(cancelBody);
 function drawCancel(){cancelBody.replaceChildren();if(f.cancel==="circular"){dashPie(cancelBody,result.cancelaciones);}else if(f.cancel==="tiempo"){dashBar(cancelBody,labels,dashSeries(result.cancelaciones,"cantidad",f,periods),n=>String(n));}else{const reasons=Object.keys(cancellationReasons),rl=reasons.map(k=>cancellationReasons[k]);const accs=data.alojamientos.rows.filter(x=>!f.alojamiento||String(x.id)===f.alojamiento);const series=f.comparar==="total"?[{name:"Total",color:dashColors[0],values:reasons.map(k=>dashSum(result.cancelaciones.filter(r=>r.categoria===k),"cantidad"))}]:accs.map((a,i)=>({name:a.nombre,color:accommodationColor(a.id),values:reasons.map(k=>dashSum(result.cancelaciones.filter(r=>r.categoria===k&&r.alojamiento_id===a.id),"cantidad"))}));dashBar(cancelBody,rl.map((x,i)=>["Reagendamiento","Emergencia","Económicos","Otros","Sin clasificar"][i]),series,n=>String(n));}}
 dashSelect(cancels.header,"Visualización",[["circular","Circular · motivos"],["tiempo","Barras · períodos"],["motivos","Barras · motivos"]],f.cancel,x=>{f.cancel=x;drawCancel();});drawCancel();
 if(result.sin_fecha_cancelacion)body.append(el("p","Hay "+result.sin_fecha_cancelacion+" cancelaciones antiguas sin fecha registrada; no se asignan a ningún período.","muted"));
 }).catch(e=>{if(body.isConnected)financeError(e,body);});
}
