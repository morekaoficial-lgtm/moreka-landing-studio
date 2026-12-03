# Moreka Landing Studio

Aplicación full-stack para convertir productos de Shopify en landing pages estáticas de Moreka. Importa el producto mediante Shopify Admin GraphQL API, permite editarlo con vista previa en vivo, exporta un ZIP y publica los archivos en GitHub. Opcionalmente, cada publicación activa un workflow que copia la landing a un Droplet de DigitalOcean.

## Qué incluye

- Importación por URL de producto o handle de Shopify.
- Título, descripción, imágenes, variantes, precio, disponibilidad y metacampos.
- Editor de portada, beneficios, reseñas, especificaciones, SEO y datos de marca.
- Paleta de ocho colores y selector personalizado; botones, destacados, fondos y contraste se actualizan juntos.
- Selector de variantes por color, con detección desde `selectedOptions` o título de Shopify y corrección manual de colores no identificados.
- Vista previa de escritorio y móvil con el mismo renderizador que genera el HTML final.
- Exportación ZIP con `index.html`, favicon e imágenes locales.
- Publicación confirmada en un repositorio existente de GitHub, sin enviar el token al navegador.
- Workflow independiente por landing para despliegue mediante SSH y `rsync`.
- Borrador y ajustes guardados en este navegador con `localStorage`; no se sincronizan entre dispositivos.
- Acceso al editor protegido por `APP_ACCESS_KEY` cuando se configura.
- Aplicación instalable (PWA) y diseño adaptable a móvil.
- Datos de Moreka y recursos del producto K109 tomados de la página proporcionada por el usuario.

## Requisitos

- Node.js 20 para desarrollo local.
- Docker y Docker Compose para el despliegue recomendado.
- Una tienda Shopify y una credencial de Admin API con lectura de productos (`read_products`).
- Un repositorio de GitHub ya creado, con al menos un commit y una rama `main`.
- Un token de acceso fino de GitHub limitado a ese repositorio, con `Contents: Read and write`. Para escribir workflows, habilita también el permiso de workflows si GitHub lo solicita.
- Para el despliegue automático: acceso SSH al Droplet y Nginx.

## Configuración local

```bash
npm ci
cp .env.example .env
npm run dev
```

Abre `http://localhost:3000`. Sin credenciales externas se puede editar y exportar el ejemplo K109. La importación real de Shopify y la publicación en GitHub permanecen desactivadas hasta configurarlas.

## Variables de entorno

Edita `.env`; nunca lo subas a GitHub ni pegues sus valores en el chat.

```bash
cp .env.example .env
nano .env
```

Valores principales:

| Variable | Uso |
| --- | --- |
| `STUDIO_IMAGE` | Imagen GHCR construida por GitHub Actions. No uses `docker compose --build` en el Droplet. |
| `APP_ACCESS_KEY` | Clave que pedirá el editor. Configúrala antes de exponer la aplicación. |
| `SHOPIFY_SHOP` | Dominio interno, por ejemplo `tu-tienda.myshopify.com`. |
| `SHOPIFY_ACCESS_TOKEN` | Token de Admin API con `read_products`. |
| `SHOPIFY_API_VERSION` | Versión usada por el proyecto: `2026-10`. |
| `SHOPIFY_STOREFRONT_URL` | URL pública de respaldo si Shopify no devuelve la URL del producto. |
| `GITHUB_TOKEN` | Token de acceso fino limitado al repositorio de landings. |
| `GITHUB_OWNER` | Usuario u organización dueña del repositorio. |
| `GITHUB_REPO` | Repositorio existente, por ejemplo `moreka-landings`. |
| `GITHUB_BRANCH` | Rama de publicación, normalmente `main`. |
| `LANDING_REMOTE_ROOT` | Carpeta aislada de destino; valor previsto `/opt/moreka-landing-studio/landings`. |
| `PUBLIC_LANDING_BASE_URL` | Base pública opcional. Déjala vacía mientras uses túneles SSH. |

`APP_ID`, `APP_SECRET` y `DATABASE_URL` son exigidas al arrancar por la plantilla del servidor. Esta versión no abre ninguna conexión MySQL ni guarda productos en una base de datos. Cambia igualmente `APP_SECRET` por una cadena aleatoria:

```bash
sed -i "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env
sed -i "s/^APP_ACCESS_KEY=.*/APP_ACCESS_KEY=$(openssl rand -hex 24)/" .env
```

Después de editar `.env`, reinicia el contenedor para aplicar los cambios.

## Metacampos opcionales de Shopify

La aplicación funciona sin metacampos, pero éstos permiten preparar productos más completos. Se consultan hasta 100 metacampos del producto.

| Metafield (`custom`) | Contenido |
| --- | --- |
| `landing_eyebrow` | Etiqueta superior de la portada. |
| `landing_hero_title` | Título principal. |
| `landing_hero_accent` | Parte del título en el color principal elegido. |
| `landing_accent` | Color principal hexadecimal, por ejemplo `#2563eb`. |
| `landing_subtitle` | Resumen de características. |
| `landing_description` | Descripción principal. |
| `landing_hero_image` | URL de la imagen principal. |
| `landing_slug` | Slug de salida, por ejemplo `k109`. |
| `landing_specs` | JSON con etiquetas y valores. |
| `landing_benefits` | Arreglo JSON de beneficios. |
| `landing_testimonials` | Arreglo JSON de reseñas reales. |
| `landing_contents` | Contenido del empaque. |
| `landing_cta_label` | Texto del botón principal. |
| `landing_final_headline` | Titular del cierre. |
| `landing_seo_title` | Título SEO. |
| `landing_seo_description` | Descripción SEO. |
| `landing_seo_keywords` | Palabras clave separadas por comas. |

También se aceptan metacampos bajo el namespace `specs`: cada clave se convierte en una fila de especificaciones.

Ejemplo de `custom.landing_specs` (JSON):

```json
{
  "Modelo": "K109",
  "Capacidad": "10000mAh / 38.5Wh / 3.85V",
  "Salida inalámbrica": "5W / 7.5W / 10W / 15W"
}
```

Ejemplo de `custom.landing_benefits`:

```json
[
  {
    "title": "Carga inalámbrica magnética",
    "description": "Descripción real del beneficio del producto.",
    "bullet": "Hasta 15W de potencia inalámbrica."
  }
]
```

Ejemplo de `custom.landing_testimonials`:

```json
[
  {
    "name": "Nombre del cliente",
    "quote": "Opinión real autorizada para su publicación."
  }
]
```

No se inventan reseñas: si Shopify no trae `landing_testimonials` y no las agregas en el editor, la sección se omite.

## Despliegue aislado en el Droplet de DigitalOcean

Esta instalación está diseñada para coexistir con otros proyectos. Usa los contenedores `moreka-landing-studio` y `moreka-landing-pages`, la red exclusiva `moreka-landing-studio-net`, la carpeta `/opt/moreka-landing-studio` y los puertos locales `3010` y `3011`. No modifica Nginx del host, no ejecuta Certbot, no reinicia servicios y no compila imágenes dentro del Droplet.

### 1. Revisa sin modificar nada

Estos comandos solamente consultan el estado:

```bash
free -h
df -h /
sudo docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
sudo ss -ltnp | grep -E ':(3010|3011)\s' || true
```

Si el último comando muestra que alguno de esos puertos está ocupado, detente y cambia solamente el puerto externo de este proyecto antes de iniciarlo. No uses `docker system prune`, `docker volume prune`, `pkill`, `pm2 restart all` ni reinicios generales.

### 2. Sube el editor y construye la imagen en GitHub

El repositorio del **editor** y el de las **landings generadas** deben ser distintos. En tu computadora, dentro del proyecto:

```bash
git init
git add .
git commit -m "Moreka Landing Studio"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/moreka-landing-studio.git
git push -u origin main
```

El workflow `.github/workflows/build-studio.yml` construirá la imagen en GitHub Actions y la publicará en GHCR. Espera a que termine correctamente en la pestaña **Actions**. No hay ningún paso de despliegue automático al Droplet para el editor.

Si el paquete GHCR es privado, inicia sesión en el Droplet con un token que tenga solamente `read:packages`. No escribas ese token en archivos ni lo envíes por chat:

```bash
read -p "Usuario de GitHub: " GHCR_USER
read -s -p "Token con read:packages: " GHCR_TOKEN; echo
echo "$GHCR_TOKEN" | sudo docker login ghcr.io -u "$GHCR_USER" --password-stdin
unset GHCR_TOKEN
```

### 3. Instala sin tocar los proyectos existentes

```bash
cd /opt
sudo git clone https://github.com/TU_USUARIO/moreka-landing-studio.git
sudo chown -R "$USER":"$USER" /opt/moreka-landing-studio
cd /opt/moreka-landing-studio
cp .env.example .env
sed -i "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env
sed -i "s/^APP_ACCESS_KEY=.*/APP_ACCESS_KEY=$(openssl rand -hex 24)/" .env
nano .env
```

En `.env` cambia `STUDIO_IMAGE` por `ghcr.io/TU_USUARIO/moreka-landing-studio:latest`, usando el mismo nombre del repositorio. Configura Shopify y GitHub. La contraseña de acceso generada se puede consultar después con `grep '^APP_ACCESS_KEY=' .env`; no la compartas.

Ahora inicia solamente los dos contenedores nuevos:

```bash
cd /opt/moreka-landing-studio
sudo docker compose pull
sudo docker compose up -d
sudo docker compose ps
curl http://127.0.0.1:3010/api/health
curl http://127.0.0.1:3011/
```

La primera respuesta debe ser `{"status":"ok"}`. El editor escucha en `127.0.0.1:3010` y las landings en `127.0.0.1:3011`; ninguno queda expuesto directamente a internet.

### 4. Accede mediante túnel SSH

Ejecuta esto en la terminal de tu computadora, no en la consola del Droplet:

```bash
ssh -L 3010:127.0.0.1:3010 -L 3011:127.0.0.1:3011 USUARIO@IP_DEL_DROPLET
```

Mientras esa terminal permanezca abierta, visita:

- Editor: `http://localhost:3010`.
- Servidor de landings: `http://localhost:3011/{slug}/`.

Los archivos `deploy/nginx-studio.conf` y `deploy/nginx-landings.conf` son referencias para una futura publicación con dominio. No se copian ni se activan en esta instalación aislada.

### 5. Actualiza únicamente este proyecto

Después de que GitHub Actions termine de construir una nueva imagen:

```bash
cd /opt/moreka-landing-studio
git pull
sudo docker compose pull landing-studio
sudo docker compose up -d --no-deps landing-studio
```

Esto recrea solamente `moreka-landing-studio`. No afecta otros contenedores ni procesos del servidor.

## Publicación y despliegue automático de landings

### 1. Prepara el repositorio de destino

Crea en GitHub un repositorio privado llamado `moreka-landings` con un README inicial para que exista la rama `main`. El editor escribirá:

```text
moreka-landings/
├── landings/
│   └── k109/
│       ├── index.html
│       └── assets/
└── .github/
    └── workflows/
        └── deploy-k109.yml
```

Cada producto tiene su propia carpeta y su propio workflow. Publicar de nuevo el mismo slug actualiza esa landing; no modifica Shopify.

### 2. Crea una llave SSH exclusiva para GitHub Actions

En el Droplet:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/moreka_landings_actions -C "github-actions-moreka-landings"
cat ~/.ssh/moreka_landings_actions.pub >> ~/.ssh/authorized_keys
chmod 700 ~/.ssh
chmod 600 ~/.ssh/authorized_keys
cat ~/.ssh/moreka_landings_actions
```

Copia la llave privada mostrada únicamente al secreto de GitHub indicado abajo. No la pegues en el chat ni en el repositorio. Para retirar el acceso, elimina la línea correspondiente de `authorized_keys`.

### 3. Configura los secretos del repositorio de landings

En GitHub, abre **Settings → Secrets and variables → Actions** y crea:

| Secreto | Valor |
| --- | --- |
| `DO_HOST` | IP del Droplet. |
| `DO_USER` | Usuario SSH con permiso de escritura solamente en `/opt/moreka-landing-studio/landings`. |
| `DO_SSH_KEY` | Contenido completo de la llave privada creada arriba. |
| `DO_SSH_PORT` | Opcional; usa `22` salvo que tu SSH escuche en otro puerto. |

El token `GITHUB_TOKEN` de la aplicación se configura solamente en `/opt/moreka-landing-studio/.env`. Los secretos `DO_*` se configuran solamente en el repositorio de landings. Ninguno debe aparecer en el código.

### 4. Publica

1. Abre el editor e importa un producto.
2. Revisa contenido, colores de variantes, especificaciones, paleta de marca y vista móvil.
3. Entra en **Publicar**.
4. Comprueba propietario, repositorio, rama y slug.
5. Pulsa **Revisar y publicar** y confirma.
6. GitHub recibe los archivos y ejecuta el workflow. Con el túnel SSH activo, la landing quedará en `http://localhost:3011/{slug}/`. Si más adelante configuras un dominio, se mostrará la URL definida en `PUBLIC_LANDING_BASE_URL`.

También puedes usar **Descargar ZIP** y alojar esa carpeta manualmente sin GitHub.

## Verificación y comandos útiles

```bash
npm run check
npm run test
npm run build
npm start
```

Pruebas incluidas: extracción de handle, slugs, detección automática y manual de colores, contraste de la paleta, escape de HTML, selector de variantes, omisión de reseñas vacías, contenido del workflow y escritura atómica simulada en la API de GitHub. Las conexiones reales requieren tus credenciales.

Revisar logs en el Droplet:

```bash
cd /opt/moreka-landing-studio
sudo docker compose logs --tail=100 landing-studio
```

## Estructura principal

- `src/`: editor React y vista previa.
- `contracts/`: tipos, datos de Moreka y renderizador estático compartido.
- `api/services/shopify.ts`: consulta GraphQL y normalización del producto.
- `api/services/bundle.ts`: imágenes, ZIP y workflow.
- `api/services/github.ts`: publicación confirmada y atómica mediante GitHub Git Data API.
- `deploy/`: configuración inicial de Nginx.

## Notas de operación

- Límites por producto: 20 imágenes, 100 variantes, 6 beneficios, 100 especificaciones y 12 reseñas.
- Las imágenes de Shopify se solicitan a su CDN con ancho máximo de 1600 píxeles y se copian localmente al exportar. Las imágenes de demostración ya están optimizadas.
- Los botones de compra apuntan al producto y variante de Shopify; la landing no procesa pagos.
- El mapa y las fuentes usan recursos externos de Google. El resto del contenido e imágenes queda local.
- El editor no cambia productos, precios ni inventario en Shopify.
- No se incluye una base de datos de borradores. Al limpiar los datos del navegador se pierde el borrador local.
