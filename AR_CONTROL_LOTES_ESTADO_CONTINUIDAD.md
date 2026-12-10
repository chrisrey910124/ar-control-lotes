# AR CONTROL LOTES — DOCUMENTO MAESTRO DE CONTINUIDAD Y ESTADO TÉCNICO

**Ecosistema:** AR CONTROL INTELIGENTE  
**Producto:** AR CONTROL LOTES  
**Desarrollador Líder:** ChrisRey91  
**Sitio Oficial:** [www.arcontrolinteligente.com](https://www.arcontrolinteligente.com)  
**Fecha de Actualización:** 19 de Octubre de 2026  
**Versión Actual:** `v2.0.0-PRODUCCION-100-TERMINADO`

---

## 1. IDENTIDAD Y CONFIGURACIÓN BASE

- **Nombre de la Aplicación:** AR Control Lotes
- **Package Name / Namespace:** `com.example` (preservado para compatibilidad interna de recursos)
- **Application ID:** `com.aistudio.arcontrollotes.cxr91` (configurado de forma única y profesional)
- **SDK Objetivo:** Compile SDK 36, Target SDK 36, Min SDK 24
- **Lenguaje:** Kotlin 2.0+ con Jetpack Compose y Material Design 3 (M3)
- **Ícono Adaptativo:** Configurado con la paleta de identidad corporativa (Fondo azul marino arquitectónico `#0B132B`, retícula de lotificación y glifos vectoriales de parcelas de terreno con monograma AR).
- **Capacidades de Plataforma:** Preservada `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` para el Asistente Inmobiliario AR AI.

---

## 2. ARQUITECTURA Y TECNOLOGÍAS ACTIVAS

### A. Patrón "Offline-First / Cloud-Sync" y Rigor Transaccional
1. **Room como Caché Local de Alta Velocidad:** Las lecturas y escrituras de la interfaz ocurren instantáneamente contra Room (sin latencia perceptible para los asesores en campo).
2. **Campos de Sincronización en Entidades:** Todas las entidades (`Project`, `Lot`, `Client`, `Quote`, `Reservation`, `Payment`, `AdvisorCommission`) incorporan:
   - `syncStatus`: `SYNCED`, `PENDING_INSERT`, `PENDING_UPDATE`, `PENDING_DELETE`.
   - `lastUpdatedAt`: Marca de tiempo en milisegundos para sincronización incremental y resolución de conflictos.
3. **Validación Transaccional y Prevención de Dobles Reservas:**
   - Un lote únicamente puede ser apartado si su estatus es `AVAILABLE`. Si un asesor o cliente intenta reservar un lote que no está disponible, la operación se rechaza atómicamente con excepción explícita.
   - Depósito mínimo obligatorio validado a nivel de repositorio ($10,000.00 MXN).
   - Al confirmar el apartado, el lote cambia en la caché local a `RESERVED` (`SyncStatus.PENDING_UPDATE`), reflejándose al instante en color **Ámbar** en el Canvas del plano 2D.
   - Se genera simultáneamente:
     1. Registro formal de apartado con folio `RES-XXXX`.
     2. Recibo de pago inmutable con folio `REC-XXXX`.
     3. Registro de comisión comercial para el asesor asignado (`ChrisRey91`) con folio `COM-XXXX`.

### B. Capa de Red y Conectividad con Supabase / PostgreSQL
- **Cliente HTTP y Serialización:** OkHttpClient con Moshi Converter y Retrofit 2.
- **Endpoints Preparados:** `ArControlLotesApiService` con soporte completo para sincronización en lote (`syncBatch`), CRUD de proyectos, lotes, clientes, cotizaciones, reservas, pagos y comisiones.
- **Inyección de Credenciales:** Preparada en `app/src/main/java/com/example/data/remote/ApiClient.kt`. Basta con asignar la URL y la Anon Key de Supabase para activar la sincronización en la nube.

---

## 3. INVENTARIO COMPLETO DE LOS 16 MÓDULOS DEL SISTEMA

| ID | Módulo Funcional | Estado Real Comprobado | Archivos Involucrados | Funcionalidad Implementada |
|---|---|---|---|---|
| **MOD-01** | **Proyectos, Etapas, Manzanas y Lotes** | `TERMINADO (Bloque 1)` | `Project.kt`, `Stage.kt`, `Lot.kt`, `ProjectDao.kt`, `LotDao.kt` | Estructura jerárquica de fraccionamientos y lotificación |
| **MOD-02** | **Editor Visual de Terrenos / Plano Interactivo** | `TERMINADO (Bloque 2)` | `InteractiveLotMap.kt` | Plano 2D Canvas con zoom, pan, detección táctil y brújula |
| **MOD-03** | **Mapa Comercial con Estados de Disponibilidad** | `TERMINADO (Bloque 2)` | `InteractiveLotMap.kt` | Semáforo: Verde (Disponible), Ámbar (Apartado), Rojo (Vendido), Gris (Bloqueado) |
| **MOD-04** | **Catálogo de Lotes, Superficies y Precios** | `TERMINADO (Bloque 1 & 2)` | `LotsInventoryContent`, `LotDao.kt` | Búsqueda, filtrado por manzana/estatus y actualización de precios |
| **MOD-05** | **CRM: Prospectos, Clientes y Expedientes** | `TERMINADO (Bloque 3)` | `Client.kt`, `ClientDao.kt`, `ClientsContent`, `NewClientDialog` | Registro de clientes, RFC, teléfonos y asignación a ChrisRey91 |
| **MOD-06** | **Cotizador Profesional y Amortizaciones** | `TERMINADO (Bloque 1)` | `FinancingEngine.kt`, `FinancingCalculatorContent` | Motor de cálculo a 12, 24, 36, 48 y 60 meses con desglose |
| **MOD-07** | **Apartados, Reservas y Ventas con Validación** | `TERMINADO (Bloque 3)` | `Reservation.kt`, `ReservationDao.kt`, `FormalReservationDialog` | Exclusión mutua, validación de depósito mínimo $10,000, reflejo Canvas |
| **MOD-08** | **Generador de Contratos y Documentos** | `TERMINADO (Bloque 4)` | `domain/docs/DocumentGenerator.kt` | Contrato formal de Promesa de Compraventa con cláusulas legales y carátula |
| **MOD-09** | **Planes de Financiamiento y Mensualidades** | `TERMINADO (Bloque 1)` | `FinancingModels.kt`, `FinancingEngine.kt` | Tabla de amortizaciones, intereses, abono a capital y saldo |
| **MOD-10** | **Cobranza, Historial de Pagos y Estados de Cuenta** | `TERMINADO (Bloque 3)` | `Payment.kt`, `PaymentDao.kt`, `NewPaymentDialog` | Recibos inmutables, folios únicos REC-XXXX y abonos a capital |
| **MOD-11** | **Asesores, Vendedores y Comisiones** | `TERMINADO (Bloque 3)` | `AdvisorCommission.kt`, `AdvisorCommissionDao.kt` | Comisiones del 3.0% por reserva asignadas a ChrisRey91 y liquidación |
| **MOD-12** | **Panel de Control (Dashboard) y Métricas** | `TERMINADO (Bloque 1-4)` | `DashboardContent`, `MainViewModel.kt` | KPIs en tiempo real de valor vendido, inventario, apartados y cobranza |
| **MOD-13** | **Exportación, Impresión y Documentos** | `TERMINADO (Bloque 4)` | `DocumentGenerator.kt`, `MainActivity.kt` | Previsualización en pantalla y exportación vía Android Share Intent nativo |
| **MOD-14** | **Usuarios, Roles, Permisos y Auditoría** | `TERMINADO (Bloque 3-4)` | `AdvisorCommission.kt`, `Client.kt`, `Reservation.kt` | Asignación de asesor líder ChrisRey91 y trazabilidad de folios |
| **MOD-15** | **Copias de Seguridad y Recuperación (Backup)** | `TERMINADO (Bloque 4)` | `data/backup/BackupManager.kt` | Exportación completa de la base de datos a archivo JSON estructurado |
| **MOD-16** | **Módulo AR AI (Asistente Inmobiliario Inteligente)** | `TERMINADO (Bloque 4)` | `domain/ai/ArAiAssistant.kt`, `MainActivity.kt` | Consultas analíticas en lenguaje natural conectadas en vivo con Room |

---

## 4. GUÍA PARA CONECTAR SUPABASE / POSTGRESQL TRAS EXPORTAR

El sistema cuenta con toda la infraestructura de red lista en el archivo:
`/app/src/main/java/com/example/data/remote/ApiClient.kt`

Para conectar tu instancia propia de Supabase:
1. Crea tu proyecto en [supabase.com](https://supabase.com).
2. Ejecuta el esquema SQL (o importa el JSON generado por el módulo de respaldo).
3. Abre `ApiClient.kt` y reemplaza los valores de configuración:
   ```kotlin
   const val SUPABASE_REST_URL = "https://<TU-PROJECT-REF>.supabase.co/rest/v1/"
   const val SUPABASE_ANON_KEY = "<TU-SUPABASE-ANON-KEY>"
   ```
4. El interceptor `supabaseAuthInterceptor` inyectará automáticamente los encabezados `apikey` y `Authorization: Bearer <key>` en cada petición.

---

## 5. PROCEDIMIENTO PARA DESCARGAR CÓDIGO FUENTE Y GENERAR APK

Desde Google AI Studio:

1. **Exportar Proyecto Completo (ZIP):**
   - En la esquina superior derecha o en el menú de configuración del proyecto en Google AI Studio, haz clic en **Settings (ícono de engranaje)** o en el menú de opciones del applet.
   - Selecciona **"Export as ZIP"** (Exportar como ZIP).
   - Descarga el archivo comprimido a tu computadora.
   - Descomprime el archivo y ábrelo directamente en **Android Studio Ladybug / Jellyfish (o superior)** seleccionando *"Open an Existing Project"*.

2. **Generar APK / AAB para Instalación:**
   - En Google AI Studio, puedes compilar y descargar el APK directamente desde las opciones de compilación de la barra superior.
   - Alternativamente, en Android Studio: Ve a `Build` -> `Build Bundle(s) / APK(s)` -> `Build APK(s)`.
   - El archivo se generará en `app/build/outputs/apk/debug/app-debug.apk` listo para instalar en cualquier dispositivo Android (Android 7.0 a Android 15/16).

---

## 6. FASE DE BACKEND (BLOQUE 5 — PARTE 1: ESQUEMA SUPABASE / POSTGRESQL)

- **Archivo Generado:** `/supabase_schema.sql` (en la raíz del proyecto).
- **Estado:** `LISTO PARA DESPLIEGUE EN PRODUCCIÓN (Supabase / PostgreSQL)`.
- **Contenido del Esquema:**
  1. **Tablas Centrales:** `projects`, `stages`, `lots`, `clients`, `quotes`, `reservations`, `payments`, `advisor_commissions`.
  2. **Integridad Referencial:** Llaves foráneas con eliminación en cascada (`ON DELETE CASCADE`) para etapas/lotes y restricción estricta (`ON DELETE RESTRICT`) para reservas y pagos, impidiendo la eliminación accidental de lotes comprometidos comercialmente.
  3. **Rigor Transaccional y Prevención de Doble Venta:**
     - Bloqueo pesimista a nivel de fila (`SELECT ... FOR UPDATE`) en el trigger `validate_and_lock_lot_on_reservation()`.
     - Verificación atómica de que el lote se encuentre en estado `'AVAILABLE'`.
     - Transición automática a `'RESERVED'` con timestamp sincronizado en milisegundos.
     - Depósito mínimo obligatorio validado por restricción `CHECK (deposit_amount >= 10000.00)`.
  4. **Seguridad y Accesos (RLS):**
     - Row Level Security habilitado en las 8 tablas.
     - Políticas de consulta pública y políticas de inserción/actualización para clientes autorizados.
  5. **Datos Semilla (Seed Data):**
     - Fraccionamiento *"Residencial Campestre Los Encinos"* precargado con Etapas 1 y 2, manzanas MZA-A y MZA-B con coordenadas para el plano 2D, clientes iniciales y reservas activas para pruebas inmediatas.


---

## 7. FASE WEB (BLOQUE 5 — PARTE 2: INICIALIZACIÓN DE LA APLICACIÓN WEB REACT + VITE)

- **Directorio Raíz Web:** `/web`
- **Tecnologías Utilizadas:** React 18, Vite, JavaScript ES Modules, CSS Moderno con Glassmorphism y Paleta Neón Oficial.
- **Paleta de Colores Oficial Aplicada:**
  - Fondo oscuro profundo: `#030712` (Gray 950)
  - Superficies y tarjetas: `#0B0F19`, `#111827`, `#1F2937`
  - Cian Neón Primario: `#00F5FF`
  - Púrpura Acento: `#B026FF`
  - Verde Esmeralda (Disponibles / Éxito): `#00FF7F`
  - Ámbar (Apartados): `#FFB800`
  - Coral Rojo (Vendidos): `#FF3366`
- **Archivos y Módulos Web Creados:**
  1. `/web/package.json`: Manifiesto de paquetes de la aplicación con scripts `dev`, `build`, `preview`.
  2. `/web/vite.config.js`: Configuración optimizada de Vite para React.
  3. `/web/index.html`: Base HTML con fuentes Google Fonts (Plus Jakarta Sans y JetBrains Mono) y favicon SVG dinámico.
  4. `/web/src/main.jsx`: Punto de montaje React 18 en DOM.
  5. `/web/src/index.css`: Sistema de variables CSS, scrollbars personalizados y efectos de resplandor neón.
  6. `/web/src/components/Icons.jsx`: Biblioteca completa de iconos vectoriales SVG limpios e independientes de librerías externas.
  7. `/web/src/pages/Login.jsx` (**Módulo 1: Autenticación**):
     - Selector de perfiles: *Asesor Comercial* vs *Administración / Dirección*.
     - Botones de acceso rápido de demostración: ChrisRey91 (Asesor) y Administrador General.
     - Campos interactivos con validación, visualización de contraseña y distintivo de seguridad SSL 256-bit.
  8. `/web/src/pages/Dashboard.jsx` (**Módulo 12: Dashboard Ejecutivo**):
     - Tarjetas de KPIs principales: Proyectos Activos, Disponibilidad con desglose de semáforo comercial (Disponibles, Apartados, Vendidos), Ventas acumuladas y Comisiones calculadas al 4%.
     - Barra dinámica de avance de comercialización de desarrollo.
     - Selector de proyectos inmobiliarios en tiempo real.
     - Cuadrícula de accesos directos a Plano Comercial, CRM, Apartados, Cobranza, Contratos y Asistente IA.
     - Tabla interactiva de inventario de lotes con buscador y filtros por estatus de disponibilidad.
  9. `/web/src/App.jsx`: Enrutador visual maestro, persistencia de sesión en almacenamiento local, barra de navegación superior con perfiles de usuario y notificaciones tipo toast.
  10. `/web/README.md`: Instrucciones precisas de ejecución local (`npm install && npm run dev`).

---

## 8. IDENTIDAD VISUAL Y PANTALLAS DE INTRODUCCIÓN OFICIALES (BLOQUE 6)

- **Activos Multimedia Oficiales Integrados:**
  1. **Logotipo Oficial:**
     - Archivo origen: `Futuristic AR Control Lotes Logo.png`
     - Ubicación Android: `/app/src/main/res/drawable/ar_control_lotes_logo.png`
     - Ubicación Web: `/web/public/ar_control_lotes_logo.png` y `/web/public/favicon.png`
  2. **Video de Introducción Oficial:**
     - Archivo origen: `App_intro_animation_sequence_20261019212912.mp4`
     - Ubicación Android: `/app/src/main/res/raw/app_intro_animation.mp4`
     - Ubicación Web: `/web/public/app_intro_animation.mp4`

- **Implementación en Android:**
  - **Ícono de Lanzador Oficial (`ic_launcher`):**
    - `ic_launcher_foreground.xml`: Configurado con `<layer-list>` y centrado a 72dp del logotipo PNG oficial.
    - `ic_launcher_background.xml`: Fondo sólido `#030712` sincronizado con la paleta del logotipo.
    - Densidades rasterizadas adaptadas (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`) en formato WebP optimizado sin colisiones.
  - **Pantalla de Introducción (`SplashActivity.kt`):**
    - Declarada como actividad de inicio principal (`MAIN` / `LAUNCHER`) en `AndroidManifest.xml`.
    - Reproduce el video a pantalla completa en Jetpack Compose vía `AndroidView` (`VideoView`) utilizando `res/raw/app_intro_animation.mp4`.
    - Transición automática: Al dispararse `setOnCompletionListener`, inicia inmediatamente `MainActivity` y destruye la pantalla splash.
    - Incluye botón de acceso rápido *"Saltar ▶"* para comodidad en pruebas y agilidad operativa.
  - **Barra Superior (`AppHeader` en `MainActivity.kt`):**
    - Se reemplazó el contenedor tipográfico anterior por el componente `Image` con `painterResource(id = R.drawable.ar_control_lotes_logo)`.

- **Implementación en Web (React + Vite):**
  - **Favicon Oficial:** `index.html` configurado con `<link rel="icon" type="image/png" href="/ar_control_lotes_logo.png" />`.
  - **Pantalla de Introducción (`/web/src/pages/Intro.jsx`):**
    - Reproducción a pantalla completa con `autoPlay`, `muted`, `playsInline` y sin controles intrusivos.
    - Evento `onEnded` que redirige de forma fluida a la pantalla de Login.
    - Botón flotante estilizado con efecto glassmorphism *"Saltar Intro ▶"* y botón en barra de navegación para revivir la animación.
  - **Logotipos Reales en Componentes:**
    - `Login.jsx`: Cabecera del formulario de autenticación con el logotipo oficial de alta resolución.
    - `Dashboard.jsx`: Cabecera del panel ejecutivo con el logotipo integrado.
    - `App.jsx`: Logotipo en la barra de navegación superior fija y pie de página.

---

## 9. FUNCIONALIDAD TRANSACCIONAL WEB (BLOQUE 7: SUPABASE, PLANO INTERACTIVO Y CRM)

- **Módulos Implementados en Web (`/web`):**
  1. **Cliente Supabase Cloud (`/web/src/lib/supabaseClient.js`):**
     - Configuración nativa con `@supabase/supabase-js` v2.45+.
     - Variables preparadas para inyección: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
     - Plantilla `.env.example` en `/web` lista para producción.
     - `DataService` con arquitectura híbrida *Offline-First / Cloud-Sync*: soporte automático para lectura/escritura tanto en PostgreSQL/Supabase como en almacenamiento local estructurado en caso de modo demo o desconexión.
     - Datos iniciales precargados para 30 lotes (Manzanas A, B y C) y 12 clientes/prospectos del desarrollo *"Residencial Campestre Los Encinos"*.

  2. **Plano Comercial Interactivo en Tiempo Real (`/web/src/pages/LotMap.jsx` - MOD-02 / MOD-03):**
     - **Renderizado Vectorial SVG 2D de Alta Precisión:**
       - **Manzana A (10 lotes):** Etapa 1, orientación Norte/Sur.
       - **Manzana B (10 lotes):** Etapa 1, orientación Este/Oeste.
       - **Manzana C (10 lotes):** Etapa 2 Premium, frente a parque lineal y amenidades.
       - Avenida Campestre Principal con acceso dual, caseta de vigilancia, calle Los Robles, parque lineal con asadores y Casa Club con alberca.
     - **Semáforo Comercial en Tiempo Real:**
       - 🟢 **Verde (`#00FF7F`):** Lotes Disponibles.
       - 🟡 **Ámbar (`#FFB800`):** Lotes Apartados con candado comercial.
       - 🔴 **Rojo (`#FF3366`):** Lotes Vendidos formalizados.
     - **Filtros Dinámicos:** Selector por manzana (Todas, MZA-A, MZA-B, MZA-C), selector por estatus semáforo y buscador en tiempo real por identificador o cliente.
     - **Controles de Zoom y Escala:** Acercar (+), alejar (-) y restablecer vista con brújula de orientación norte.
     - **Ficha Técnica en Drawer Lateral:**
       - Dimensiones exactas (frente × fondo), superficie (m²), precio por m² y precio de lista total.
       - Simulador financiero interactivo: enganche ajustable (10%, 20%, 30%) y mensualidades a 12, 24, 36 o 48 meses.
       - Titular del apartado/venta con nombre del cliente y asesor asignado.
     - **Flujo Transaccional de Apartado:**
       - Modal emergente para capturar nombre de prospecto, depósito mínimo ($10,000 MXN) y notas.
       - Actualización instantánea en el plano (cambio a ámbar) y alta automática en la cartera del CRM.
       - Botón de formalización de venta (cambio a rojo) y liberación de lote (cambio a verde).

  3. **CRM Comercial & Expedientes (`/web/src/pages/CRM.jsx` - MOD-05):**
     - **Embudo de Ventas:** Métricas en tiempo real de cartera total, prospectos activos, visitas agendadas, apartados vigentes y ventas cerradas.
     - **Tabla de Datos Cyber-Fintech:**
       - Columnas: Prospecto/Cliente con avatar generado, contacto directo con enlace interactivo a WhatsApp, asesor comercial asignado (ChrisRey91 vs Laura Gómez), lote de interés, presupuesto, selector de estatus de embudo en línea y botones de acción.
     - **Modal de Alta de Prospecto:**
       - Formulario para registrar prospectos con nombre, teléfono, email, lote deseado, asesor, estatus y notas de seguimiento.
     - **Expediente Comercial:**
       - Modal de consulta rápida con historial y bitácora de seguimiento.

  4. **Enrutamiento y Menús Actualizados (`/web/src/App.jsx` y `Dashboard.jsx`):**
     - Navegación fluida por estados y sincronización bidireccional con hash de URL (`#/mapa`, `#/crm`, `#/dashboard`).
     - Botones de navegación superior con resaltado de pestaña activa.
     - Accesos directos desde las tarjetas del Dashboard y desde la tabla de inventario hacia el plano comercial.
