# MANUAL MAESTRO DE DESPLIEGUE A PRODUCCIÓN — AR CONTROL LOTES
**Ecosistema:** AR CONTROL INTELIGENTE  
**Producto:** AR CONTROL LOTES (ERP Inmobiliario & CRM)  
**Desarrollador Líder:** ChrisRey91  
**Versión:** v2.0.0-PRODUCCION  

---

Este manual detalla los pasos exactos para llevar **AR Control Lotes** (tanto la aplicación móvil nativa en Android como la aplicación web corporativa) a un entorno de producción real, 100% gratuito, seguro y conectado a la nube con Supabase.

---

## FASE 1: DESPLIEGUE DE LA BASE DE DATOS EN LA NUBE (SUPABASE)

Supabase ofrece una base de datos PostgreSQL en la nube con un plan gratuito robusto, ideal para producción.

1. **Crear Cuenta y Proyecto:**
   - Ingresa a [supabase.com](https://supabase.com) e inicia sesión.
   - Haz clic en **"New Project"**.
   - Asigna un nombre a tu organización y proyecto (ej. `ar-control-lotes-prod`).
   - Define una contraseña segura para la base de datos y selecciona la región más cercana a tus usuarios (ej. *US East* o *South America*).
   - Haz clic en **"Create new project"** y espera unos segundos a que se provisione.

2. **Ejecutar el Esquema SQL:**
   - Una vez creado el proyecto, ve al menú lateral izquierdo y selecciona **SQL Editor**.
   - Haz clic en **"New Query"**.
   - Abre el archivo `supabase_schema.sql` ubicado en la raíz del proyecto exportado, copia todo su contenido y pégalo en el editor SQL de Supabase.
   - Haz clic en **"Run"** para ejecutar el script. Esto creará automáticamente todas las tablas (`projects`, `stages`, `lots`, `clients`, `quotes`, `payments`, `reservations`, `advisor_commissions`), relaciones, llaves foráneas y políticas de seguridad (RLS) anti-doble venta.

3. **Obtener Credenciales de Conexión:**
   - En Supabase, ve al ícono de **Settings (Engranaje)** -> **API**.
   - Copia los siguientes dos valores:
     - **Project URL** (ej. `https://abcdefghijklm.supabase.co`)
     - **anon / public API Key** (cadena larga alfanumérica)

---

## FASE 2: CONFIGURACIÓN Y DESPLIEGUE DE LA APLICACIÓN WEB

La aplicación web está construida con React y Vite (`/web`), lista para desplegarse en plataformas gratuitas como **Vercel** o **Netlify**.

1. **Configurar Variables de Entorno Web:**
   - En tu computadora, dentro de la carpeta `/web`, duplica el archivo `.env.example` y renómbralo a `.env` (o `.env.production`).
   - Rellenar con tus credenciales obtenidas en Supabase:
     ```env
     VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
     VITE_SUPABASE_ANON_KEY=tu-anon-key-aqui
     ```

2. **Despliegue en Vercel (Recomendado):**
   - Instala Vercel CLI (opcional) o conecta tu repositorio GitHub a [vercel.com](https://vercel.com).
   - Crea un nuevo proyecto en Vercel importando la carpeta `/web` (o el repositorio completo configurando el *Root Directory* como `web`).
   - Configura las variables de entorno en el panel de Vercel (`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).
   - Haz clic en **Deploy**. Vercel compilará la aplicación y te entregará una URL pública corporativa HTTPS (ej. `https://ar-control-lotes.vercel.app`).

3. **Despliegue Alternativo en Netlify:**
   - Arrastra la carpeta de compilación (`web/dist` tras ejecutar `npm run build`) al panel de Netlify, o conecta el repositorio indicando como directorio de compilación `web` y comando `npm run build`.

---

## FASE 3: COMPILACIÓN Y DISTRIBUCIÓN DE LA APP ANDROID NATIVA

1. **Inyección de Conexión en Android:**
   - Abre el proyecto en **Android Studio**.
   - Localiza el archivo de configuración de red en `app/src/main/java/com/example/data/remote/ApiClient.kt`.
   - Inserta tu URL de Supabase y tu API Key:
     ```kotlin
     const val SUPABASE_REST_URL = "https://tu-proyecto.supabase.co/rest/v1/"
     const val SUPABASE_ANON_KEY = "tu-anon-key-aqui"
     ```

2. **Compilación del APK de Producción:**
   - En Android Studio, ve al menú superior: **Build** -> **Build Bundle(s) / APK(s)** -> **Build APK(s)**.
   - Una vez finalizado el proceso de Gradle, haz clic en el enlace *"Locate"* que aparecerá en la esquina inferior derecha.
   - El archivo ejecutable listo para producción se encontrará en:
     `app/build/outputs/apk/debug/app-debug.apk` (o *release* si configuras tu keystore de firma).

3. **Distribución a Asesores:**
   - Transfiere el archivo `.apk` vía USB, Google Drive, WhatsApp o correo electrónico a los dispositivos Android de los asesores inmobiliarios (`ChrisRey91`, Laura Gómez, etc.).
   - Los asesores podrán instalar la app y operar de forma nativa con sincronización en tiempo real contra la base de datos en Supabase.

---

## FASE 4: SEGURIDAD Y VERIFICACIÓN FINAL

- **Políticas de Seguridad:** El esquema SQL de Supabase incluye restricciones estrictas para garantizar que ningún lote pueda ser reservado o vendido simultáneamente por dos asesores (prevención absoluta de doble venta).
- **Protección de Secretos:** No se incluyen contraseñas ni llaves reales hardcodeadas en el código fuente. Todas las credenciales se manejan mediante variables de entorno (`.env`) o configuración centralizada.
