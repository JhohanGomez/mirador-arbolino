
"use strict";
/* Standalone export module. Spreadsheet files are generated locally, with no external library or data upload. */
const exportCatalog={alojamientos:"Alojamientos",clientes:"Clientes",reservas:"Reservas",pagos:"Pagos",reembolsos:"Reembolsos",reagendamientos:"Reagendamientos",cancelaciones:"Cancelaciones",bloqueos:"Bloqueos",tarifas_especiales:"Tarifas especiales"};
let exportConfig=null;
function resetExports(){exportConfig=null;}
function exportDefaults(){return {tables:Object.keys(exportCatalog),origen:"prueba",desde:"",hasta:"",format:"xlsx",privado:false,context:null};}
function openDatasetExport(tables,settings={}){exportConfig={...exportDefaults(),...settings,tables};tab="exportaciones";render();}
function openFilteredExport(type){const f=["clientes","reservas"].includes(type)?listFilters[type]:financeFilters[type];exportConfig={...exportDefaults(),tables:[type],context:{type,filters:{...f}},origen:["clientes","reservas"].includes(type)?"ambos":"prueba"};tab="exportaciones";render();}
const exportColDescriptions={
 origen:"Procedencia: real (original, no necesariamente comercial), prueba (simulación), compartido (catálogo).",
 id:"Identificador de la fila en su tabla de origen.",codigo:"ID con prefijo A- (original) o B- (prueba).",
 cliente_codigo:"Relación con Clientes.codigo.",reserva_codigo:"Relación con Reservas.codigo.",
 cliente_id:"ID numérico del cliente en el mismo origen.",alojamiento_id:"Relación con Alojamientos.id.",
 reserva_id:"ID de reserva original.",reserva_prueba_id:"ID de reserva de prueba.",pago_id:"Relación con Pagos.id.",
 precio_total:"Valor total de la reserva en COP; no necesariamente recibido.",
 importe:"Importe numérico de la transacción, en la moneda indicada.",estado:"Estado registrado o efectivo al exportar; solo aprobado/completado cuenta como movimiento de caja.",
 simulado:"Verdadero si el movimiento no representa dinero real.",fecha_entrada:"Fecha de llegada.",fecha_salida:"Fecha de salida (no es una noche ocupada).",
 fecha_reserva:"Fecha y hora de creación, almacenada sin zona horaria.",fecha_registro:"Fecha y hora de registro almacenada sin zona horaria.",
 pagado_en:"Fecha/hora de aprobación del pago.",devuelto_en:"Fecha/hora de devolución completada.",creado_en:"Fecha/hora de creación del registro.",
 vence_el:"Fecha límite del reembolso según la política registrada.",categoria_cancelacion:"Categoría estructurada; vacío si no se clasificó.",
 porcentaje_pago:"Modalidad de pago inicial: 50 o 100.",importe_anticipo:"Importe inicial requerido, no dinero recibido.",
 fecha_inicio:"Comienzo del intervalo.",fecha_fin:"Fin del intervalo; inclusivo en tarifas especiales, exclusivo en bloqueos.",
 motivo:"Motivo registrado; puede ser texto libre.",referencia:"Referencia operativa; puede contener información personal o de acceso.",
 nombre:"Nombre registrado.",apellido:"Apellido registrado.",email:"Correo electrónico.",telefono:"Teléfono en formato texto.",fecha_de_nacimiento:"Fecha de nacimiento declarada."
};
function exportDictionary(sheets){const rows=[];for(const s of sheets)for(const col of s.columns)rows.push([s.name,col,exportColDescriptions[col]||((/^(precio_|tarifa_|pagado_|devuelto|saldo|pago_adicional|reembolso_pendiente|cobrado)/.test(col))?"Importe monetario en COP, según la definición de la tabla.":"Campo original: "+col)]);return {name:"Diccionario",columns:["tabla","columna","descripcion"],rows};}
function exportMetadata(config,sheets){const rows=[["Exportado en",new Date().toISOString()],["Origen",config.origen],["Desde",config.context?"Según filtros de la lista":config.desde||"Sin límite"],["Hasta",config.context?"Según filtros de la lista":config.hasta||"Sin límite"],["Datos personales",config.privado?"Incluidos; uso interno autorizado":"Excluidos; IDs conservados (seudonimización, no anonimización irreversible)"],["Moneda","COP salvo columna moneda"],["Zona horaria","Filtros temporales: America/Bogota; marcas temporales conservan el valor de origen."],["Alcance","Tablas consultadas en solicitudes separadas, no snapshot transaccional. En rangos filtrados puede haber referencias fuera del período."],["Advertencia","Datos originales pueden incluir entrenamiento; movimientos simulados no son ingresos reales."]];if(config.context)rows.push(["Filtros de lista","Se aplicaron los filtros activos, incluyendo búsqueda si existía. No se exporta el texto buscado."]);for(const s of sheets)rows.push([s.name,s.rows.length+" registros · "+(s.description||"Resultados filtrados de la lista")]);return {name:"Información",columns:["campo","valor"],rows};}
function normalizeExportValue(v){if(v===undefined||v===null)return null;if(typeof v==="number"||typeof v==="boolean")return v;return String(v);}
function exportSheet(raw,name){if(!Array.isArray(raw.columns)||!Array.isArray(raw.rows)||!raw.rows.every(r=>Array.isArray(r)&&r.length===raw.columns.length))throw Error("Respuesta de exportación incompleta.");return {name,columns:raw.columns,rows:raw.rows.map(r=>r.map(normalizeExportValue)),description:raw.description};}
async function collectFilteredExport(cfg,signalCheck){
 const {type,filters:f}=cfg.context;let all=[],total=null,seen=new Set();
 for(let page=1;;page++){
  signalCheck();let result;
  if(["clientes","reservas"].includes(type))result=await request({action:"admin_list",tipo:type,buscar:f.buscar||"",mes:f.mes||null,estado:f.estado||null,alojamiento:f.alojamiento?Number(f.alojamiento):null,pagina:page});
  else result=await request(null,"?"+new URLSearchParams({action:"finance_list",tipo:type,pagina:String(page),buscar:f.buscar||"",...(type==="pagos"?{desde:f.desde||"",hasta:f.hasta||"",cliente:f.cliente||"",estado:f.estado||"",metodo:f.metodo||"",alojamiento:f.alojamiento||""}:{})}));
  signalCheck();if(!Number.isSafeInteger(result.total)||!Array.isArray(result.rows))throw Error("No se pudo verificar el total.");
  if(result.total>1000)throw Error("La lista filtrada supera 1.000 resultados. Reduce los filtros o usa Exportación de datos para un rango más amplio.");
  if(total===null)total=result.total;else if(total!==result.total)throw Error("Los resultados cambiaron. Repite la exportación.");
  for(const r of result.rows){const key=(r.origen||"prueba")+":"+r.id;if(seen.has(key))throw Error("La lista cambió. Repite la exportación.");seen.add(key);all.push(r);}
  if(all.length===total)break;if(!result.rows.length||all.length>total)throw Error("Resultados incompletos.");
 }
 const core={
 clientes:"origen,id,codigo,fecha_registro,reservas_asociadas",
 reservas:"origen,id,codigo,cliente_id,cliente_codigo,alojamiento_id,fecha_entrada,fecha_salida,huespedes,precio_total,estado,retencion_hasta,cancelada_en,categoria_cancelacion,version_politicas",
 pagos:"origen,id,reserva_id,reserva_codigo,alojamiento_id,importe,metodo,proveedor,estado,creado_en,pagado_en,simulado,disponible_reembolso,devuelto",
 reembolsos:"origen,id,pago_id,reserva_codigo,alojamiento_id,importe,metodo,estado,creado_en,devuelto_en,vence_el,dias_restantes,simulado"
 }[type];
 const sensitive={clientes:"nombre,apellido,email,telefono,fecha_de_nacimiento",reservas:"nombre,apellido,email,telefono,fecha_de_nacimiento,referencia,motivo_cancelacion",pagos:"cliente,referencia",reembolsos:"motivo,referencia"}[type];
 const cols=(core+(cfg.privado?","+sensitive:"")).split(",");
 const mapped=all.map(r=>{const origin=r.origen||"prueba";const row={...r,origen:origin,cliente_codigo:r.cliente_id==null?null:(origin==="real"?"A-":"B-")+r.cliente_id,reserva_codigo:["pagos","reembolsos"].includes(type)?r.codigo:null};return cols.map(k=>normalizeExportValue(row[k]));});
 return [{name:exportCatalog[type],columns:cols,rows:mapped,description:"Todos los resultados de la lista con los filtros activos, no solo la página visible."}];
}
function exportCsv(sheet){
 const quote=v=>{if(v===null||v===undefined)return '""';let t=String(v);if(typeof v==="string"&&/^[\s\u0000-\u001f]*[=+\-@]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';};
 return "\uFEFF"+[sheet.columns,...sheet.rows].map(r=>r.map(quote).join(",")).join("\r\n")+"\r\n";
}
function exportXml(v){return String(v??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
function exportExcelColumn(i){let s="";for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function exportExcelDate(v){if(typeof v!=="string"||! /^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-03-01")return null;const t=Date.parse(v+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t/86400000+25569:null;}
const exportXmlHeader='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function exportWorksheet(s){
 const range="A1:"+exportExcelColumn(s.columns.length-1)+(s.rows.length+1);
 const widths=s.columns.map((k,i)=>Math.min(48,Math.max(14,k.length+3,...s.rows.slice(0,200).map(r=>Math.min(45,String(r[i]??"").length+2)))));
 const data=[s.columns,...s.rows].map((r,y)=>'<row r="'+(y+1)+'">'+r.map((v,x)=>{const addr=exportExcelColumn(x)+(y+1);if(v==null)return '<c r="'+addr+'"/>';const date=y>0&&/^(fecha_|entrada_|salida_|vence_el)/.test(s.columns[x])?exportExcelDate(v):null;if(date!==null)return '<c r="'+addr+'" s="2"><v>'+date+'</v></c>';if(typeof v==="number"&&Number.isFinite(v))return '<c r="'+addr+'"><v>'+v+'</v></c>';if(typeof v==="boolean")return '<c r="'+addr+'" t="b"><v>'+(v?1:0)+'</v></c>';return '<c r="'+addr+'" t="inlineStr"'+(y===0?' s="1"':'')+'><is><t xml:space="preserve">'+exportXml(v)+'</t></is></c>';}).join("")+'</row>').join("");
 return exportXmlHeader+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="'+range+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+data+'</sheetData><autoFilter ref="'+range+'"/></worksheet>';
}
/* ZIP store (no compression). CRC-32 and explicit local/central directory headers. */
function exportZip(files){
 const enc=new TextEncoder(),chunks=[],directory=[];let offset=0;
 const lut=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 const crc=b=>{let c=0xffffffff;for(const x of b)c=lut[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
 const block=(n,fill)=>{const b=new Uint8Array(n),v=new DataView(b.buffer);fill((p,x)=>v.setUint16(p,x,true),(p,x)=>v.setUint32(p,x,true));return b;};
 for(const [name,value] of files){const fn=enc.encode(name),data=typeof value==="string"?enc.encode(value):value,hash=crc(data),size=data.length;
   const local=block(30,(w,d)=>{d(0,0x04034b50);w(4,20);w(6,0x800);w(12,33);d(14,hash);d(18,size);d(22,size);w(26,fn.length);});
   const central=block(46,(w,d)=>{d(0,0x02014b50);w(4,20);w(6,20);w(8,0x800);w(14,33);d(16,hash);d(20,size);d(24,size);w(28,fn.length);d(42,offset);});
   chunks.push(local,fn,data);directory.push(central,fn);offset+=local.length+fn.length+size;
 }
 const directorySize=directory.reduce((n,b)=>n+b.length,0),end=block(22,(w,d)=>{d(0,0x06054b50);w(8,files.length);w(10,files.length);d(12,directorySize);d(16,offset);});
 return [...chunks,...directory,end];
}
function exportWorkbook(sheets){
 const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
 const files=[
 ["[Content_Types].xml",exportXmlHeader+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>'],
 ["_rels/.rels",exportXmlHeader+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ["xl/workbook.xml",exportXmlHeader+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+exportXml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>'],
 ["xl/_rels/workbook.xml.rels",exportXmlHeader+'<Relationships xmlns="'+pkg+'">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'],
 ["xl/styles.xml",exportXmlHeader+'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF193A2C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
 ...sheets.map((s,i)=>["xl/worksheets/sheet"+(i+1)+".xml",exportWorksheet(s)])
 ];return exportZip(files);
}
function downloadExport(parts,type,name){const url=URL.createObjectURL(new Blob(parts,{type})),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function renderExports(v){
 if(!exportConfig)exportConfig=exportDefaults();const cfg=exportConfig;
 v.append(el("p","Descarga tablas relacionadas para Excel, Google Sheets, Tableau o SQL. Supabase seguirá siendo la fuente de datos.","muted"));
 const form=el("form",null,"export-panel"),title=el("h2",cfg.context?"Exportar resultados filtrados":"Seleccionar tablas");form.append(title);
 if(cfg.context)form.append(el("p","Se exportarán todos los resultados de "+exportCatalog[cfg.context.type]+", con los filtros actuales. La lista de clientes y reservas puede contener ambos orígenes, identificados por separado.","notice"),financeButton("Volver a exportación completa",()=>{resetExports();render();}));
 const choices=el("div",null,"export-datasets"),checks={};
 for(const [key,label] of Object.entries(exportCatalog)){const l=el("label",null,"export-check"),input=el("input");input.type="checkbox";input.checked=cfg.tables.includes(key);input.disabled=!!cfg.context;input.addEventListener("change",()=>{cfg.tables=Object.keys(checks).filter(k=>checks[k].checked);});l.append(input,el("span",label));checks[key]=input;choices.append(l);}form.append(choices);
 if(!cfg.context){const toggles=el("div",null,"export-actions");toggles.append(financeButton("Seleccionar todo",()=>{cfg.tables=Object.keys(checks);Object.values(checks).forEach(i=>i.checked=true);}),financeButton("Deseleccionar todo",()=>{cfg.tables=[];Object.values(checks).forEach(i=>i.checked=false);}));form.append(toggles);}
 const filters=el("div",null,"export-filters");
 function field(label,key,type,options){const l=el("label",label),i=el(type==="select"?"select":"input");if(type==="select"){for(const [v,t] of options){const o=el("option",t);o.value=v;i.append(o);}}else{i.type=type;i.min="1900-01-01";i.max="2099-12-31";}i.value=cfg[key]||"";i.addEventListener("change",()=>cfg[key]=i.value);l.append(i);filters.append(l);return i;}
 if(!cfg.context){field("Origen de datos","origen","select",[["prueba","Pruebas / simulaciones"],["real","Originales (no certificados)"]]);field("Desde (opcional)","desde","date");field("Hasta (opcional)","hasta","date");}
 field("Formato","format","select",[["xlsx","Excel (.xlsx) · libro con hojas"],["csv","CSV (.csv) · ZIP si son varias tablas"]]);form.append(filters);
 if(!cfg.context)form.append(el("p","Reservas, bloqueos y tarifas: intervalos que cruzan el rango. Pagos y devoluciones: fecha de registro. Cancelaciones y cambios: fecha del evento. Clientes y alojamientos: catálogo completo.","muted"));
 const privacy=el("label",null,"export-check export-privacy"),p=el("input");p.type="checkbox";p.checked=!cfg.privado;p.addEventListener("change",()=>cfg.privado=!p.checked);privacy.append(p,el("span","Excluir datos personales y notas libres (recomendado)"));form.append(privacy,el("p","Se conservan los IDs para relacionar tablas. Esto es seudonimización: no publiques los archivos sin revisar el riesgo de reidentificación. Los datos originales pueden contener pruebas antiguas.","muted"));
 const submit=el("button","Descargar archivos","primary"),status=el("p",null,"rate-status");status.setAttribute("role","status");submit.type="submit";form.append(submit,status);v.append(form);
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(submit.disabled)return;if(!cfg.tables.length){status.textContent="Selecciona al menos una tabla.";return;}if(cfg.desde&&cfg.hasta&&cfg.desde>cfg.hasta){status.textContent="El rango de fechas no es válido.";return;}
  if(cfg.privado&&!window.confirm("El archivo puede contener datos personales y referencias privadas. ¿Confirmas que es para uso interno autorizado?"))return;
  const snapshot={...cfg,tables:[...cfg.tables]},current=generation;let total=0;const controls=[...form.querySelectorAll("input,select,button")];const prev=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
  const check=()=>{if(current!==generation||!data||!form.isConnected)throw Error("Exportación interrumpida.");};
  try{
   let sheets=[];status.textContent="Consultando registros...";
   if(snapshot.context){sheets=await collectFilteredExport(snapshot,check);}else for(const key of snapshot.tables){check();status.textContent="Consultando "+exportCatalog[key]+"...";const raw=await request({action:"export_data",tabla:key,origen:snapshot.origen,desde:snapshot.desde||null,hasta:snapshot.hasta||null,privado:snapshot.privado});check();const s=exportSheet(raw,exportCatalog[key]);total+=s.rows.length;if(total>15000)throw Error("La exportación supera 15.000 filas en total. Selecciona menos tablas o un rango menor.");sheets.push(s);}
   check();total=sheets.reduce((n,s)=>n+s.rows.length,0);const dictionary=exportDictionary(sheets),info=exportMetadata(snapshot,sheets),stamp=new Date().toISOString().slice(0,10),prefix="Arbolino_"+snapshot.origen+"_"+stamp;
   if(snapshot.format==="xlsx")downloadExport(exportWorkbook([info,...sheets,dictionary]),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",prefix+".xlsx");
   else if(sheets.length===1)downloadExport([exportCsv(sheets[0])],"text/csv;charset=utf-8",prefix+"_"+sheets[0].name.replace(/\s+/g,"_")+".csv");
   else downloadExport(exportZip([info,...sheets,dictionary].map(s=>[s.name.replace(/\s+/g,"_")+".csv",exportCsv(s)])),"application/zip",prefix+".zip");
   status.textContent=total+" registros exportados en "+sheets.length+" tablas.";status.className="rate-status ok";
  }catch(err){if(form.isConnected)financeError(err,status);}finally{controls.forEach((x,i)=>x.disabled=prev[i]);}
 });
}
