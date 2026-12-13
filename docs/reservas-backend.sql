create extension if not exists btree_gist with schema extensions;
create schema if not exists arbolino_interno;
revoke all on schema arbolino_interno from public, anon, authenticated, service_role;
alter table public.reservas
  add column referencia uuid unique,
  add column solicitud_id uuid unique,
  add column retencion_hasta timestamptz,
  add column porcentaje_pago smallint check (porcentaje_pago in (50,100)),
  add column importe_anticipo numeric check (importe_anticipo >= 0),
  add column tarifa_entre_semana numeric check (tarifa_entre_semana > 0),
  add column tarifa_fin_semana numeric check (tarifa_fin_semana > 0),
  add column version_politicas text,
  add column version_privacidad text,
  add column aceptado_en timestamptz,
  add constraint arbolino_retencion_datos_check check (estado is distinct from 'retenida' or
    (referencia is not null and solicitud_id is not null and retencion_hasta is not null and
     porcentaje_pago is not null and importe_anticipo is not null and precio_total is not null and
     tarifa_entre_semana is not null and tarifa_fin_semana is not null and
     version_politicas is not null and version_privacidad is not null and aceptado_en is not null));
alter table public.reservas add constraint arbolino_no_solapamiento
  exclude using gist (alojamiento_id with =, daterange(fecha_entrada,fecha_salida,'[)') with &&)
  where (estado in ('retenida','confirmada'));

create function arbolino_interno.crear_reserva(
 p_solicitud uuid, p_alojamiento integer, p_entrada date, p_salida date,
 p_huespedes integer, p_nombre text, p_apellido text, p_email text, p_telefono text,
 p_porcentaje integer, p_total_esperado numeric, p_acepta_politicas boolean,
 p_acepta_privacidad boolean, p_version_politicas text, p_version_privacidad text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  a public.alojamientos%rowtype;
  r public.reservas%rowtype;
  c public.clientes%rowtype;
  v_cliente integer;
  v_hoy date := (clock_timestamp() at time zone 'America/Bogota')::date;
  v_ahora timestamptz;
  v_semana numeric;
  v_total numeric;
  v_fin numeric;
begin
  if p_solicitud is null or p_alojamiento is null or p_entrada is null or p_salida is null
    or p_entrada < v_hoy or p_entrada > v_hoy+365 or p_salida-p_entrada not between 1 and 30
    or p_salida > v_hoy+365 or p_huespedes is null or p_huespedes < 1
    or p_porcentaje is null or p_porcentaje not in (50,100) or p_total_esperado is null
    or p_total_esperado <= 0 or p_total_esperado = 'NaN'::numeric
    or p_acepta_politicas is distinct from true or p_acepta_privacidad is distinct from true
    or p_version_politicas is distinct from 'reserva-preview-2026-12-01'
    or p_version_privacidad is distinct from 'privacidad-preview-2026-12-01'
    or p_nombre is null or length(btrim(p_nombre)) not between 1 and 100
    or p_apellido is null or length(btrim(p_apellido)) not between 1 and 100
    or p_email is null or length(p_email)>150 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or p_telefono is null or p_telefono !~ '^[+][1-9][0-9]{7,14}$'
    or (p_telefono like '+57%' and length(p_telefono) <> 13)
  then raise exception using errcode='22023', message='DATOS_INVALIDOS'; end if;

  -- Serialize retries with the same request ID, even across accommodations.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_solicitud::text,0));
  select * into a from public.alojamientos where id=p_alojamiento for update;
  if not found or a.capacidad is null or p_huespedes > a.capacidad
    or a.precio_noche is null or a.precio_noche <= 0 then
    raise exception using errcode='22023',message='ALOJAMIENTO_O_CAPACIDAD_INVALIDA'; end if;
  v_ahora := clock_timestamp();
  select * into r from public.reservas where solicitud_id=p_solicitud;
  if found then
    select * into c from public.clientes where id=r.cliente_id;
    if r.alojamiento_id is distinct from p_alojamiento or r.fecha_entrada is distinct from p_entrada
      or r.fecha_salida is distinct from p_salida or r.huespedes is distinct from p_huespedes
      or r.porcentaje_pago is distinct from p_porcentaje or r.precio_total is distinct from p_total_esperado
      or c.nombre is distinct from btrim(p_nombre) or c.apellido is distinct from btrim(p_apellido)
      or c.email is distinct from lower(btrim(p_email)) or c.telefono is distinct from p_telefono
      or r.version_politicas is distinct from p_version_politicas
      or r.version_privacidad is distinct from p_version_privacidad
    then raise exception using errcode='22023',message='SOLICITUD_REUTILIZADA'; end if;
    if r.estado='retenida' and r.retencion_hasta<=v_ahora then
      raise exception using errcode='22023',message='RETENCION_VENCIDA'; end if;
    if r.estado not in ('retenida','confirmada') then
      raise exception using errcode='22023',message='SOLICITUD_NO_ACTIVA'; end if;
  else
    v_semana := coalesce(a.precio_noche_entre_semana,a.precio_noche);
    v_fin := a.precio_noche;
    select sum(case when extract(isodow from p_entrada+i) in (5,6,7)
      then v_fin else v_semana end) into v_total
      from pg_catalog.generate_series(0,p_salida-p_entrada-1) as g(i);
    if v_total is distinct from p_total_esperado then
      raise exception using errcode='22023',message='TARIFA_ACTUALIZADA'; end if;
    -- Expired holds no longer block a new request. Exclusion constraint also covers concurrent/direct writes.
    update public.reservas set estado='vencida' where alojamiento_id=p_alojamiento
      and estado='retenida' and retencion_hasta<=v_ahora;
    if exists(select 1 from public.reservas where alojamiento_id=p_alojamiento
      and estado in ('retenida','confirmada') and fecha_entrada<p_salida and fecha_salida>p_entrada)
    then raise exception using errcode='23P01',message='FECHAS_NO_DISPONIBLES'; end if;
    -- Do not merge unrelated guests solely on unverified email addresses.
    insert into public.clientes(nombre,apellido,email,telefono)
      values (btrim(p_nombre),btrim(p_apellido),lower(btrim(p_email)),p_telefono) returning id into v_cliente;
    insert into public.reservas(cliente_id,alojamiento_id,fecha_entrada,fecha_salida,huespedes,
      precio_total,estado,referencia,solicitud_id,retencion_hasta,porcentaje_pago,importe_anticipo,
      tarifa_entre_semana,tarifa_fin_semana,version_politicas,version_privacidad,aceptado_en)
      values(v_cliente,p_alojamiento,p_entrada,p_salida,p_huespedes,v_total,'retenida',
      pg_catalog.gen_random_uuid(),p_solicitud,v_ahora+interval '15 minutes',p_porcentaje,
      v_total*p_porcentaje/100,v_semana,v_fin,p_version_politicas,p_version_privacidad,v_ahora)
      returning * into r;
  end if;
  return pg_catalog.jsonb_build_object('referencia',r.referencia,'estado',r.estado,
    'total',r.precio_total,'importe_anticipo',r.importe_anticipo,'saldo',r.precio_total-r.importe_anticipo,
    'retencion_hasta',r.retencion_hasta);
end;
$$;
revoke all on function arbolino_interno.crear_reserva(uuid,integer,date,date,integer,text,text,text,text,integer,numeric,boolean,boolean,text,text) from public, anon, authenticated, service_role;
