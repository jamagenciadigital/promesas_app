# Requerimientos Para Demo

Este archivo resume los requerimientos que el usuario vaya pidiendo para poder retomarlos luego como guion o checklist de demo.

## 2026-07-28

### Registro continuo de requerimientos
- Requerimiento: A partir de ahora, guardar un resumen de cada requerimiento solicitado para tenerlo en cuenta al preparar o presentar una demo.
- Estado: Activo.
- Nota demo: Usar este archivo como fuente de memoria del recorrido, cambios pedidos y puntos importantes a mostrar.

### Tablas optimizadas para mobile
- Requerimiento: Las tablas del proyecto se ven mal en mobile; crear una experiencia mobile basada en tarjetas con scroll infinito.
- Estado: Implementado.
- Nota demo: Mostrar una vista de listado en desktop como tabla y la misma informacion en mobile como tarjetas ergonomicas con carga progresiva.

### Tema Light/Dark/Sistema
- Requerimiento: Habilitar modo Dark y Light Theme, con el tema del sistema como valor por defecto.
- Estado: Implementado.
- Nota demo: Mostrar que la app puede seguir automaticamente el tema del sistema o forzar claro/oscuro desde la interfaz.

### Logo vertical en header mobile
- Requerimiento: Mostrar `/assets/LogoVertical.png` en el header mobile cuando el menu hamburguesa esta cerrado.
- Estado: Implementado.
- Nota demo: En mobile, validar que la marca tenga mayor presencia en la barra superior sin abrir el menu lateral.

### Header mobile agrupado
- Requerimiento: En mobile, guardar todos los botones del header en un solo boton de grupo que los abra como cajones.
- Estado: Implementado.
- Nota demo: Mostrar un header mobile mas limpio con un unico boton de acciones que despliega idioma, tema, notificaciones y perfil.

### Auditoria Dark Theme completa
- Requerimiento: Revisar el dark theme en todos los componentes sin excepcion; se detecto que PQRS en mobile muestra tarjetas/filtros blancos y bajo contraste.
- Estado: Implementado.
- Nota demo: Mostrar la pantalla PQRS en mobile/dark y validar que tarjetas, inputs, botones, filtros y estados mantengan contraste correcto.

### Logo mobile centrado
- Requerimiento: Centrar el logo del header en mobile.
- Estado: Implementado.
- Nota demo: En mobile, validar que el logo quede alineado al centro exacto del header, independiente del boton hamburguesa y del boton de acciones.

### Cierre menu mobile
- Requerimiento: Corregir la X para cerrar el menu mobile, actualmente no funciona.
- Estado: Implementado.
- Nota demo: En mobile, abrir el menu hamburguesa y validar que la X cierre el panel lateral inmediatamente.
