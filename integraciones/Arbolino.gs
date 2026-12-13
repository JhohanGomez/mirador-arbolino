// Mirador Arbolino. Ejecuta instalarArbolino una sola vez desde la hoja privada.
// @OnlyCurrentDoc
const DESTINO = '11Z3_Z9okE6Y-ZjxhJGs1Z1LOnFZIrAJaVcLpoGU-7ho';
const COLUMNAS = {
  "Reservas": [
    "ID",
    "Referencia",
    "Cliente ID",
    "Alojamiento",
    "Entrada",
    "Salida",
    "Huéspedes",
    "Total COP",
    "Pago elegido %",
    "Importe previsto COP",
    "Estado",
    "Registro UTC",
    "Invitación",
    "Cancelación UTC",
    "Categoría"
  ],
  "Contactos": [
    "Cliente ID",
    "Nombre",
    "Apellido",
    "Correo",
    "Teléfono"
  ],
  "Consentimientos": [
    "Reserva ID",
    "Cliente ID",
    "Aceptado UTC",
    "Versión",
    "Autorización",
    "Políticas",
    "Canal"
  ],
  "Pagos": [
    "Pago ID",
    "Reserva ID",
    "Importe",
    "Moneda",
    "Medio",
    "Estado",
    "Fecha UTC"
  ],
  "Reembolsos": [
    "ID",
    "Pago ID",
    "Importe",
    "Moneda",
    "Estado",
    "Fecha UTC"
  ],
  "Alojamientos": [
    "ID",
    "Alojamiento",
    "Capacidad",
    "Entre semana COP",
    "Fin de semana COP"
  ]
};
function instalarArbolino() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  if (!libro || libro.getId() !== DESTINO) throw Error('Abre Apps Script desde la hoja de Arbolino.');
  const props = PropertiesService.getUserProperties();
  if (!props.getProperty('arbolinoKey')) {
    const celda = libro.getSheetByName('Resumen').getRange('B14');
    const ticket = String(celda.getValue()).trim();
    let key = props.getProperty('arbolinoPendiente');
    if (!key) {
      key = Utilities.getUuid() + Utilities.getUuid();
      props.setProperty('arbolinoPendiente',key);
    }
    let datos;
    try { datos = leerArbolino_(key); } catch (e) {
      if (!ticket) throw Error('Se requiere una nueva clave de activación.');
      datos = leerArbolino_(ticket,key);
    }
    props.setProperty('arbolinoKey',key);
    props.deleteProperty('arbolinoPendiente');
    libro.getSheetByName('Resumen').getRange('A14:B14').clearContent();
  }
  sincronizarArbolino();
  const previos = ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarArbolino');
  ScriptApp.newTrigger('sincronizarArbolino').timeBased().everyMinutes(15).create();
  previos.forEach(t=>ScriptApp.deleteTrigger(t));
  libro.getSheetByName('Resumen').getRange('B12').setValue('Programada cada 15 minutos');
}
function leerArbolino_(k,nueva) {
  const res = UrlFetchApp.fetch('https://mirador-arbolino.pages.dev/api/reservas?modo=hoja',{
    method:'post', contentType:'application/json', followRedirects:false, muteHttpExceptions:true,
    payload:JSON.stringify({k,nueva,destino_id:DESTINO})
  });
  if(res.getResponseCode()!==200) throw Error('No se pudo leer Arbolino. Código '+res.getResponseCode());
  return JSON.parse(res.getContentText());
}
function sincronizarArbolino() {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))return;
  try {
    const libro=SpreadsheetApp.getActiveSpreadsheet();
    if(!libro||libro.getId()!==DESTINO)throw Error('Destino incorrecto');
    const key=PropertiesService.getUserProperties().getProperty('arbolinoKey');
    if(!key)throw Error('Ejecuta instalarArbolino.');
    const data=leerArbolino_(key);
    const plan=Object.keys(COLUMNAS).map(nombre=>{
      const hoja=libro.getSheetByName(nombre), cols=COLUMNAS[nombre];
      if(!hoja || JSON.stringify(hoja.getRange(1,1,1,cols.length).getValues()[0])!==JSON.stringify(cols))
        throw Error('Revisa los encabezados de '+nombre);
      const rows=data[nombre]===null?[]:data[nombre];
      if(!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)||row.length!==cols.length) ||
        new Set(rows.map(r=>r[0])).size!==rows.length)throw Error('Respuesta inválida para '+nombre);
      return {hoja,cols,rows:rows.map(row=>row.map(v=>v==null?'':typeof v==='string' && /^\s*[=+@-]/.test(v)?"'"+v:v))};
    });
    for(const {hoja,cols,rows} of plan){
      const old=hoja.getLastRow()-1;
      if(rows.length+1>hoja.getMaxRows())hoja.insertRowsAfter(hoja.getMaxRows(),rows.length+1-hoja.getMaxRows());
      if(rows.length)hoja.getRange(2,1,rows.length,cols.length).setValues(rows);
      if(old>rows.length)hoja.getRange(rows.length+2,1,old-rows.length,cols.length).clearContent();
    }
    SpreadsheetApp.flush();
    libro.getSheetByName('Resumen').getRange('B2').setValue(new Date().toISOString());
  }finally{lock.releaseLock();}
}