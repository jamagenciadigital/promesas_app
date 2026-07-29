# Requerimientos Para Demo

Este archivo resume los requerimientos que el usuario vaya pidiendo para poder retomarlos luego como guion o checklist de demo.

## 2026-07-28

### Registro continuo de requerimientos
- Fecha: 2026-07-28
- Requerimiento: A partir de ahora, guardar un resumen de cada requerimiento solicitado para tenerlo en cuenta al preparar o presentar una demo.
- Estado: Activo.
- Nota demo: Usar este archivo como fuente de memoria del recorrido, cambios pedidos y puntos importantes a mostrar.

### Tablas optimizadas para mobile
- Fecha: 2026-07-28
- Requerimiento: Las tablas del proyecto se ven mal en mobile; crear una experiencia mobile basada en tarjetas con scroll infinito.
- Estado: Implementado.
- Nota demo: Mostrar una vista de listado en desktop como tabla y la misma informacion en mobile como tarjetas ergonomicas con carga progresiva.

### Tema Light/Dark/Sistema
- Fecha: 2026-07-28
- Requerimiento: Habilitar modo Dark y Light Theme, con el tema del sistema como valor por defecto.
- Estado: Implementado.
- Nota demo: Mostrar que la app puede seguir automaticamente el tema del sistema o forzar claro/oscuro desde la interfaz.

### Logo vertical en header mobile
- Fecha: 2026-07-28
- Requerimiento: Mostrar `/assets/LogoVertical.png` en el header mobile cuando el menu hamburguesa esta cerrado.
- Estado: Implementado.
- Nota demo: En mobile, validar que la marca tenga mayor presencia en la barra superior sin abrir el menu lateral.

### Header mobile agrupado
- Fecha: 2026-07-28
- Requerimiento: En mobile, guardar todos los botones del header en un solo boton de grupo que los abra como cajones.
- Estado: Implementado.
- Nota demo: Mostrar un header mobile mas limpio con un unico boton de acciones que despliega idioma, tema, notificaciones y perfil.

### Auditoria Dark Theme completa
- Fecha: 2026-07-28
- Requerimiento: Revisar el dark theme en todos los componentes sin excepcion; se detecto que PQRS en mobile muestra tarjetas/filtros blancos y bajo contraste.
- Estado: Implementado.
- Nota demo: Mostrar la pantalla PQRS en mobile/dark y validar que tarjetas, inputs, botones, filtros y estados mantengan contraste correcto.

### Logo mobile centrado
- Fecha: 2026-07-28
- Requerimiento: Centrar el logo del header en mobile.
- Estado: Implementado.
- Nota demo: En mobile, validar que el logo quede alineado al centro exacto del header, independiente del boton hamburguesa y del boton de acciones.

### Cierre menu mobile
- Fecha: 2026-07-28
- Requerimiento: Corregir la X para cerrar el menu mobile, actualmente no funciona.
- Estado: Implementado.
- Nota demo: En mobile, abrir el menu hamburguesa y validar que la X cierre el panel lateral inmediatamente.

### Selectores con theme
- Fecha: 2026-07-28
- Requerimiento: Estilizar los selectores del proyecto segun el theme; actualmente los desplegables se ven mal, especialmente en dark.
- Estado: Implementado.
- Nota demo: Mostrar un select en dark/light y validar que el campo y sus opciones mantengan colores del tema.

### Backdrop cajon acciones mobile
- Fecha: 2026-07-28
- Requerimiento: Cambiar el fondo del cajon de acciones mobile para que no se vea azul; usar un dark blur como los modales de la UI.
- Estado: Implementado.
- Nota demo: Abrir el boton de acciones en mobile y validar que el fondo sea un overlay oscuro con blur, consistente con los modales.

### Tarjetas ingresos una columna mobile pequeno
- Fecha: 2026-07-28
- Requerimiento: En /escenario/reportes/ingresos, mostrar las tarjetas de metricas en 1 columna para telefonos pequenos.
- Estado: Implementado.
- Nota demo: En un viewport mobile pequeno, validar que Total ingresos, Promedio, Total reservas y Por estado se apilen sin recortes ni textos apretados.

### Encabezado reporte ingresos mobile
- Fecha: 2026-07-28
- Requerimiento: Mejorar la distribucion del encabezado en /escenario/reportes/ingresos; el boton de Excel debe quedar solo como icono, sin texto, en la esquina superior derecha.
- Estado: Implementado.
- Nota demo: En mobile, validar que el encabezado sea mas limpio y que la accion Excel quede como boton iconico arriba a la derecha.

### Alineacion encabezado ingresos
- Fecha: 2026-07-28
- Requerimiento: Alinear el encabezado del reporte de ingresos con el top del boton verde de Excel.
- Estado: Implementado.
- Nota demo: En mobile, validar que el icono/titulo del encabezado arranquen alineados con la parte superior del boton Excel.

### Iconos dark theme
- Fecha: 2026-07-28
- Requerimiento: En modo dark hay iconos negros sobre fondos oscuros; revisar y corregir iconos para que tengan contraste en dark theme.
- Estado: Implementado.
- Nota demo: Mostrar pantallas en dark y validar que los iconos sean visibles sobre tarjetas, headers, botones y estados.

### Iconos fecha dark theme
- Fecha: 2026-07-28
- Requerimiento: Corregir los iconos nativos de fecha que no se notan en dark theme.
- Estado: Implementado.
- Nota demo: En /escenario/reportes/ingresos, validar que los iconos de calendario de los campos fecha sean visibles en dark.

### Titulo ingresos mobile compacto
- Fecha: 2026-07-28
- Requerimiento: En mobile, reducir el tamano del titulo grande del encabezado en /escenario/reportes/ingresos.
- Estado: Implementado.
- Nota demo: En mobile, validar que el titulo del reporte sea mas compacto y no ocupe demasiado espacio vertical.

### Iconos fecha globales dark theme
- Fecha: 2026-07-28
- Requerimiento: Aplicar el arreglo de iconos de fecha en dark theme a toda la app; otros date selectors siguen viendose mal.
- Estado: Implementado.
- Nota demo: Navegar varias pantallas con date selectors en dark y validar que todos muestren icono de calendario visible.

### Filtros reservas mobile select
- Fecha: 2026-07-28
- Requerimiento: En mobile, los filtros de estado en Reservas se salen de la vista; convertirlos a select para telefonos.
- Estado: Implementado.
- Nota demo: En /escenario/reservas mobile, validar que los filtros de estado no desborden y se usen desde un select compacto.

### Tarjetas ingresos mobile una columna
- Fecha: 2026-07-28
- Requerimiento: En /escenario/reportes/ingresos, poner las tarjetas de metricas en una sola columna en mobile.
- Estado: Implementado.
- Nota demo: En mobile, validar que las tarjetas de ingresos se apilen una debajo de otra sin grilla de dos columnas.

### Acciones usuarios siempre visibles
- Fecha: 2026-07-28
- Requerimiento: En la vista de Gestion Usuarios, los botones de accion no deben aparecer solo en hover; deben estar siempre visibles.
- Estado: Implementado.
- Nota demo: En /escenario/usuarios, validar que editar/eliminar se vean siempre en cada usuario, incluso sin hacer hover.

### Encabezado reporte registros mobile
- Fecha: 2026-07-28
- Requerimiento: Organizar el encabezado de /escenario/reportes/registro igual al reporte de ingresos ya ajustado.
- Estado: Implementado.
- Nota demo: En /escenario/reportes/registro mobile, validar titulo alineado arriba y boton Excel iconico en esquina superior derecha.

### Dark theme super admin
- Fecha: 2026-07-28
- Requerimiento: Corregir el dark theme de todo el modulo Super Admin; actualmente varias tarjetas, tablas e iconos se ven inconsistentes en modo oscuro.
- Estado: Implementado.
- Nota demo: En pantallas de Super Admin, validar dashboard, tablas, tarjetas y navegacion en dark theme con contraste consistente.

### Color acento links
- Fecha: 2026-07-28
- Requerimiento: Cambiar el rojo usado para pintar links y elementos de acento por el color #daff01.
- Estado: Implementado.
- Nota demo: Validar que links, activos de navegacion y acentos principales usen #daff01 en lugar del rojo anterior.

### Contraste tarjeta usuarios super admin
- Fecha: 2026-07-28
- Requerimiento: En Super Admin, la tarjeta Total Usuarios con fondo #daff01 debe mostrar texto oscuro y no blanco.
- Estado: Implementado.
- Nota demo: En /superadmin, validar que Total Usuarios tenga fondo lima con textos e icono legibles en oscuro.

## 2026-07-29

### Fecha por requerimiento
- Fecha: 2026-07-29
- Requerimiento: Guardar la fecha en cada requerimiento del archivo `DEMO_REQUERIMIENTOS.md` para poder consultar o preparar demos por periodos.
- Estado: Implementado.
- Nota demo: Usar el campo `Fecha` de cada item para filtrar requerimientos por dia, semana, mes o rango personalizado.

### Clubes mobile una columna
- Fecha: 2026-07-29
- Requerimiento: En /superadmin/clubes mobile, arreglar el responsive de las tarjetas para que usen una sola columna y tengan mas espacio.
- Estado: Implementado.
- Nota demo: En /superadmin/clubes mobile, validar que cada dato de la tarjeta se apile en una columna y que las acciones no queden apretadas.

### Icono inicial clubes mobile
- Fecha: 2026-07-29
- Requerimiento: Corregir el icono/avatar de inicial en las tarjetas mobile de /superadmin/clubes, actualmente se ve mal.
- Estado: Implementado.
- Nota demo: En /superadmin/clubes mobile, validar que el avatar de inicial del club tenga contraste correcto y se vea alineado con el nuevo acento.

### Avatar inicial clubes ajustado
- Fecha: 2026-07-29
- Requerimiento: Centrar mejor la letra del avatar de inicial en /superadmin/clubes, hacerla mas grande y reducir padding/tamano visual.
- Estado: Implementado.
- Nota demo: En /superadmin/clubes mobile, validar que la inicial se vea centrada, mas grande y sin exceso de padding.

### Performance API clubes
- Fecha: 2026-07-29
- Requerimiento: Revisar y mejorar la lentitud percibida de la API/carga de datos, especialmente en la vista /superadmin/clubes.
- Estado: Implementado.
- Nota demo: En /superadmin/clubes, validar que la carga de clubes y metricas sea mas rapida y evite llamadas innecesarias.

### Backend propio sin Supabase directo
- Fecha: 2026-07-29
- Requerimiento: Eliminar el uso directo de Supabase en la app y dejar el acceso a datos únicamente a través del backend propio.
- Estado: Implementado.
- Nota demo: Validar que frontend consuma `VITE_API_URL` y `backendClient`, sin SDK ni variables de Supabase, usando auth/rest/storage del backend propio.

### Logo login dark theme
- Fecha: 2026-07-29
- Requerimiento: Usar la imagen logo-login-dark.png cuando el login este en modo dark.
- Estado: Implementado.
- Nota demo: En /login, alternar theme dark/light y validar que el logo por defecto cambie entre logo-login-dark.png y logo-login.png.
### Estabilizacion integral app
- Fecha: 2026-07-29
- Requerimiento: Ejecutar mejoras 1, 2, 3, 4, 5, 7 y 8: QA post-Supabase, estados de carga/error/vacio, performance, theme centralizado, mobile QA, tests backend y limpieza de artefactos.
- Estado: Implementado con verificacion parcial en backend vivo.
- Nota demo: Validar login mobile sin overflow, estados de carga/error/vacio en rutas clave, dashboard superadmin con endpoint agregado tras reiniciar backend, smoke tests y repo mas limpio.

### Filtro relacional reservas backend
- Fecha: 2026-07-29
- Requerimiento: Corregir error 400 en consultas HEAD de reserva_escenario filtradas por equipos.club_id usando el backend propio.
- Estado: Implementado.
- Nota demo: Validar que en superadmin/clubes y dashboard no aparezca el 400 de reserva_escenario y que las metricas de reservas/comisiones carguen.


### Backend local superadmin summary
- Fecha: 2026-07-29
- Requerimiento: Corregir 404 en GET /dashboard/superadmin-summary levantando el backend actualizado en localhost:3001.
- Estado: Implementado.
- Nota demo: Validar en /superadmin que el dashboard cargue metricas desde el endpoint /dashboard/superadmin-summary sin 404.
### React Router future flag
- Fecha: 2026-07-29
- Requerimiento: Corregir warning de React Router sobre v7_startTransition activando el future flag.
- Estado: Implementado.
- Nota demo: Validar que al abrir /login no aparezca el warning de React Router Future Flag en consola.
### Loader unificado de paginas
- Fecha: 2026-07-29
- Requerimiento: Unificar los loaders de las paginas para que usen el estilo centrado con icono verde, titulo fuerte y subtitulo contextual como el loader de clubes.
- Estado: Implementado.
- Nota demo: Navegar entre dashboard, clubes, reservas, configuracion, liga, escenario y perfiles para validar que las cargas de vista se ven con el mismo patron visual.
