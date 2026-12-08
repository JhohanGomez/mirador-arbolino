"use strict";
const $=id=>document.getElementById(id);
let data=null,tab="resumen",generation=0;
const money=v=>v==null?"—":new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(Number(v));
function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=String(text);if(cls)node.className=cls;return node;}
async function request(body,query=""){const options={cache:"no-store",credentials:"same-origin"};if(body){options.method="POST";options.headers={"Content-Type":"application/json"};options.body=JSON.stringify(body)}const res=await fetch("/api/admin"+query,options);const payload=await res.json().catch(()=>({error:"No se pudo conectar con el panel."}));if(!res.ok){const e=new Error(payload.error||"Error de conexión");e.status=res.status;throw e;}return payload;}
function loggedOut(){generation++;document.querySelectorAll("dialog.booking-dialog").forEach(d=>d.remove());data=null;listFilters={reservas:defaultFilters(),clientes:defaultFilters()};$("view").replaceChildren();$("dashboard").hidden=true;$("logout").hidden=true;$("login").hidden=false;}
async function load(){const current=++generation;$("refresh").disabled=true;$("status").textContent="";try{const next=await request();if(current!==generation)return;data=next;$("login").hidden=true;$("dashboard").hidden=false;$("logout").hidden=false;render();}catch(e){if(current!==generation)return;loggedOut();if(e.status!==401)$("status").textContent=e.message;}finally{$("refresh").disabled=false;}}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;$("status").textContent="";try{await request({action:"login",email:$("email").value,password:$("password").value});$("password").value="";await load();}catch(e){$("status").textContent=e.message;}finally{$("password").value="";button.disabled=false;}});
$("logout").addEventListener("click",async()=>{try{await request({action:"logout"});loggedOut();$("status").textContent="";}catch(e){loggedOut();$("status").textContent="No se pudo confirmar el cierre de sesión en el servidor. Inténtalo nuevamente.";}});$("refresh").addEventListener("click",load);
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{tab=b.dataset.tab;render();}));
function table(parent,columns,rows){const wrap=el("div",null,"tablewrap"),t=el("table"),head=el("thead"),tr=el("tr");columns.forEach(c=>tr.append(el("th",c)));head.append(tr);t.append(head);const body=el("tbody");if(!rows.length){const r=el("tr"),c=el("td","Sin registros");c.colSpan=columns.length;r.append(c);body.append(r);}else rows.forEach(row=>{const r=el("tr");row.forEach(v=>{const cell=el("td");if(v instanceof Node)cell.append(v);else cell.textContent=v??"—";r.append(cell);});body.append(r);});t.append(body);wrap.append(t);parent.append(wrap);}
function countText(x){return x.total==null?String(x.rows.length)+" visibles":String(x.total);}
function note(parent,x){parent.append(el("p","Se muestran hasta 100 registros recientes. Total: "+countText(x)+".","muted"));}
function render(){if(!data)return;const v=$("view");v.replaceChildren();const titles={resumen:"Resumen",reservas:"Reservas",clientes:"Clientes",alojamientos:"Alojamientos y tarifas",calendario:"Calendario",pagos:"Pagos",reembolsos:"Reembolsos"};$("page-title").textContent=titles[tab];document.querySelectorAll("[data-tab]").forEach(b=>{if(b.dataset.tab===tab)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});const a=data.alojamientos,r=data.reservas,c=data.clientes;const names=new Map(a.rows.map(x=>[x.id,x.nombre]));const reservationRows=r.rows.map(x=>["#"+(x.codigo||x.id),names.get(x.alojamiento_id)||x.alojamiento_id,x.fecha_entrada,x.fecha_salida,x.huespedes,money(x.precio_total),x.estado]);if(tab==="resumen"){const cards=el("div",null,"cards");[["Alojamientos",countText(a)],["Reservas",countText(r)],["Clientes",countText(c)]].forEach(([title,n])=>{const m=el("div",null,"metric");m.append(el("span",title,"muted"),el("strong",n));cards.append(m);});v.append(cards,el("h2","Reservas registradas"));table(v,["Referencia","Alojamiento","Llegada","Salida","Huéspedes","Total","Estado"],reservationRows.slice(0,5));v.append(el("p","Consulta Pagos y Reembolsos para revisar movimientos simulados. Una reserva confirmada no acredita dinero recibido.","muted"));}else if(tab==="reservas"||tab==="clientes"){renderAdminList(v,tab);}else if(tab==="calendario"){renderCalendarAdmin(v);}else if(tab==="pagos"||tab==="reembolsos"){renderFinance(v,tab);}else{renderRates(v,a);}}



const financeMoney=v=>v==null?"—":new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(v));
const financeMethods=["Efectivo","Transferencia","Nequi","Tarjeta","Otro"];
const financeState={pendiente:"Pendiente",aprobado:"Aprobado",rechazado:"Rechazado",vencido:"Vencido",completado:"Completado"};
let financeFilters={pagos:{buscar:"",pagina:1},reembolsos:{buscar:"",pagina:1},reservas:{buscar:"",pagina:1}};
function financeQuery(tipo,pagina=1,buscar=""){return request(null,"?"+new URLSearchParams({action:"finance_list",tipo,pagina:String(pagina),buscar}));}
function financeTag(state){return el("span",financeState[state]||state,"state-tag finance-state-"+state);}
function financeButton(label,fn,cls=""){const b=el("button",label,cls);b.type="button";b.addEventListener("click",fn);return b;}
function financeReference(id){const x=el("div",null,"finance-reference");x.append(el("small",id));return x;}
function financeError(e,target){if(e.status===401){loggedOut();$("status").textContent=e.message;}else target.textContent=e.message;}
function financeCards(v,s,type){const cards=el("div",null,"cards finance-cards");const values=type==="pagos"?[["Cobros simulados",s.cobrado],["Saldo por cobrar · confirmadas",s.saldo],["Neto simulado",Number(s.cobrado)-Number(s.devuelto)]]:[["Reembolsos completados",s.devuelto],["Reembolsos pendientes",s.reembolsos_pendientes],["Neto simulado",Number(s.cobrado)-Number(s.devuelto)]];for(const [title,amount] of values){const card=el("div",null,"metric");card.append(el("span",title,"muted"),el("strong",financeMoney(amount)));cards.append(card);}v.append(cards);}
function renderFinance(v,type){
  v.append(el("p","MODO DE PRUEBA · Todos los movimientos de esta sección son simulados. No cobran ni devuelven dinero y no forman parte de los ingresos reales.","notice finance-notice"));
  const body=el("section",null,"finance-view");v.append(body);body.textContent="Cargando movimientos...";
  const f=financeFilters[type];
  financeQuery(type,f.pagina,f.buscar).then(result=>{
    if(!body.isConnected||tab!==type)return;
    body.replaceChildren();financeCards(body,result.resumen,type);
    const toolbar=el("div",null,"finance-header"),title=el("h2",type==="pagos"?"Movimientos de pago":"Movimientos de reembolso");
    toolbar.append(title,financeButton(type==="pagos"?"+ Registrar pago simulado":"+ Registrar reembolso simulado",()=>openFinanceEditor(type==="pagos"?"pago":"reembolso",null),"primary"));body.append(toolbar);
    financeTable(body,type,result);
    if(type==="pagos"){const balances=el("section",null,"finance-balances");body.append(balances);renderBalances(balances);}
    else body.append(el("p","Para elegir un pago aprobado y conocer el importe disponible para devolver, también puedes abrir Pagos y pulsar Reembolsar.","muted"));
  }).catch(e=>{if(body.isConnected)financeError(e,body);});
}
function financeSearch(parent,type,result,callback){
  const f=financeFilters[type],form=el("form",null,"finance-search"),input=el("input"),search=el("button","Buscar"),clear=financeButton("Limpiar",()=>{f.buscar="";f.pagina=1;callback();});
  input.type="search";input.placeholder=type==="reservas"?"ID B- o nombre del cliente":"ID de reserva, movimiento o referencia";input.maxLength=120;input.value=f.buscar;input.setAttribute("aria-label","Buscar");search.type="submit";form.append(input,search,clear);parent.append(form);
  form.addEventListener("submit",e=>{e.preventDefault();f.buscar=input.value.trim();f.pagina=1;callback();});
  return ()=>{const pager=el("div",null,"list-pager"),prev=financeButton("Anterior",()=>{f.pagina--;callback();}),next=financeButton("Siguiente",()=>{f.pagina++;callback();});prev.disabled=f.pagina<=1;next.disabled=f.pagina*25>=result.total;pager.append(prev,el("span","Página "+f.pagina+" · "+result.total+" registros","muted"),next);parent.append(pager);};
}
function financeTable(parent,type,result){
  const finish=financeSearch(parent,type,result,render);
  if(type==="pagos")table(parent,["Pago ID","Reserva","Método","Importe","Estado","Registro","Acciones"],result.rows.map(r=>{
    const actions=el("div",null,"finance-row-actions");
    actions.append(financeButton("Ver",()=>openFinanceDetails("pago",r)));
    if(r.estado==="pendiente")actions.append(financeButton("Resolver",()=>openFinanceResolve("pago",r)));
    if(r.estado==="aprobado"&&Number(r.disponible_reembolso)>0)actions.append(financeButton("Reembolsar",()=>openFinanceEditor("reembolso",r)));
    return [financeReference(r.id),r.codigo,r.metodo,financeMoney(r.importe),financeTag(r.estado),dateDisplay(r.creado_en),actions];
  }));
  else table(parent,["Reembolso ID","Reserva","Método","Importe","Estado","Registro","Acciones"],result.rows.map(r=>{
    const actions=el("div",null,"finance-row-actions");actions.append(financeButton("Ver",()=>openFinanceDetails("reembolso",r)));if(r.estado==="pendiente")actions.append(financeButton("Resolver",()=>openFinanceResolve("reembolso",r)));
    return [financeReference(r.id),r.codigo,r.metodo,financeMoney(r.importe),financeTag(r.estado),dateDisplay(r.creado_en),actions];
  }));finish();
}
function renderBalances(parent){
  parent.replaceChildren(el("h2","Saldos por reserva de prueba"),el("p","El saldo exigible de una reserva cancelada o vencida no se calcula automáticamente; la penalización y el reembolso requieren revisión.","muted"));
  const area=el("div");parent.append(area);area.textContent="Cargando reservas...";
  const f=financeFilters.reservas;
  financeQuery("reservas",f.pagina,f.buscar).then(result=>{
    if(!area.isConnected)return;area.replaceChildren();const finish=financeSearch(area,"reservas",result,()=>renderBalances(parent));
    table(area,["Reserva","Cliente","Estado","Total","Cobrado","Devuelto","Saldo","Acciones"],result.rows.map(r=>{
      const active=["confirmada","pendiente","retenida"].includes(r.estado);
      const b=financeButton("Registrar pago",()=>openFinanceEditor("pago",r));b.disabled=!active||Number(r.saldo)<=0;
      return [r.codigo,r.cliente,reservationStateLabel(r.estado),financeMoney(r.precio_total),financeMoney(r.pagado),financeMoney(r.devuelto),active?financeMoney(r.saldo):"Revisar",b];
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
  for(const [label,value] of [["ID",r.id],["Reserva",r.codigo],["Importe",financeMoney(r.importe)],["Método",r.metodo],["Estado",financeState[r.estado]],["Referencia",r.referencia],["Fecha de registro",dateDisplay(r.creado_en)],["Pago asociado",r.pago_id],["Motivo",r.motivo],["Fecha efectiva",dateDisplay(r.pagado_en||r.devuelto_en)]]){if(value==null)continue;const cell=el("div",null,"finance-detail-field");cell.append(el("small",label,"muted"),el("strong",value));d.fields.append(cell);}
  d.form.append(financeButton("Cerrar",()=>d.d.close(),"primary"));d.d.showModal();
}
function defaultFilters(){return {buscar:"",mes:"",estado:"",alojamiento:"",pagina:1};}
let listFilters={reservas:defaultFilters(),clientes:defaultFilters()};
let listGeneration=0;
function dateDisplay(v){if(!v)return "—";const parts=String(v).slice(0,10).split("-");return parts.length===3?parts.reverse().join("/"):v;}
function renderAdminList(v,type){
  const add=el("button",type==="clientes"?"+ Agregar cliente":"+ Agregar reserva","primary");add.type="button";add.addEventListener("click",()=>type==="clientes"?openClientEditor(null,()=>load()):openBookingEditor(null,()=>load()));const bar=el("div",null,"list-create");bar.append(add);v.append(bar);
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
          return [ref,[x.nombre,x.apellido].filter(Boolean).join(" ")||"—",x.telefono,names.get(x.alojamiento_id)||x.alojamiento_id,dateDisplay(x.fecha_entrada),dateDisplay(x.fecha_salida),x.huespedes,money(x.precio_total),stateCell,action];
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
    return [r.nombre,a.rows.find(x=>x.id===r.alojamiento_id)?.nombre||r.alojamiento_id,dateDisplay(r.fecha_inicio),dateDisplay(r.fecha_fin),money(r.precio_noche),action];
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
  renderSpecialRates(v,a);
}
function iso(d){return d.toISOString().slice(0,10);}
function shiftMonth(n){const [y,m]=calMonth.split("-").map(Number),d=new Date(Date.UTC(y,m-1+n,1));if(d.getUTCFullYear()<2000||d.getUTCFullYear()>2099)return;calMonth=iso(d).slice(0,7);calSelected=calMonth+"-01";render();}
function reservationState(r){if(r.estado==="retenida"&&(!r.retencion_hasta||Date.parse(r.retencion_hasta)<=Date.now()))return "vencida";return r.estado||"sin estado";}

function iconButton(kind,label,cls){
  const b=el("button",null,cls);b.type="button";
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("width","17");svg.setAttribute("height","17");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.7");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.setAttribute("aria-hidden","true");
  const paths=kind==="detail"?["M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z","M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"]:kind==="trash"?["M4 7h16","M9 7V4h6v3","M6 7l1 14h10l1-14","M10 10v7m4-7v7"]:["M5 5h14v16H5z","M8 3v4m8-4v4M5 10h14","M9 15h6m-6 3h4"];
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
  function item(label,value){const cell=el("div");cell.append(el("dt",label),el("dd",value==null||value===""?"—":value));grid.append(cell);}
  section.append(el("h2","Reserva #"+(r.codigo||r.id)),el("p",reservationStateLabel(reservationState(r)),"muted"));
  item("Cliente",[r.nombre,r.apellido].filter(Boolean).join(" "));
  item("Alojamiento",accommodation?.nombre||r.alojamiento_id);
  item("Fecha de nacimiento",dateDisplay(r.fecha_de_nacimiento));
  item("Teléfono",r.telefono);item("Correo electrónico",r.email);
  item("Llegada",dateDisplay(r.fecha_entrada));item("Salida",dateDisplay(r.fecha_salida));item("Huéspedes",r.huespedes);
  item("Importe de la reserva",money(r.precio_total));item("Referencia",r.referencia);
  if(r.retencion_hasta){const date=new Date(r.retencion_hasta);if(Number.isFinite(date.getTime()))item("Vencimiento de retención (Colombia)",new Intl.DateTimeFormat("es-CO",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Bogota"}).format(date));}
  if(r.cancelada_en)item("Fecha de cancelación",dateDisplay(r.cancelada_en));
  if(r.motivo_cancelacion)item("Motivo de cancelación",r.motivo_cancelacion);
  section.append(grid);
  const close=el("button","Cerrar","primary");close.type="button";close.addEventListener("click",()=>d.close());
  const actions=el("div",null,"detail-footer"),danger=iconButton("trash","Eliminar permanentemente","danger-action");
  const hint=el("p",null,"purge-hint"),msg=el("p",null,"purge-message");msg.setAttribute("role","status");
  const code=r.codigo||((r.origen==="real"?"A-":"B-")+r.id),state=reservationState(r);
  const allowed=["cancelada","vencida"].includes(state)&&["real","prueba"].includes(r.origen);
  danger.disabled=!allowed;hint.textContent=allowed?"Solo para registros creados por error o capacitación. Se eliminará la reserva de la base de datos y de los futuros informes; el cliente se conservará.":"Para eliminar un registro incorrecto, primero cancela la reserva o espera a que venza la retención.";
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
  const edit=iconButton("edit","Editar","edit-action"),remove=iconButton("trash","Eliminar","danger-action");
  edit.addEventListener("click",()=>openBookingEditor(r,refresh));
  remove.addEventListener("click",async()=>{
    if(!window.confirm("¿Estás seguro de eliminar la reserva #"+(r.codigo||r.id)+" del calendario? Se cancelará y se conservará su historial. No se realizará un reembolso."))return;
    remove.disabled=true;
    try{await request({action:"admin_cancel",modo:r.origen,id:r.id,estado:r.estado_original||r.estado,motivo:"Cancelación manual desde el panel"});await refresh();$("status").textContent="Reserva cancelada correctamente.";}
    catch(e){if(e.status===401)loggedOut();$("status").textContent=e.message;}finally{remove.disabled=false;}
  });parent.append(edit,remove);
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
  form.append(heading,el("p",r?"Las correcciones de datos personales se aplican al perfil del cliente y sus reservas. Cambiar alojamiento o fechas recalcula el precio.":"Reserva manual confirmada administrativamente; no implica que se haya recibido un pago.","muted"),fields,total,msg,buttons);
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
  const legend=el("div",null,"cal-legend");for(const [cls,label] of [["tree","Casa del Árbol"],["cabin","La Cabaña"],["pending","Pendiente"],["held","Retención activa"],["blocked","Bloqueo administrativo"]])legend.append(el("span",label,cls));v.append(legend);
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
    const dayRows=d=>nightRows.filter(r=>r.fecha_entrada<=d&&d<r.fecha_salida);
    const grid=el("div",null,"cal-grid");
    function showDate(date){
      calSelected=date;grid.querySelectorAll("button[data-date]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===date)));
      details.replaceChildren(el("h2",new Intl.DateTimeFormat("es-CO",{dateStyle:"full",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"))));
      const rows=all.filter(r=>(r.fecha_entrada<=date&&date<r.fecha_salida)||r.fecha_salida===date);
      const blocked=dayBlocks(date);
      if(!rows.length&&!blocked.length)details.append(el("p","Sin registros en esta fecha.","muted"));
      for(const r of rows){
        const line=el("article",null,"cal-detail-row"),state=reservationState(r);
        line.append(el("strong",(names.get(r.alojamiento_id)||"Alojamiento "+r.alojamiento_id)+" · #"+(r.codigo||r.id)),
          el("p",r.fecha_entrada+" → "+r.fecha_salida+" · "+r.huespedes+" huéspedes · "+money(r.precio_total)),
          el("span",(r.fecha_salida===date?"Salida · ":"")+(state==="retenida"?"Retención activa":state),"muted"));
        line.append(el("p",[r.nombre,r.apellido].filter(Boolean).join(" ")||"—"),el("p",r.telefono||"—","muted"));
        if(state==="retenida")line.append(el("p","Vence: "+new Intl.DateTimeFormat("es-CO",{dateStyle:"short",timeStyle:"short",timeZone:"America/Bogota"}).format(new Date(r.retencion_hasta))+" (Colombia)","muted"));const actions=el("div",null,"booking-actions");bookingActions(actions,r,()=>load());line.append(actions);details.append(line);
      }
      for(const b of blocked){
        const line=el("article",null,"cal-detail-row block-detail"),actions=el("div",null,"booking-actions"),release=iconButton("trash","Liberar fechas","danger-action"),msg=el("p",null,"purge-message");msg.setAttribute("role","status");
        line.append(el("strong",(names.get(b.alojamiento_id)||"Alojamiento")+" · Bloqueo administrativo"),el("p",dateDisplay(b.fecha_inicio)+" → "+dateDisplay(b.fecha_fin)+" (fin no incluido)"),el("p",b.motivo));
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
    for(let i=0;i<offset;i++)grid.append(el("span",null,"cal-empty"));
    for(let i=1;i<=days;i++){
      const date=calMonth+"-"+String(i).padStart(2,"0"),b=el("button",null,"cal-day");
      b.type="button";b.dataset.date=date;b.setAttribute("aria-pressed",String(calSelected===date));b.setAttribute("aria-label",date+" · "+(dayRows(date).length+dayBlocks(date).length)+" registros");b.append(el("strong",i));
      for(const id of [1,2]){const rows=dayRows(date).filter(r=>r.alojamiento_id===id);
        for(const state of ["confirmada","retenida","pendiente"])if(rows.some(r=>reservationState(r)===state)){const bar=el("span",id===1?"Árbol":"Cabaña",(id===1?"tree":"cabin")+" "+(state==="retenida"?"held":state==="pendiente"?"pending":""));bar.title=state;b.append(bar);}}
      for(const block of dayBlocks(date)){const bar=el("span",block.alojamiento_id===1?"Árbol · Bloqueado":"Cabaña · Bloqueada","blocked");bar.title=block.motivo;b.append(bar);}
      b.addEventListener("click",()=>showDate(date));grid.append(b);
    }
    area.replaceChildren(grid);showDate(calSelected.startsWith(calMonth)?calSelected:calMonth+"-01");
  }).catch(e=>{if(current!==calGeneration||!area.isConnected)return;if(e.status===401){loggedOut();$("status").textContent=e.message;}else area.textContent=e.message;});
}
setInterval(()=>{if(data&&tab==="calendario"&&document.visibilityState==="visible"&&!document.querySelector("dialog[open]"))render();},60000);
load();
