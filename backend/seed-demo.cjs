const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const DATABASE_URL = process.env.DATABASE_URL;
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo1234!';

if (!DATABASE_URL) {
  console.error('Missing DATABASE_URL');
  process.exit(1);
}

const ids = {
  plan: '10000000-0000-4000-8000-000000000001',
  club: '10000000-0000-4000-8000-000000000010',
  superadmin: '10000000-0000-4000-8000-000000000101',
  adminClub: '10000000-0000-4000-8000-000000000102',
  coach: '10000000-0000-4000-8000-000000000103',
  parent: '10000000-0000-4000-8000-000000000104',
  venueAdmin: '10000000-0000-4000-8000-000000000105',
  jefatura: '10000000-0000-4000-8000-000000000106',
  ligaUser: '10000000-0000-4000-8000-000000000107',
  teamU12: '10000000-0000-4000-8000-000000000201',
  teamU15: '10000000-0000-4000-8000-000000000202',
  playerA: '10000000-0000-4000-8000-000000000301',
  playerB: '10000000-0000-4000-8000-000000000302',
  venue: '10000000-0000-4000-8000-000000000401',
  court: '10000000-0000-4000-8000-000000000402',
  league: '10000000-0000-4000-8000-000000000501',
};

const users = [
  { id: ids.superadmin, email: 'demo.superadmin@fichaje.local', rol: 'superadmin', nombre: 'Sofia', apellido: 'Superadmin' },
  { id: ids.adminClub, email: 'demo.club@fichaje.local', rol: 'admin_club', nombre: 'Camilo', apellido: 'Admin Club', club_id: ids.club },
  { id: ids.coach, email: 'demo.coach@fichaje.local', rol: 'entrenador', nombre: 'Natalia', apellido: 'Coach', club_id: ids.club },
  { id: ids.parent, email: 'demo.padre@fichaje.local', rol: 'padre', nombre: 'Andres', apellido: 'Acudiente', club_id: ids.club, deportista_id: ids.playerA },
  { id: ids.venueAdmin, email: 'demo.escenario@fichaje.local', rol: 'escenario_deportivo', nombre: 'Valeria', apellido: 'Escenario' },
  { id: ids.jefatura, email: 'demo.jefatura@fichaje.local', rol: 'jefatura', nombre: 'Mariana', apellido: 'Jefatura' },
  { id: ids.ligaUser, email: 'demo.liga@fichaje.local', rol: 'liga', nombre: 'Diego', apellido: 'Liga', liga_id: ids.league },
];

async function upsertUser(client, user, passwordHash) {
  await client.query(
    `
    insert into auth.users (
      id, aud, role, email, encrypted_password, email_confirmed_at, confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    values (
      $1, 'authenticated', 'authenticated', $2, $3, now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, $4::jsonb, now(), now()
    )
    on conflict (id) do update set
      email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = now(),
      confirmed_at = now(),
      raw_user_meta_data = excluded.raw_user_meta_data,
      updated_at = now()
    `,
    [
      user.id,
      user.email,
      passwordHash,
      JSON.stringify({ nombre: user.nombre, apellido: user.apellido, rol: user.rol, club_id: user.club_id || null, liga_id: user.liga_id || null }),
    ],
  );

  await client.query(
    `
    insert into public.perfiles (
      id, email, rol, club_id, liga_id, deportista_id, nombre, apellido, estado, created_at
    )
    values ($1, $2, $3::public.user_role, $4, $5, $6, $7, $8, 'activo', now())
    on conflict (id) do update set
      email = excluded.email,
      rol = excluded.rol,
      club_id = excluded.club_id,
      liga_id = excluded.liga_id,
      deportista_id = excluded.deportista_id,
      nombre = excluded.nombre,
      apellido = excluded.apellido,
      estado = 'activo'
    `,
    [user.id, user.email, user.rol, user.club_id || null, user.liga_id || null, user.deportista_id || null, user.nombre, user.apellido],
  );
}

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  try {
    await client.query('begin');

    const deporte = await client.query("select id from public.deportes where lower(nombre) like '%baloncesto%' order by created_at limit 1");
    const deporteId = deporte.rows[0]?.id || null;

    await client.query(
      `
      insert into public.planes_suscripcion (
        id, nombre, descripcion, precio, estado, limite_equipos, limite_jugadores, limite_usuarios, modulos_activos, comision
      )
      values (
        $1, 'Demo Pro', 'Plan demo con todos los modulos activos', 0, true, -1, -1, -1,
        $2::jsonb, 0
      )
      on conflict (id) do update set
        nombre = excluded.nombre,
        descripcion = excluded.descripcion,
        estado = true,
        modulos_activos = excluded.modulos_activos
      `,
      [ids.plan, JSON.stringify(['admin_club', 'equipos', 'entrenadores', 'cartera', 'reserva_escenarios', 'logistica', 'direccion_deportiva', 'juegos_amistosos', 'pqrs', 'comunicaciones'])],
    );

    await client.query(
      `
      insert into public.clubes (
        id, nombre, email_corporativo, telefono, direccion, pais, ciudad, deporte_id, estado,
        color_principal, descripcion, moneda, zona_horaria, plan_id, nit, modulos_personalizados, theme
      )
      values (
        $1, 'Promesas Demo Club', 'demo.club@fichaje.local', '+57 300 000 0000',
        'Unidad Deportiva Demo', 'Colombia', 'Pereira', $2, 'activo', '#bd0f10',
        'Club de muestra para explorar Fichaje en local.', 'COP - Peso Colombiano',
        'Colombia (UTC-5)', $3, '900000001-0', $4::jsonb, '{}'::jsonb
      )
      on conflict (id) do update set
        nombre = excluded.nombre,
        email_corporativo = excluded.email_corporativo,
        telefono = excluded.telefono,
        direccion = excluded.direccion,
        pais = excluded.pais,
        ciudad = excluded.ciudad,
        deporte_id = excluded.deporte_id,
        estado = 'activo',
        plan_id = excluded.plan_id,
        modulos_personalizados = excluded.modulos_personalizados
      `,
      [ids.club, deporteId, ids.plan, JSON.stringify(['admin_club', 'equipos', 'entrenadores', 'cartera', 'reserva_escenarios', 'logistica', 'direccion_deportiva', 'juegos_amistosos', 'pqrs', 'comunicaciones'])],
    );

    await client.query(
      `
      insert into public.ligas (id, nombre, deporte_id, presidente, secretario, direccion, correo, telefono)
      values ($1, 'Liga Demo Risaralda', $2, 'Diego Liga', 'Laura Secretaria', 'Coliseo Demo', 'demo.liga@fichaje.local', '+57 311 000 0000')
      on conflict (id) do update set
        nombre = excluded.nombre,
        deporte_id = excluded.deporte_id,
        presidente = excluded.presidente,
        secretario = excluded.secretario,
        correo = excluded.correo
      `,
      [ids.league, deporteId],
    );

    for (const user of users.filter((item) => item.rol !== 'padre')) {
      await upsertUser(client, user, passwordHash);
    }

    await client.query(
      `
      insert into public.equipos (
        id, club_id, nombre, categoria, descripcion, nivel_habilidad, edad_minima, edad_maxima,
        capacidad_maxima, dias_entrenamiento, hora_inicio, hora_fin, codigo, coordinador_id, estado
      )
      values
        ($1, $3, 'Sub 12 Mixto', 'Formacion', 'Equipo de fundamentacion tecnica.', 'Principiante', 9, 12, 24, array['Lunes','Miercoles'], '16:00', '18:00', 'U12-DEMO', $4, 'activo'),
        ($2, $3, 'Sub 15 Competitivo', 'Competencia', 'Equipo competitivo con calendario activo.', 'Competitivo', 13, 15, 22, array['Martes','Jueves'], '17:00', '19:00', 'U15-DEMO', $4, 'activo')
      on conflict (id) do update set
        nombre = excluded.nombre,
        descripcion = excluded.descripcion,
        coordinador_id = excluded.coordinador_id,
        estado = 'activo'
      `,
      [ids.teamU12, ids.teamU15, ids.club, ids.adminClub],
    );

    await client.query(
      `
      insert into public.deportistas (
        id, club_id, equipo_id, tipo_documento, numero_documento, nombre_completo, apellidos,
        genero, fecha_nacimiento, eps, celular_deportista, email_deportista, colegio,
        tutor_nombre, tutor_apellidos, tutor_celular, tutor_email, emergencia_nombre,
        emergencia_celular, municipio, barrio, direccion, acepta_terminos, estado, dorsal, estatura, peso, rh
      )
      values
        ($1, $3, $4, 'TI', '100000001', 'Mateo', 'Rios Demo', 'Masculino', '2013-04-12', 'Sura', '3001000001', 'mateo.demo@fichaje.local', 'Colegio Demo', 'Andres', 'Acudiente', '3002000001', 'demo.padre@fichaje.local', 'Carolina Rios', '3003000001', 'Pereira', 'Centro', 'Calle Demo 1', true, 'activo', 7, 1.48, 42, 'O+'),
        ($2, $3, $5, 'TI', '100000002', 'Luciana', 'Gomez Demo', 'Femenino', '2011-09-20', 'Nueva EPS', '3001000002', 'luciana.demo@fichaje.local', 'Colegio Demo', 'Patricia', 'Demo', '3002000002', 'patricia.demo@fichaje.local', 'Jorge Gomez', '3003000002', 'Pereira', 'Cuba', 'Calle Demo 2', true, 'activo', 11, 1.57, 49, 'A+')
      on conflict (id) do update set
        club_id = excluded.club_id,
        equipo_id = excluded.equipo_id,
        nombre_completo = excluded.nombre_completo,
        apellidos = excluded.apellidos,
        estado = 'activo'
      `,
      [ids.playerA, ids.playerB, ids.club, ids.teamU12, ids.teamU15],
    );

    await upsertUser(client, users.find((item) => item.rol === 'padre'), passwordHash);

    await client.query(
      `
      insert into public.escenarios (
        id, nombre, direccion, administrador_id, gestor_id, telefono, correo, deporte,
        deporte_id, capacidad, responsable_nombre, supervisor_nombre, supervisor_correo,
        supervisor_area, descripcion, permite_clubes, permite_deportistas
      )
      values (
        $1, 'Coliseo Demo Promesas', 'Unidad Deportiva Demo - Cancha Central', $2, $2,
        '+57 302 000 0000', 'demo.escenario@fichaje.local', 'Baloncesto', $3, 120,
        'Valeria Escenario', 'Mariana Jefatura', 'demo.jefatura@fichaje.local',
        'Deportes', 'Escenario de muestra para reservas y control operativo.', true, true
      )
      on conflict (id) do update set
        nombre = excluded.nombre,
        administrador_id = excluded.administrador_id,
        gestor_id = excluded.gestor_id,
        capacidad = excluded.capacidad
      `,
      [ids.venue, ids.venueAdmin, deporteId],
    );

    await client.query(
      `
      insert into public.escenario_canchas (id, escenario_id, nombre, descripcion)
      values ($1, $2, 'Cancha Central', 'Cancha principal del coliseo demo')
      on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion
      `,
      [ids.court, ids.venue],
    );

    await client.query(
      `
      insert into public.reserva_escenario (
        id, escenario_id, cliente_id, tipo_reserva, deportista_id, equipo_id, fecha,
        hora_inicio, hora_fin, estado, monto_total, cancha_id, codigo_seguimiento
      )
      values
        ('10000000-0000-4000-8000-000000000601', $1, $2, 'equipo', null, $3, current_date + interval '1 day', '16:00', '18:00', 'aprobada', 0, $4, 'DEMO-RES-001'),
        ('10000000-0000-4000-8000-000000000602', $1, $5, 'deportista', $6, null, current_date + interval '2 days', '09:00', '10:00', 'pendiente', 25000, $4, 'DEMO-RES-002')
      on conflict (id) do update set
        fecha = excluded.fecha,
        estado = excluded.estado,
        monto_total = excluded.monto_total
      `,
      [ids.venue, ids.adminClub, ids.teamU12, ids.court, ids.parent, ids.playerA],
    );

    await client.query(
      `
      insert into public.cartera (id, club_id, deportista_id, titulo, monto, fecha_vencimiento, estado)
      values
        ('10000000-0000-4000-8000-000000000701', $1, $2, 'Mensualidad Julio Demo', 120000, current_date + interval '5 days', 'pendiente'),
        ('10000000-0000-4000-8000-000000000702', $1, $3, 'Inscripcion Torneo Demo', 85000, current_date - interval '3 days', 'vencido')
      on conflict (id) do update set
        monto = excluded.monto,
        fecha_vencimiento = excluded.fecha_vencimiento,
        estado = excluded.estado
      `,
      [ids.club, ids.playerA, ids.playerB],
    );

    await client.query(
      `
      insert into public.planificaciones (
        id, club_id, equipo_id, titulo, fecha, hora, periodo, semana_no, sesion_no,
        descripcion, objetivos, fase_calentamiento, fase_principal, fase_vuelta_calma, notas_generales
      )
      values (
        '10000000-0000-4000-8000-000000000801', $1, $2, 'Fundamentos de pase y ocupacion de espacios',
        current_date + interval '1 day', '16:00', 'Pretemporada', 1, 1,
        'Sesion demo para observar el modulo de planificacion.',
        '["Tecnica de pase", "Toma de decision", "Trabajo cooperativo"]'::jsonb,
        '{"description":"Movilidad articular y activacion con balon","tasks":["Rondo 4v1","Carrera suave"]}'::jsonb,
        '{"description":"Circuito de pase, recepcion y finalizacion","tasks":["Pases en triangulo","Finalizacion 3v2"]}'::jsonb,
        '{"description":"Estiramientos y retroalimentacion","tasks":["Vuelta a la calma","Charla corta"]}'::jsonb,
        'Datos creados por seed-demo.cjs'
      )
      on conflict (id) do update set fecha = excluded.fecha, hora = excluded.hora
      `,
      [ids.club, ids.teamU12],
    );

    await client.query(
      `
      insert into public.inventario (id, nombre, descripcion, categoria, cantidad_total, cantidad_disponible, estado, pertenece_a_tipo, pertenece_a_id)
      values
        ('10000000-0000-4000-8000-000000000901', 'Balones talla 6 Demo', 'Set de balones para entrenamiento formativo', 'balones', 12, 10, 'bueno', 'club', $1),
        ('10000000-0000-4000-8000-000000000902', 'Conos flexibles Demo', 'Conos para circuitos y delimitacion', 'entrenamiento', 40, 35, 'bueno', 'club', $1),
        ('10000000-0000-4000-8000-000000000903', 'Petos verdes Demo', 'Petos para juegos reducidos', 'uniformes', 18, 16, 'regular', 'escenario', $2)
      on conflict (id) do update set
        cantidad_total = excluded.cantidad_total,
        cantidad_disponible = excluded.cantidad_disponible,
        estado = excluded.estado,
        updated_at = now()
      `,
      [ids.club, ids.venue],
    );

    await client.query(
      `
      insert into public.pqrs (
        id, codigo, solicitante_id, solicitante_nombre, solicitante_documento, solicitante_email,
        tipo, descripcion, destino_tipo, destino_id, estado
      )
      values
        ('10000000-0000-4000-8000-000000001001', 'PQRS-DEMO-001', $1, 'Andres Acudiente', '100000001', 'demo.padre@fichaje.local', 'pregunta', 'Consulta demo sobre horario de entrenamiento.', 'club', $2, 'pendiente'),
        ('10000000-0000-4000-8000-000000001002', 'PQRS-DEMO-002', $3, 'Camilo Admin Club', '900000001', 'demo.club@fichaje.local', 'sugerencia', 'Sugerencia demo para mejorar acceso al escenario.', 'escenario', $4, 'en_revision')
      on conflict (id) do update set estado = excluded.estado
      `,
      [ids.parent, ids.club, ids.adminClub, ids.venue],
    );

    await client.query('commit');

    console.log('Demo data ready.');
    console.log(`Password for demo users: ${DEMO_PASSWORD}`);
    for (const user of users) console.log(`- ${user.email} (${user.rol})`);
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
