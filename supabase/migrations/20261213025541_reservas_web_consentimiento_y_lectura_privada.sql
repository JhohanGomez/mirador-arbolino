create table arbolino_interno.autorizaciones_web (
 reserva_id int primary key references public.reservas(id) on delete cascade,
 texto text not null, version text not null, aceptada_en timestamptz not null,
 invitacion text, huella text not null, origen text not null, revocada_en timestamptz
);
alter table arbolino_interno.autorizaciones_web enable row level security;
revoke all on arbolino_interno.autorizaciones_web from public,anon,authenticated;
create or replace function public.registrar_arbolino_web(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 a public.alojamientos%rowtype;
 hoy date := (now() at time zone 'America/Bogota')::date;
 entrada date := (p->>'entrada')::date; salida date := (p->>'salida')::date;
 nacido date := (p->>'dob')::date; cantidad int := (p->>'huespedes')::int;
 porc int := (p->>'porcentaje')::int; total numeric;
 mail text:=lower(trim(p->>'email')); tel text:=p->>'telefono';
 nom text:=trim(p->>'nombre'); ape text:=trim(p->>'apellido');
 sid uuid:=(p->>'solicitud')::uuid; ref uuid; cid int; rid int;
 v text:='web-2026-12-13-v1'; h text:=encode(sha256(convert_to((p-'origen'-'solicitud')::text,'UTF8')),'hex');
begin
 if (p->'acepta_privacidad'='true'::jsonb and p->'acepta_politicas'='true'::jsonb and p->>'version'=v) is not true then raise exception 'CONSENTIMIENTO'; end if;
 if (entrada>=hoy and salida-entrada between 1 and 30 and nacido between (hoy-interval '120 years')::date and (hoy-interval '18 years')::date
 and porc in (50,100) and sid is not null and length(nom) between 1 and 50 and length(ape) between 1 and 50
 and length(mail)<=150 and mail ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and tel ~ '^\+[1-9][0-9]{7,14}$'
 and (tel not like '+57%' or length(tel)=13) and length(coalesce(p->>'invitacion',''))<=64
 and length(p->>'origen')=64) is not true then raise exception 'DATOS'; end if;
 perform pg_advisory_xact_lock(hashtextextended(mail,0));
 select r.referencia into ref from public.reservas r join arbolino_interno.autorizaciones_web w on w.reserva_id=r.id
 where w.huella=h and (r.solicitud_id=sid or (w.aceptada_en>now()-interval '10 minutes' and r.estado='pendiente')) and w.revocada_en is null limit 1;
 if found then return jsonb_build_object('referencia',ref); end if;
 if exists(select from public.reservas where solicitud_id=sid) then raise exception 'DATOS'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p->>'origen',1));
 if (select count(*) from arbolino_interno.autorizaciones_web where origen=p->>'origen' and aceptada_en>now()-interval '15 minutes')>=10 then raise exception 'LIMITE'; end if;
 select * into a from public.alojamientos where id=(p->>'alojamiento')::int for update;
 if not found or cantidad is null or cantidad not between 1 and a.capacidad then raise exception 'DATOS'; end if;
 if exists(select from public.reservas r where r.alojamiento_id=a.id and r.fecha_entrada<salida and r.fecha_salida>entrada and (r.estado='confirmada' or (r.estado='retenida' and r.retencion_hasta>now()))) then raise exception 'OCUPADO'; end if;
 select sum(coalesce((select t.precio_noche from public.tarifas_especiales t where t.alojamiento_id=a.id and t.activo and entrada+i between t.fecha_inicio and t.fecha_fin order by t.id limit 1),
 case when extract(dow from entrada+i) in (0,5,6) then a.precio_noche else coalesce(a.precio_noche_entre_semana,a.precio_noche) end)) into total from generate_series(0,salida-entrada-1) i;
 if total is null or total<=0 or total is distinct from (p->>'total')::numeric then raise exception 'TARIFA'; end if;
 select id into cid from public.clientes where lower(email)=mail and telefono=tel and fecha_de_nacimiento=nacido and lower(nombre)=lower(nom) and lower(apellido)=lower(ape) order by id limit 1;
 if not found then insert into public.clientes(nombre,apellido,email,telefono,fecha_de_nacimiento) values(nom,ape,mail,tel,nacido) returning id into cid; end if;
 ref:=gen_random_uuid();
 insert into public.reservas(cliente_id,alojamiento_id,fecha_entrada,fecha_salida,huespedes,precio_total,estado,referencia,solicitud_id,porcentaje_pago,importe_anticipo,tarifa_entre_semana,tarifa_fin_semana,version_politicas,version_privacidad,aceptado_en)
 values(cid,a.id,entrada,salida,cantidad,total,'pendiente',ref,sid,porc,round(total*porc/100),coalesce(a.precio_noche_entre_semana,a.precio_noche),a.precio_noche,v,v,now()) returning id into rid;
 insert into arbolino_interno.autorizaciones_web(reserva_id,texto,version,aceptada_en,invitacion,huella,origen)
 values(rid,'Autorizo a Mirador Arbolino a recolectar, almacenar y tratar mis datos personales en Supabase y a copiar mis datos de contacto y reserva en una hoja privada de Google Sheets para gestionar mi reserva, contactarme y elaborar estadísticas anonimizadas. He leído el aviso de privacidad.',v,now(),nullif(trim(p->>'invitacion'),''),h,p->>'origen');
 return jsonb_build_object('referencia',ref);
end $$;
revoke all on function public.registrar_arbolino_web(jsonb) from public,anon,authenticated;
grant execute on function public.registrar_arbolino_web(jsonb) to service_role;
create table arbolino_interno.enlace_hoja (id boolean primary key check(id), clave bytea not null, vence timestamptz, destino text not null);
alter table arbolino_interno.enlace_hoja enable row level security;
revoke all on arbolino_interno.enlace_hoja from public,anon,authenticated;
create function public.arbolino_hoja_lectura(k text, destino_id text, nueva text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare x arbolino_interno.enlace_hoja%rowtype; resultado jsonb;
begin
 select * into x from arbolino_interno.enlace_hoja where id and destino=destino_id and clave=sha256(convert_to(k,'UTF8')) for update;
 if not found or length(k)<60 or x.vence<=now() then raise exception 'DENEGADO'; end if;
 if x.vence is not null then
   if nueva is null or length(nueva)<60 or nueva=k then raise exception 'DENEGADO'; end if;
   update arbolino_interno.enlace_hoja set clave=sha256(convert_to(nueva,'UTF8')),vence=null where id;
 end if;
 with web as (select r.*,w.texto,w.invitacion from public.reservas r join arbolino_interno.autorizaciones_web w on w.reserva_id=r.id where w.revocada_en is null),
 pagos_web as (select p.* from public.pagos p join web r on r.id=p.reserva_id where not p.simulado)
 select jsonb_build_object(
 'Reservas',(select jsonb_agg(jsonb_build_array(r.id,r.referencia,r.cliente_id,a.nombre,r.fecha_entrada,r.fecha_salida,r.huespedes,r.precio_total,r.porcentaje_pago,r.importe_anticipo,r.estado,r.aceptado_en at time zone 'UTC',r.invitacion,r.cancelada_en at time zone 'UTC',r.categoria_cancelacion) order by r.id) from web r join public.alojamientos a on a.id=r.alojamiento_id),
 'Contactos',(select jsonb_agg(jsonb_build_array(c.id,c.nombre,c.apellido,c.email,c.telefono) order by c.id) from public.clientes c where exists(select from web r where r.cliente_id=c.id)),
 'Consentimientos',(select jsonb_agg(jsonb_build_array(id,cliente_id,aceptado_en at time zone 'UTC',version_privacidad,texto,version_politicas,'Web') order by id) from web),
 'Pagos',(select jsonb_agg(jsonb_build_array(id,reserva_id,importe,moneda,metodo,estado,creado_en at time zone 'UTC') order by id) from pagos_web),
 'Reembolsos',(select jsonb_agg(jsonb_build_array(d.id,d.pago_id,d.importe,d.moneda,d.estado,d.creado_en at time zone 'UTC') order by d.id) from public.reembolsos d join pagos_web p on p.id=d.pago_id where not d.simulado),
 'Alojamientos',(select jsonb_agg(jsonb_build_array(id,nombre,capacidad,precio_noche_entre_semana,precio_noche) order by id) from public.alojamientos)
 ) into resultado;
 return resultado;
end $$;
revoke all on function public.arbolino_hoja_lectura(text,text,text) from public,anon,authenticated;
grant execute on function public.arbolino_hoja_lectura(text,text,text) to service_role;