# AR CONTROL LOTES — Manuales Operativos y Guía Integral

Sistema ERP y CRM Inmobiliario Avanzado con arquitectura *offline-first*, sincronización en tiempo real (Supabase), mapas interactivos KML/GeoJSON, firma autógrafa digital, generadores de contratos en formatos Carta y Oficio, y motor financiero con recálculo automático de intereses moratorios y reestructuración de deuda.

---

## 1. Manual de Inicio y Administración del Sistema

### Instalación en Dispositivos
- **Escritorio (Windows / Mac):** Abrir el enlace web en Chrome, Edge o Safari y hacer clic en **Instalar** desde la barra de direcciones.
- **Android (Celular / Tableta):** Instalar el paquete `app-debug.apk` o abrir el enlace en Chrome -> menú (`⋮`) -> **Instalar aplicación**.
- **iOS (iPhone / iPad):** Abrir el enlace en **Safari** -> botón **Compartir** -> **Agregar a pantalla de inicio**.

### Arranque Inicial y Configuración (Setup Wizard)
1. **Arranque en frío:** Ejecuta la animación institucional y muestra los permisos del dispositivo (Cámara, GPS, Micrófono `es-MX` y Archivos/Impresión) sin bloquear el acceso si se rechazan. Al volver de segundo plano conserva la vista y datos activos sin reiniciar.
2. **Acceso Super Usuario:** Ingresar con `soporte@arcontrolinteligente.com` y contraseña `12345abc..`.
3. **Configuración Guiada:**
   - **Inmobiliaria:** Nombre, eslogan, RFC `(opcional)`, dirección, correos, sitio web y logotipo (cámara o galería) aplicado automáticamente al Login, recibos, contratos y reportes.
   - **Administrador Principal:** Nombre completo, correo, usuario/alias, teléfonos, dirección, fechas importantes, avatar y contraseña segura.
4. **Auditoría y Privacidad:**
   - Ningún movimiento del Super Usuario (`soporte@arcontrolinteligente.com`) se registra en la bitácora.
   - Únicamente el Super Usuario y el Administrador pueden gestionar usuarios/roles, ver las notas/recordatorios de todo el equipo, supervisar todos los chats y administrar respaldos en **Google Drive** o archivo local JSON.

### Roles del Sistema
| Rol | Alcance Operativo |
| :--- | :--- |
| **Super Usuario** | Soporte técnico y configuración inicial; invisible en bitácora. |
| **Administrador** | Control total de usuarios, roles, finanzas, supervisión global, bitácora y respaldos. |
| **Gerente / Coordinador** | Supervisión comercial, aprobación de cotizaciones/apartados, cobranza y reportes. |
| **Asesor Comercial** | Pipeline de prospectos, cotizaciones, apartados, mapa de lotes, expedientes y notas propias. |
| **Caja / Cobranza** | Cobros, tickets térmicos (`58 mm` / `80 mm`) y recibos (`Carta` / `Oficio`). |

---

## 2. Manual Operativo para Usuarios (Operación Diaria)

### Acceso y Navegación en 6 Pestañas
- **Inicio de sesión flexible:** Acceso mediante correo electrónico, número de teléfono o usuario/alias + contraseña.
- **Controles rápidos:** Búsqueda global por voz (`es-MX`) y botón de **Pantalla Completa (`⛶`)** en móviles y tabletas.
- **6 Pestañas Principales:**
  1. `Inicio / Dashboard`: KPIs, saludo personalizado, alertas de vencimiento y búsqueda global.
  2. `Comercial y CRM`: Pipeline comercial, clientes, personal, expedientes digitales, cotizaciones, apartados y ventas.
  3. `Desarrollos e Inventario`: Proyectos, planos 2D/3D, lotificación visual, inventario de lotes, captura GPS y mapa KML/GeoJSON.
  4. `Finanzas y Caja`: Amortización, simulador de reestructuración de deuda, caja y recibos, cobranza, comisiones, pagos, gastos y flujo de dinero.
  5. `Documentos, Marketing e IA`: Reportes PDF (`Carta`/`Oficio`) y Excel, contratos con membrete, marketing, notas personales, chat y asistente IA.
  6. `Administración y Sistema`: Usuarios, roles, datos de inmobiliaria, respaldos y bitácora (solo Admin/Super Usuario).

### Funciones Clave en Campo y Oficina
- **Mapas y Google Maps:** Lotes identificados por color (`Verde` = Disponible, `Ámbar` = Apartado, `Rojo` = Vendido) y botón **Abrir en Google Maps** desde la ficha del predio sin perder la sesión al regresar.
- **Modo Asesor:** Interruptor superior para ocultar comisiones y métricas financieras internas al presentar precios y planos al cliente.
- **Firma Autógrafa y Reestructura:** Firma táctil en pantalla incrustada en PDF de recibos, contratos y convenios modificatorios; cálculo automático de mora y liberación de apartados vencidos (7 o 15 días).
- **Operación Sin Internet (Offline-First):** Indicador superior visible de `"Guardado en local (pendiente de nube)"` que cambia automáticamente a `"Guardado y sincronizado"` al restablecer conexión.

---

## 3. Solución Rápida de Carga y Actualización (Caché / Service Worker / Despliegue)

Debido a que **AR CONTROL LOTES** funciona como una aplicación web progresiva (**PWA**) con soporte *offline-first*, el navegador guarda una copia local de los archivos para trabajar sin internet. Si tras una actualización aparece un error de carga (`ERR_FAILED`), una pantalla blanca o una versión anterior, sigue estos pasos:

1. **Comprobación rápida en ventana privada (Incógnito):**
   - Abre `https://ar-control-lotes.chrisrey910124.workers.dev/` en una ventana de **Incógnito / Navegación Privada** (`Ctrl + Shift + N`).
   - Si abre correctamente, el sistema en la nube está activo y el problema es únicamente la memoria temporal (caché) guardada en tu navegador habitual.

2. **Limpiar memoria temporal (Caché / Service Worker) por dispositivo:**
   - **Computadora (Chrome / Edge):** Presiona `Ctrl + Shift + R` (recarga forzada). Si persiste, abre `F12` -> pestaña **Application** -> **Storage** -> haz clic en **Clear site data** y recarga con `F5`.
   - **Android (Chrome):** Toca el icono de **ajustes / candado** junto a la barra de direcciones -> **Cookies y datos de sitios** -> toca el icono de eliminar y recarga la página.
   - **iOS (iPhone / iPad en Safari):** Elimina el ícono anterior de la pantalla de inicio si existe, ve a **Ajustes** -> **Safari** -> **Avanzado** -> **Datos de sitios web**, elimina los datos del dominio y vuelve a abrir el enlace en Safari para agregarlo a pantalla de inicio.

3. **Verificación del despliegue en la nube (Cloudflare / GitHub):**
   - Si tampoco carga en ventana de incógnito, verifica en **GitHub Actions** (`chrisrey910124/ar-control-lotes`) o en el panel de **Cloudflare Workers & Pages** que el último *Push* haya completado su compilación y despliegue sin errores.
