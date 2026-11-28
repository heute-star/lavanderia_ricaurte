-- =====================================================================
-- Sistema Lavanderia Ricaurte. Base de datos completa.
-- Se puede ejecutar varias veces: crea lo que falta y actualiza las funciones.
-- Supabase, SQL Editor: pegar TODO y Run.
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  usuario text unique not null,
  nombre text not null,
  rol text not null default 'empleada' check (rol in ('empleada', 'admin')),
  sistema boolean not null default false,
  activo boolean not null default false,
  creado timestamptz not null default now()
);

create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  negocio text not null default 'Lavandería Ricaurte',
  direccion text not null default 'Av. Antonio Ricaurte y Beningo Vázquez, Centro de Ricaurte, Cuenca',
  telefono text not null default '2890 291',
  whatsapp text not null default '0983 092 619',
  horario text not null default 'Todos los días de 8:00 a 20:00',
  hora_cierre text not null default '20:00',
  pie_ticket text not null default 'Comprobante interno de recepción de ropa. Presenta este ticket para retirar tu ropa.',
  dias_sin_retirar int not null default 7
);
insert into public.config (id) values (1) on conflict (id) do nothing;

create table if not exists public.servicios (
  id bigint generated always as identity primary key,
  nombre text not null,
  unidad text not null check (unidad in ('kg', 'prenda', 'unidad')),
  precio numeric(10,2) not null check (precio >= 0),
  horas int not null default 24 check (horas between 1 and 720),
  promo_lleva int check (promo_lleva is null or promo_lleva >= 2),
  promo_paga int check (promo_paga is null or promo_paga >= 1),
  activo boolean not null default true,
  orden int not null default 0
);

create table if not exists public.clientes (
  cedula text primary key,
  nombre text not null,
  telefono text not null default '',
  email text not null default '',
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create table if not exists public.turnos (
  id bigint generated always as identity primary key,
  abierto timestamptz not null default now(),
  abierto_por uuid references public.perfiles(id),
  base numeric(10,2) not null default 0,
  cerrado timestamptz,
  cerrado_por uuid references public.perfiles(id),
  contado numeric(10,2),
  esperado numeric(10,2),
  diferencia numeric(10,2),
  deja numeric(10,2),
  nota text not null default ''
);
alter table public.turnos add column if not exists deja numeric(10,2);

create table if not exists public.ordenes (
  id bigint generated always as identity primary key,
  anio int not null,
  consecutivo int not null,
  numero text not null unique,
  creado timestamptz not null default now(),
  creado_por uuid references public.perfiles(id),
  cliente_cedula text references public.clientes(cedula),
  cliente_nombre text not null,
  cliente_telefono text not null default '',
  cliente_email text not null default '',
  items jsonb not null,
  total numeric(10,2) not null,
  prometido timestamptz not null,
  estado text not null default 'recibida' check (estado in ('recibida', 'lista', 'entregada', 'anulada')),
  lista_en timestamptz,
  lista_por uuid references public.perfiles(id),
  entregada_en timestamptz,
  entregada_por uuid references public.perfiles(id),
  anulada_en timestamptz,
  anulada_por uuid references public.perfiles(id),
  anulada_motivo text,
  notas text not null default '',
  folio_papel text not null default '',
  fotos text[] not null default '{}',
  turno_id bigint references public.turnos(id),
  unique (anio, consecutivo)
);
alter table public.ordenes add column if not exists registrada_en timestamptz;
alter table public.ordenes add column if not exists editada_en timestamptz;
alter table public.ordenes add column if not exists editada_por uuid references public.perfiles(id);

create table if not exists public.pagos (
  id bigint generated always as identity primary key,
  orden_id bigint not null references public.ordenes(id),
  monto numeric(10,2) not null,
  metodo text not null check (metodo in ('Efectivo', 'Transferencia', 'Deuna')),
  ref text not null default '',
  fecha timestamptz not null default now(),
  por uuid references public.perfiles(id),
  turno_id bigint references public.turnos(id)
);

create table if not exists public.gastos (
  id bigint generated always as identity primary key,
  fecha date not null,
  categoria text not null,
  descripcion text not null,
  monto numeric(10,2) not null check (monto > 0),
  metodo text not null check (metodo in ('Efectivo', 'Transferencia', 'Deuna')),
  de_caja boolean not null default false,
  turno_id bigint references public.turnos(id),
  por uuid references public.perfiles(id),
  creado timestamptz not null default now()
);

-- Busqueda sin importar tildes ni mayusculas
create or replace function public.sin_tildes(t text) returns text language sql immutable as $$
  select translate(lower(coalesce(t, '')), 'áéíóúüñàèìòùâêîôû', 'aeiouunaeiouaeiou')
$$;
alter table public.ordenes add column if not exists busqueda text generated always as (public.sin_tildes(
  cliente_nombre || ' ' || coalesce(cliente_cedula, '') || ' ' || cliente_telefono || ' ' || numero || ' ' || replace(numero, ' ', ''))) stored;
alter table public.clientes add column if not exists busqueda text generated always as (public.sin_tildes(
  nombre || ' ' || cedula || ' ' || telefono || ' ' || email)) stored;

create index if not exists ordenes_estado_idx on public.ordenes (estado);
create index if not exists ordenes_creado_idx on public.ordenes (creado);
create index if not exists ordenes_cedula_idx on public.ordenes (cliente_cedula);
create index if not exists pagos_orden_idx on public.pagos (orden_id);
create index if not exists pagos_fecha_idx on public.pagos (fecha);
create index if not exists gastos_fecha_idx on public.gastos (fecha);

-- ---------- Ayudas de permisos ----------

create or replace function public.yo() returns public.perfiles
language sql stable security definer set search_path = public as $$
  select * from public.perfiles where id = auth.uid() and activo
$$;
create or replace function public.es_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo)
$$;
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin')
$$;
create or replace function public.es_sistema() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and sistema)
$$;
create or replace function public.solo_mira() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin' and not sistema)
$$;
create or replace function public.hoy_ec() returns date
language sql stable as $$ select (now() at time zone 'America/Guayaquil')::date $$;
create or replace function public.fecha_ec(t timestamptz) returns date
language sql immutable as $$ select (t at time zone 'America/Guayaquil')::date $$;

-- ---------- Vista de ordenes con saldo ----------

drop view if exists public.ordenes_v;
create view public.ordenes_v with (security_invoker = true) as
select o.*,
  coalesce((select sum(p.monto) from public.pagos p where p.orden_id = o.id), 0)::numeric(10,2) as pagado,
  (o.total - coalesce((select sum(p.monto) from public.pagos p where p.orden_id = o.id), 0))::numeric(10,2) as saldo,
  (select nombre from public.perfiles where id = o.creado_por) as creado_por_nombre,
  (select nombre from public.perfiles where id = o.entregada_por) as entregada_por_nombre
from public.ordenes o;

-- ---------- Usuarios ----------

create or replace function public.nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  u text := lower(split_part(new.email, '@', 1));
  primero boolean := not exists (select 1 from public.perfiles where sistema);
begin
  insert into public.perfiles (id, usuario, nombre, rol, sistema, activo)
  values (new.id, u, coalesce(nullif(new.raw_user_meta_data->>'nombre', ''), u),
    case when primero and u = 'belen' then 'admin' else 'empleada' end,
    primero and u = 'belen', primero and u = 'belen');
  return new;
end $$;
drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users for each row execute function public.nuevo_usuario();

create or replace function public.hay_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where sistema and activo)
$$;

create or replace function public.configurar_usuario(p_id uuid, p_nombre text, p_rol text, p_activo boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_sistema() then raise exception 'Solo Belén puede configurar usuarios.'; end if;
  if p_rol not in ('empleada', 'admin') then raise exception 'Rol no válido.'; end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe el nombre.'; end if;
  if p_id = auth.uid() then
    update public.perfiles set nombre = trim(p_nombre) where id = p_id;
    return;
  end if;
  update public.perfiles set nombre = trim(p_nombre), rol = p_rol, activo = p_activo where id = p_id and not sistema;
  if not found then raise exception 'No encontré ese usuario.'; end if;
end $$;

create or replace function public.cambiar_clave_usuario(p_id uuid, p_clave text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.es_sistema() then raise exception 'Solo Belén puede cambiar contraseñas de otros.'; end if;
  if length(coalesce(p_clave, '')) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_clave, extensions.gen_salt('bf')), updated_at = now() where id = p_id;
  if not found then raise exception 'No encontré ese usuario.'; end if;
end $$;

-- ---------- Cedula ecuatoriana ----------

create or replace function public.cedula_valida(c text) returns boolean
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(c, ''), '\D', '', 'g'); s int := 0; v int; i int; prov int;
begin
  if length(d) = 13 then
    if right(d, 3) <> '001' then return false; end if;
    d := left(d, 10);
  end if;
  if length(d) <> 10 then return false; end if;
  prov := substr(d, 1, 2)::int;
  if not ((prov between 1 and 24) or prov = 30) then return false; end if;
  if substr(d, 3, 1)::int > 5 then return false; end if;
  for i in 1..9 loop
    v := substr(d, i, 1)::int * (case when i % 2 = 1 then 2 else 1 end);
    if v > 9 then v := v - 9; end if;
    s := s + v;
  end loop;
  return (10 - (s % 10)) % 10 = substr(d, 10, 1)::int;
end $$;

-- ---------- Turnos (caja) ----------

create or replace function public.turno_actual() returns public.turnos
language sql stable security definer set search_path = public as $$
  select * from public.turnos where cerrado is null order by id desc limit 1
$$;

create or replace function public.turno_para_operar() returns bigint
language plpgsql security definer set search_path = public as $$
declare t public.turnos; base numeric;
begin
  select * into t from public.turnos where cerrado is null order by id desc limit 1;
  if t.id is not null then
    if public.fecha_ec(t.abierto) < public.hoy_ec() then
      raise exception 'Hay un turno de otro día sin cerrar. Ciérralo contando la caja para seguir.';
    end if;
    return t.id;
  end if;
  select coalesce(deja, contado) into base from public.turnos where cerrado is not null order by cerrado desc limit 1;
  insert into public.turnos (abierto_por, base) values (auth.uid(), coalesce(base, 0)) returning id into t.id;
  return t.id;
end $$;

create or replace function public.resumen_turno(p_turno bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'base', t.base,
    'efectivo', coalesce((select sum(monto) from pagos where turno_id = t.id and metodo = 'Efectivo'), 0),
    'transferencia', coalesce((select sum(monto) from pagos where turno_id = t.id and metodo = 'Transferencia'), 0),
    'deuna', coalesce((select sum(monto) from pagos where turno_id = t.id and metodo = 'Deuna'), 0),
    'gastos_caja', coalesce((select sum(monto) from gastos where turno_id = t.id and de_caja), 0),
    'ordenes', (select count(*) from ordenes where turno_id = t.id),
    'esperado', t.base
      + coalesce((select sum(monto) from pagos where turno_id = t.id and metodo = 'Efectivo'), 0)
      - coalesce((select sum(monto) from gastos where turno_id = t.id and de_caja), 0)
  ) from turnos t where t.id = p_turno
$$;

drop function if exists public.cerrar_turno(numeric, text);
create or replace function public.cerrar_turno(p_contado numeric, p_nota text, p_deja numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.turnos; esp numeric; dif numeric; dj numeric;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  select * into t from public.turnos where cerrado is null order by id desc limit 1 for update;
  if t.id is null then raise exception 'No hay un turno abierto.'; end if;
  if p_contado is null or p_contado < 0 then raise exception 'Escribe cuánto efectivo contaste.'; end if;
  dj := round(coalesce(p_deja, p_contado), 2);
  if dj < 0 or dj > p_contado then raise exception 'Lo que se deja en la caja no puede ser mayor a lo contado.'; end if;
  esp := (public.resumen_turno(t.id)->>'esperado')::numeric;
  dif := round(p_contado - esp, 2);
  if abs(dif) >= 0.01 and length(trim(coalesce(p_nota, ''))) < 3 then
    raise exception 'La caja no cuadra. Explica la diferencia en la nota.';
  end if;
  update public.turnos set cerrado = now(), cerrado_por = auth.uid(), contado = p_contado,
    esperado = esp, diferencia = dif, deja = dj, nota = trim(coalesce(p_nota, ''))
  where id = t.id;
  return jsonb_build_object('esperado', esp, 'contado', p_contado, 'diferencia', dif, 'deja', dj, 'retiro', round(p_contado - dj, 2));
end $$;

-- ---------- Ordenes ----------

-- Si la hora prometida cae con el local cerrado, pasa al dia siguiente a las 10:00
create or replace function public.hora_entrega(t timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare loc timestamp := t at time zone 'America/Guayaquil';
  cierre int := coalesce(nullif(split_part((select hora_cierre from config where id = 1), ':', 1), '')::int, 20);
begin
  if extract(hour from loc) >= cierre then loc := date_trunc('day', loc) + interval '1 day 10 hours';
  elsif extract(hour from loc) < 8 then loc := date_trunc('day', loc) + interval '10 hours';
  end if;
  return loc at time zone 'America/Guayaquil';
end $$;

-- Calcula los servicios con los precios guardados (nunca con lo que manda el celular)
create or replace function public.calcular_items(p_items jsonb, out items jsonb, out total numeric, out horas int)
language plpgsql stable security definer set search_path = public as $$
declare it jsonb; sv public.servicios; cant numeric; bruto numeric; descu numeric; grupos int;
begin
  items := '[]'::jsonb; total := 0; horas := 0;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    cant := (it->>'cant')::numeric;
    if cant is null or cant <= 0 then continue; end if;
    select * into sv from public.servicios s where s.id = (it->>'servicio_id')::bigint and s.activo;
    if sv.id is null then raise exception 'Uno de los servicios ya no está disponible.'; end if;
    if sv.unidad <> 'kg' and cant <> trunc(cant) then raise exception 'Las prendas y unidades van en números enteros.'; end if;
    bruto := round(cant * sv.precio, 2);
    descu := 0;
    if sv.promo_lleva is not null and sv.unidad <> 'kg' then
      grupos := floor(cant / sv.promo_lleva);
      descu := round(grupos * (sv.promo_lleva - sv.promo_paga) * sv.precio, 2);
    end if;
    items := items || jsonb_build_object('servicio_id', sv.id, 'nombre', sv.nombre, 'unidad', sv.unidad,
      'cant', cant, 'precio', sv.precio, 'bruto', bruto, 'descuento', descu,
      'promo', case when sv.promo_lleva is null then null else sv.promo_paga || 'x' || sv.promo_lleva end);
    total := total + bruto - descu;
    horas := greatest(horas, sv.horas);
  end loop;
  if jsonb_array_length(items) = 0 then raise exception 'Agrega al menos un servicio.'; end if;
  total := round(total, 2);
end $$;

create or replace function public.crear_orden(p jsonb) returns public.ordenes
language plpgsql security definer set search_path = public as $$
declare
  yo public.perfiles := public.yo();
  ced text := regexp_replace(coalesce(p->>'cedula', ''), '\D', '', 'g');
  nom text := regexp_replace(trim(coalesce(p->>'nombre', '')), '\s+', ' ', 'g');
  tel text := trim(coalesce(p->>'telefono', ''));
  mail text := lower(trim(coalesce(p->>'email', '')));
  calc record; t_id bigint; a int; c int; o public.ordenes;
  modo text := coalesce(p->'pago'->>'modo', 'todo');
  metodo text := coalesce(nullif(p->'pago'->>'metodo', ''), 'Efectivo');
  abono numeric;
  momento timestamptz := now();
  folio text := trim(coalesce(p->>'folio', ''));
begin
  if yo.id is null then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;

  -- orden anotada en la libreta cuando no habia internet: se guarda con su hora real
  if nullif(p->>'fecha_libreta', '') is not null then
    momento := (p->>'fecha_libreta')::timestamptz;
    if folio = '' then raise exception 'Escribe el número de la libreta.'; end if;
    if momento > now() then raise exception 'La hora de la libreta no puede ser futura.'; end if;
    if momento < now() - interval '7 days' then raise exception 'Solo se pueden pasar órdenes de la libreta de los últimos 7 días.'; end if;
  end if;

  -- cliente
  if ced ~ '^0{1,3}$' then
    ced := null;
    if nom = '' then nom := 'Consumidor final'; end if;
    mail := '';
    if tel <> '' and length(regexp_replace(tel, '\D', '', 'g')) not between 9 and 13 then raise exception 'Revisa el celular del cliente.'; end if;
  else
    if not public.cedula_valida(ced) then raise exception 'Revisa la cédula. Debe tener 10 números, o 13 si es RUC. Si no tiene, escribe 0.'; end if;
    if length(nom) < 5 or position(' ' in nom) = 0 then raise exception 'Escribe el nombre completo del cliente.'; end if;
    if length(regexp_replace(tel, '\D', '', 'g')) not between 9 and 13 then raise exception 'Escribe el celular del cliente.'; end if;
    if mail <> '' and mail !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Revisa el correo electrónico.'; end if;
    insert into public.clientes (cedula, nombre, telefono, email) values (ced, nom, tel, mail)
    on conflict (cedula) do update set nombre = excluded.nombre, telefono = excluded.telefono,
      email = case when excluded.email <> '' then excluded.email else public.clientes.email end, actualizado = now();
  end if;

  select * into calc from public.calcular_items(p->'items');
  t_id := public.turno_para_operar();

  -- numero por anio: 26 0001
  a := extract(year from (momento at time zone 'America/Guayaquil'))::int;
  perform pg_advisory_xact_lock(7300 + a);
  select coalesce(max(consecutivo), 0) + 1 into c from public.ordenes where anio = a;

  insert into public.ordenes (anio, consecutivo, numero, creado, registrada_en, creado_por, cliente_cedula, cliente_nombre, cliente_telefono,
    cliente_email, items, total, prometido, notas, folio_papel, fotos, turno_id)
  values (a, c, lpad((a % 100)::text, 2, '0') || ' ' || lpad(c::text, 4, '0'), momento, now(), yo.id, ced, nom, tel, mail, calc.items,
    calc.total, public.hora_entrega(momento + make_interval(hours => calc.horas)), trim(coalesce(p->>'notas', '')), folio,
    coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'fotos', '[]'::jsonb)) x), '{}'), t_id)
  returning * into o;

  -- pago inicial
  if metodo not in ('Efectivo', 'Transferencia', 'Deuna') then raise exception 'Forma de pago no válida.'; end if;
  if modo = 'todo' then
    if o.total > 0 then insert into public.pagos (orden_id, monto, metodo, ref, fecha, por, turno_id) values (o.id, o.total, metodo, coalesce(p->'pago'->>'ref', ''), momento, yo.id, t_id); end if;
  elsif modo = 'abono' then
    abono := (p->'pago'->>'monto')::numeric;
    if abono is null or abono <= 0 then raise exception 'Escribe el monto del abono.'; end if;
    if abono >= o.total then raise exception 'El abono es igual o mayor al total. Elige Pagado.'; end if;
    insert into public.pagos (orden_id, monto, metodo, ref, fecha, por, turno_id) values (o.id, round(abono, 2), metodo, coalesce(p->'pago'->>'ref', ''), momento, yo.id, t_id);
  elsif modo <> 'despues' then
    raise exception 'Modo de pago no válido.';
  end if;
  return o;
end $$;

-- Corregir servicios y notas de una orden que aun no se entrega
create or replace function public.editar_orden(p_orden bigint, p jsonb) returns numeric
language plpgsql security definer set search_path = public as $$
declare o record; calc record; t_id bigint; devuelto numeric := 0; r record; falta numeric;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;
  perform 1 from public.ordenes where id = p_orden for update;
  select * into o from public.ordenes_v where id = p_orden;
  if o.id is null then raise exception 'No encontré la orden.'; end if;
  if o.estado not in ('recibida', 'lista') then raise exception 'Solo se corrigen órdenes que no se han entregado.'; end if;
  select * into calc from public.calcular_items(p->'items');
  update public.ordenes set items = calc.items, total = calc.total, notas = trim(coalesce(p->>'notas', notas)),
    editada_en = now(), editada_por = auth.uid()
  where id = p_orden;
  -- si ya pago mas que el nuevo total, se devuelve la diferencia
  if o.pagado > calc.total then
    falta := o.pagado - calc.total;
    t_id := public.turno_para_operar();
    for r in select metodo, sum(monto) as m from public.pagos where orden_id = p_orden group by metodo having sum(monto) > 0
      order by case when metodo = 'Efectivo' then 0 else 1 end loop
      exit when falta <= 0;
      insert into public.pagos (orden_id, monto, metodo, ref, por, turno_id) values (p_orden, -least(r.m, falta), r.metodo, 'Devolución por corrección', auth.uid(), t_id);
      devuelto := devuelto + least(r.m, falta);
      falta := falta - least(r.m, falta);
    end loop;
  end if;
  return devuelto;
end $$;

create or replace function public.cobrar(p_orden bigint, p_monto numeric, p_metodo text, p_ref text default '')
returns void language plpgsql security definer set search_path = public as $$
declare o record; t_id bigint;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;
  select * into o from public.ordenes_v where id = p_orden;
  if o.id is null then raise exception 'No encontré la orden.'; end if;
  if o.estado = 'anulada' then raise exception 'La orden está anulada.'; end if;
  if p_metodo not in ('Efectivo', 'Transferencia', 'Deuna') then raise exception 'Forma de pago no válida.'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Escribe el monto.'; end if;
  if round(p_monto, 2) > o.saldo then raise exception 'El monto es mayor al saldo.'; end if;
  t_id := public.turno_para_operar();
  insert into public.pagos (orden_id, monto, metodo, ref, por, turno_id) values (p_orden, round(p_monto, 2), p_metodo, coalesce(p_ref, ''), auth.uid(), t_id);
end $$;

create or replace function public.marcar_lista(p_orden bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;
  update public.ordenes set estado = 'lista', lista_en = now(), lista_por = auth.uid() where id = p_orden and estado = 'recibida';
  if not found then raise exception 'Esta orden ya no está en Recibida.'; end if;
end $$;

create or replace function public.entregar(p_orden bigint, p_metodo text default 'Efectivo', p_ref text default '')
returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;
  perform 1 from public.ordenes where id = p_orden for update;
  select * into o from public.ordenes_v where id = p_orden;
  if o.id is null then raise exception 'No encontré la orden.'; end if;
  if o.estado <> 'lista' then raise exception 'Primero marca la orden como lista.'; end if;
  if o.saldo > 0 then perform public.cobrar(p_orden, o.saldo, p_metodo, p_ref); end if;
  update public.ordenes set estado = 'entregada', entregada_en = now(), entregada_por = auth.uid() where id = p_orden;
end $$;

create or replace function public.anular(p_orden bigint, p_motivo text) returns numeric
language plpgsql security definer set search_path = public as $$
declare o record; t_id bigint; r record; devuelto numeric := 0;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if public.solo_mira() then raise exception 'Esta cuenta solo puede consultar.'; end if;
  if length(trim(coalesce(p_motivo, ''))) < 4 then raise exception 'Escribe el motivo de la anulación.'; end if;
  select * into o from public.ordenes_v where id = p_orden;
  if o.id is null then raise exception 'No encontré la orden.'; end if;
  if o.estado = 'anulada' then raise exception 'La orden ya está anulada.'; end if;
  if o.estado = 'entregada' and not public.es_sistema() then raise exception 'Una orden entregada solo la puede anular Belén.'; end if;
  if o.pagado > 0 then
    t_id := public.turno_para_operar();
    for r in select metodo, sum(monto) as m from public.pagos where orden_id = p_orden group by metodo having sum(monto) > 0 loop
      insert into public.pagos (orden_id, monto, metodo, ref, por, turno_id) values (p_orden, -r.m, r.metodo, 'Devolución por anulación', auth.uid(), t_id);
      devuelto := devuelto + r.m;
    end loop;
  end if;
  update public.ordenes set estado = 'anulada', anulada_en = now(), anulada_por = auth.uid(), anulada_motivo = trim(p_motivo) where id = p_orden;
  return devuelto;
end $$;

-- ---------- Gastos ----------

create or replace function public.categorias_gasto() returns text[]
language sql stable security definer set search_path = public as $$
  select case when public.es_admin()
    then array['Luz (corriente)', 'Agua', 'Gas', 'Sueldos', 'Arriendo', 'Productos de lavado', 'Otros']
    else array['Productos de lavado', 'Insumos del servicio', 'Otros menores'] end
$$;

create or replace function public.registrar_gasto(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare cat text := p->>'categoria'; monto numeric := (p->>'monto')::numeric; de_caja boolean; t_id bigint;
  metodo text := coalesce(nullif(p->>'metodo', ''), 'Efectivo'); f date;
begin
  if not public.es_activo() then raise exception 'Sesión no válida.'; end if;
  if not (cat = any (public.categorias_gasto())) then raise exception 'Elige la categoría del gasto.'; end if;
  if length(trim(coalesce(p->>'descripcion', ''))) < 3 then raise exception 'Describe el gasto.'; end if;
  if monto is null or monto <= 0 then raise exception 'Escribe el monto.'; end if;
  if metodo not in ('Efectivo', 'Transferencia', 'Deuna') then raise exception 'Forma de pago no válida.'; end if;
  de_caja := not public.es_admin();
  if de_caja then metodo := 'Efectivo'; t_id := public.turno_para_operar(); end if;
  f := coalesce((p->>'fecha')::date, public.hoy_ec());
  if f > public.hoy_ec() then raise exception 'La fecha no puede ser futura.'; end if;
  insert into public.gastos (fecha, categoria, descripcion, monto, metodo, de_caja, turno_id, por)
  values (f, cat, trim(p->>'descripcion'), round(monto, 2), metodo, de_caja, t_id, auth.uid());
end $$;

-- ---------- Tablero de administracion ----------

create or replace function public.resumen(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb; anual boolean := (p_hasta - p_desde) > 62;
begin
  if not public.es_admin() then raise exception 'Solo administración.'; end if;
  select jsonb_build_object(
    'cobrado', coalesce((select sum(monto) from pagos where fecha_ec(fecha) between p_desde and p_hasta), 0),
    'gastos', coalesce((select sum(monto) from gastos where fecha between p_desde and p_hasta), 0),
    'ordenes', (select count(*) from ordenes where estado <> 'anulada' and fecha_ec(creado) between p_desde and p_hasta),
    'sin_cedula', (select count(*) from ordenes where estado <> 'anulada' and cliente_cedula is null and fecha_ec(creado) between p_desde and p_hasta),
    'por_metodo', coalesce((select jsonb_object_agg(metodo, s) from (select metodo, sum(monto) s from pagos where fecha_ec(fecha) between p_desde and p_hasta group by metodo) x), '{}'),
    'por_categoria', coalesce((select jsonb_object_agg(categoria, s) from (select categoria, sum(monto) s from gastos where fecha between p_desde and p_hasta group by categoria) x), '{}'),
    'por_empleada', coalesce((select jsonb_agg(jsonb_build_object('nombre', pf.nombre, 'ordenes', coalesce(o.n, 0), 'cobrado', coalesce(pg.s, 0)) order by coalesce(pg.s, 0) desc)
        from perfiles pf
        left join (select creado_por, count(*) n from ordenes where estado <> 'anulada' and fecha_ec(creado) between p_desde and p_hasta group by 1) o on o.creado_por = pf.id
        left join (select por, sum(monto) s from pagos where fecha_ec(fecha) between p_desde and p_hasta group by 1) pg on pg.por = pf.id
        where coalesce(o.n, 0) > 0 or coalesce(pg.s, 0) <> 0), '[]'),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'v', v) order by k) from (
        select case when anual then to_char(fecha_ec(fecha), 'YYYY-MM') else to_char(fecha_ec(fecha), 'YYYY-MM-DD') end k, sum(monto) v
        from pagos where fecha_ec(fecha) between p_desde and p_hasta group by 1) s), '[]'),
    'por_cobrar', coalesce((select sum(saldo) from ordenes_v where estado in ('recibida', 'lista') and saldo > 0), 0),
    'por_cobrar_n', (select count(*) from ordenes_v where estado in ('recibida', 'lista') and saldo > 0),
    'sin_retirar_n', (select count(*) from ordenes where estado = 'lista' and lista_en < now() - make_interval(days => (select dias_sin_retirar from config where id = 1))),
    'hoy', hoy_ec()
  ) into res;
  return res;
end $$;

-- ---------- Seguridad ----------
-- Todos los usuarios activos leen ordenes, clientes y servicios.
-- Gastos y cierres de caja: solo administracion (cada empleada ve solo los gastos que ella registro).
-- Todo lo que cambia datos pasa por las funciones de arriba.

alter table public.perfiles enable row level security;
alter table public.config enable row level security;
alter table public.servicios enable row level security;
alter table public.clientes enable row level security;
alter table public.turnos enable row level security;
alter table public.ordenes enable row level security;
alter table public.pagos enable row level security;
alter table public.gastos enable row level security;

drop policy if exists leer on public.perfiles;
create policy leer on public.perfiles for select using (public.es_activo() or id = auth.uid());
drop policy if exists leer on public.config;
create policy leer on public.config for select using (public.es_activo());
drop policy if exists editar on public.config;
create policy editar on public.config for update using (public.es_sistema()) with check (public.es_sistema());
drop policy if exists leer on public.servicios;
create policy leer on public.servicios for select using (public.es_activo());
drop policy if exists crear on public.servicios;
create policy crear on public.servicios for insert with check (public.es_sistema());
drop policy if exists editar on public.servicios;
create policy editar on public.servicios for update using (public.es_sistema()) with check (public.es_sistema());
drop policy if exists leer on public.clientes;
create policy leer on public.clientes for select using (public.es_activo());
drop policy if exists leer on public.turnos;
create policy leer on public.turnos for select using (public.es_admin());
drop policy if exists leer on public.ordenes;
create policy leer on public.ordenes for select using (public.es_activo());
drop policy if exists leer on public.pagos;
create policy leer on public.pagos for select using (public.es_activo());
drop policy if exists leer on public.gastos;
create policy leer on public.gastos for select using (public.es_admin() or (public.es_activo() and por = auth.uid()));

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select on public.perfiles, public.config, public.servicios, public.clientes, public.turnos,
  public.ordenes, public.pagos, public.gastos, public.ordenes_v to authenticated;
grant update on public.config to authenticated;
grant insert, update on public.servicios to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke execute on all functions in schema public from anon, public;
grant execute on function public.hay_admin() to anon, authenticated;
grant execute on function
  public.es_activo(), public.es_admin(), public.es_sistema(), public.solo_mira(), public.yo(), public.hoy_ec(), public.fecha_ec(timestamptz),
  public.sin_tildes(text), public.cedula_valida(text), public.turno_actual(), public.resumen_turno(bigint), public.cerrar_turno(numeric, text, numeric),
  public.crear_orden(jsonb), public.editar_orden(bigint, jsonb), public.cobrar(bigint, numeric, text, text), public.marcar_lista(bigint),
  public.entregar(bigint, text, text), public.anular(bigint, text), public.categorias_gasto(),
  public.registrar_gasto(jsonb), public.resumen(date, date), public.configurar_usuario(uuid, text, text, boolean),
  public.cambiar_clave_usuario(uuid, text)
to authenticated;
revoke execute on function public.turno_para_operar() from authenticated;
revoke execute on function public.nuevo_usuario() from authenticated;
revoke execute on function public.hora_entrega(timestamptz) from authenticated;
revoke execute on function public.calcular_items(jsonb) from authenticated;

-- ---------- Fotos de la ropa (almacenamiento privado) ----------

insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false) on conflict (id) do nothing;
drop policy if exists fotos_subir on storage.objects;
create policy fotos_subir on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.es_activo());
drop policy if exists fotos_ver on storage.objects;
create policy fotos_ver on storage.objects for select to authenticated using (bucket_id = 'fotos' and public.es_activo());

-- ---------- Servicios de ejemplo (solo si no hay ninguno) ----------

insert into public.servicios (nombre, unidad, precio, horas, promo_lleva, promo_paga, orden)
select * from (values
  ('Lavado', 'kg', 0.90, 24, null::int, null::int, 1),
  ('Secado', 'kg', 0.70, 12, null, null, 2),
  ('Lavado en seco', 'prenda', 3.50, 72, 3, 2, 3),
  ('Edredón grande', 'unidad', 6.00, 48, null, null, 4)
) v where not exists (select 1 from public.servicios);
