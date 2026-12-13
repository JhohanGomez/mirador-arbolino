
export async function onRequestGet({ env }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    return Response.json(
      { error: "Configuración incompleta" },
      { status: 500 }
    );
  }

  try {
    const url = new URL(
      "/rest/v1/alojamientos",
      env.SUPABASE_URL
    );

    url.searchParams.set("select", "id,nombre,capacidad,precio_noche,precio_noche_entre_semana");
    url.searchParams.set("order", "id.asc");

    const response = await fetch(url, {
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        Accept: "application/json"
      }
    });

if (!response.ok) {
  console.error("Supabase HTTP status:", response.status);

  return Response.json(
    {
      error: "Error al consultar alojamientos",
      supabase_status: response.status
    },
    { status: 502 }
  );
}

    const items=await response.json();
    if(!Array.isArray(items))throw Error("Invalid accommodation catalog");
    const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const ratesUrl=new URL("/rest/v1/tarifas_especiales",env.SUPABASE_URL);
    ratesUrl.searchParams.set("select","alojamiento_id,fecha_inicio,fecha_fin,precio_noche");
    ratesUrl.searchParams.set("activo","eq.true");ratesUrl.searchParams.set("fecha_fin","gte."+today);ratesUrl.searchParams.set("limit","1000");
    const ratesResponse=await fetch(ratesUrl,{headers:{apikey:env.SUPABASE_SECRET_KEY,Accept:"application/json"}});
    if(!ratesResponse.ok)throw Error("Special rates unavailable");
    const rates=await ratesResponse.json();
    if(!Array.isArray(rates)||rates.length>=1000)throw Error("Invalid special rates");
    return Response.json(items.map(item=>({...item,tarifas_especiales:rates.filter(t=>t.alojamiento_id===item.id)})), {
      headers: { "Cache-Control": "no-store" }
    });

  } catch {
    return Response.json(
      { error: "Servicio no disponible" },
      { status: 502 }
    );
  }
}
