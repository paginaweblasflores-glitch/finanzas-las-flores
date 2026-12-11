# Finanzas · Corporación Las Flores

Sistema interno de gestión financiera para Restaurante Las Flores, Hotel Umaru y Restobar Mamina.
Reemplaza los Excel de flujo mayor, flujo menor y estado de pérdidas y ganancias.

**Uso confidencial e interno. El repositorio debe ser privado.**

> **Versión de demostración.** Los datos cargados son de prueba (marcados como tales en la base de datos).
> Después de los ajustes con gerencia se borran con `database/99_borrar_datos_prueba.sql`.

## Usuarios y módulos

| Usuario | Módulos |
|---|---|
| Gerente general | Tablero gerencial, Estado de resultados, Caja y bancos, Seguridad y accesos, Configuración |
| Contadora · flujo mayor | Inicio, Flujo mayor, Resumen |
| Contadora · flujo menor | Inicio, Mi caja (flujo menor), Resumen |

| Módulo | Qué hace |
|---|---|
| Inicio | Accesos directos a lo que hace cada contadora a diario y cifras del día |
| Flujo mayor | Tabla como el Excel (Fecha · Empresa · Concepto · Detalle 1 · Detalle 2 · Comprobante · Importe · Saldo), una pestaña por cuenta y saldo fila por fila |
| Mi caja (flujo menor) | Tabla como el Excel de caja menor (Fecha · Concepto · Detalle · Descripción · Responsable · Comprobante · Importe · Saldo) y confirmación del dinero recibido |
| Resumen | Reemplaza las tablas dinámicas: por concepto y detalle, por mes o año completo, con gráficos |
| Tablero gerencial | Márgenes con semáforo y metas, punto de equilibrio, comparativo anual |
| Estado de resultados | P&G en tiempo real por negocio, comparado con el año anterior, imprimible en PDF |
| Caja y bancos | Cuánto dinero hay, dónde está y cómo se movió |
| Seguridad y accesos | Quién entró, cuándo y desde qué equipo (los equipos nuevos se marcan) |
| Configuración | Conceptos y su línea del P&G, cajas y bancos, metas, cierre de meses |
| Avisos | Notificaciones por usuario; al abrir una, deja de aparecer |

## Tecnología

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 y Supabase (Auth + Postgres con RLS).
Se publica en Vercel.

## Puesta en marcha

### 1. Base de datos (Supabase → SQL Editor)

Ejecutar en orden. Cada archivo se puede volver a ejecutar y termina con una consulta de verificación.

| Archivo | Contenido |
|---|---|
| `database/01_schema.sql` | Tablas, funciones, reglas de seguridad (RLS) y líneas del P&G |
| `database/02_seed.sql` | Usuarios y contraseñas. **No está en el repositorio** (se entrega aparte) |
| `database/03_catalogos.sql` | Negocios, cajas y bancos, conceptos, metas |
| `database/04_datos_prueba.sql` | Datos de prueba sacados de los Excel. **No está en el repositorio** (son cifras reales) |
| `database/05_permisos.sql` | Permisos de tablas para usuarios con sesión |
| `database/06_login_por_cargo.sql` | El login muestra solo cargos (sin nombres personales) |
| `database/07_rendimiento.sql` | Menos consultas por página en reportes e índice de entregas pendientes |
| `database/08_nombres_negocios.sql` | RUC y razón social de cada negocio; nombres únicos de cajas (después de este, no volver a ejecutar 03) |
| `database/09_saldo_acumulado.sql` | Saldo acumulado fila por fila y datos de prueba inventados del 1 al 11 de diciembre 2026 |
| `database/10_notificaciones_vistas.sql` | Notificaciones vistas por usuario |
| `database/99_borrar_datos_prueba.sql` | Borra todo lo marcado como prueba y pone los saldos iniciales en 0 |

### 2. Variables de entorno

Copiar `.env.example` a `.env.local` y completar con los datos del proyecto
(Supabase → Project Settings → API):

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
```

Nunca poner la clave `sb_secret` en el proyecto ni en Vercel.

Para comprobar la conexión (si el login no muestra usuarios):

```
npm run revisar
```

Indica si falta `.env.local`, si la URL o la clave están mal, o si la base no tiene usuarios.
Después de corregir `.env.local`, siempre detener y volver a iniciar `npm run dev`.

### 3. Ejecutar en local

```
npm install
npm run dev
```

Abrir http://localhost:3000 y entrar con los usuarios del archivo 02.

### 4. Publicar en Vercel

1. Importar el repositorio en Vercel (se detecta Next.js solo).
2. En *Settings → Environment Variables* cargar las dos variables del paso 2.
3. En Supabase → *Authentication → URL Configuration*, poner la dirección de Vercel como *Site URL*.

Las funciones de Vercel corren en `pdx1` (Oregón), la misma región que la base de Supabase (`us-west-2`),
fijado en `vercel.json`. Si la base se cambia de región, cambiar también `regions` a la equivalente;
si no coinciden, cada consulta cruza el continente y las pantallas se vuelven lentas.

### 5. Antes de subir cambios

```
npm run typecheck
npm run lint
npm run build
```

## Qué no se sube (ver `.gitignore`)

- `.env.local` y cualquier clave.
- `database/02_seed.sql` (contraseñas) y `database/04_datos_prueba.sql` (cifras reales).
- La carpeta `doc/`: Excel de las contadoras, entrevistas, notas y documentos de trabajo.
- Excel, PDF, CSV y Word sueltos, respaldos de base de datos y archivos del editor o del asistente.

## Reglas del negocio implementadas

- **Entregas a caja menor:** cuando el flujo mayor registra un envío a una caja menor con responsable,
  queda *por confirmar* hasta que la responsable pulsa "Recibí el dinero" (o "No llegó").
  Solo entonces suma a la caja.
- **Saldo fila por fila:** cada registro nuevo se agrega al final con su saldo, como en el Excel;
  los filtros solo ocultan filas, no cambian el saldo.
- **Ventas con tarjeta:** se registra automáticamente la comisión de cobro (por defecto 3.6 %, editable en Configuración → Metas).
- **Dólares:** las cuentas en USD se muestran aparte y nunca se suman a los soles.
- **Cierre de meses:** un mes cerrado no admite registros, ediciones ni anulaciones.
- **Nada se borra:** los movimientos se anulan con motivo y todo cambio queda en auditoría.
- **Fechas:** siempre en hora de Lima.
