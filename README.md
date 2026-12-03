# Moreka Landing Studio

Aplicación full-stack para convertir productos de Shopify en landing pages estáticas de Moreka. Importa el producto mediante Shopify Admin GraphQL API, permite editarlo con vista previa en vivo, exportar un ZIP y publicarlo en **un repositorio de GitHub por producto con GitHub Pages activado**.

El Droplet ejecuta solamente el editor. Las landings publicadas se alojan en GitHub Pages, no en DigitalOcean.

## Flujo de publicación

Al confirmar **Publicar**, la aplicación:

1. Genera `index.html`, favicon, imágenes locales, `.nojekyll` y `README.md`.
2. Crea un repositorio público para el producto si todavía no existe. El nombre sugerido es `moreka-{slug}`.
3. Publica todos los archivos en la raíz de la rama elegida mediante un commit atómico.
4. Activa GitHub Pages desde esa rama y la carpeta `/`.
5. Si se indicó un dominio, genera `CNAME` y lo guarda en la configuración de GitHub Pages.
6. Devuelve enlaces al repositorio, la configuración de Pages y la landing.

Si el repositorio ya existe, conserva el resto de su contenido y actualiza la landing sin usar `force`. Publicar de nuevo el mismo producto actualiza su repositorio. La primera construcción de Pages puede tardar unos minutos.

## Funciones

- Importación por URL de producto o handle de Shopify.
- Título, descripción, imágenes, variantes, precio, disponibilidad y metacampos.
- Editor de portada, beneficios, reseñas, especificaciones, SEO y datos de marca.
- Paleta de ocho colores y selector personalizado con contraste automático.
- Selector de variantes por color, detección desde `selectedOptions` o título y corrección manual.
- Vista previa de escritorio y móvil con el mismo renderizador del HTML final.
- Exportación ZIP con HTML, favicon e imágenes locales.
- Repositorio individual por producto y activación automática de GitHub Pages.
- Dominio personalizado opcional por producto.
- Confirmación explícita antes de cualquier publicación.
- Ninguna operación de escritura sobre productos, precios o inventario de Shopify.
- Borrador y ajustes guardados en el navegador con `localStorage`; no se sincronizan entre dispositivos.
- Acceso al editor protegido por `APP_ACCESS_KEY`.
- Aplicación instalable (PWA) y diseño adaptable a móviles.

## Requisitos

- Node.js 20 para desarrollo local.
- Docker y Docker Compose para el despliegue recomendado del editor.
- Una credencial de Shopify Admin API con `read_products`.
- Una cuenta de GitHub y un token con permisos para crear repositorios, escribir contenido y administrar Pages.

## Configuración local

```bash
npm ci
cp .env.example .env
npm run dev
```

Abre `http://localhost:3000`. Sin credenciales externas se puede editar y exportar el ejemplo K109. La importación real de Shopify y la publicación permanecen desactivadas hasta configurarlas.

## Variables de entorno

Edita `.env`; nunca lo subas a GitHub ni pegues sus valores en el chat.

| Variable | Uso |
| --- | --- |
| `STUDIO_IMAGE` | Imagen GHCR construida por GitHub Actions. No compiles Docker en el Droplet. |
| `APP_ACCESS_KEY` | Clave que pedirá el editor. Es obligatoria al exponerlo en internet. |
| `SHOPIFY_SHOP` | Dominio interno, por ejemplo `tu-tienda.myshopify.com`. |
| `SHOPIFY_ACCESS_TOKEN` | Token de Admin API con `read_products`. |
| `SHOPIFY_API_VERSION` | Versión utilizada por el proyecto: `2026-10`. |
| `SHOPIFY_STOREFRONT_URL` | URL pública de respaldo si Shopify no devuelve la URL del producto. |
| `GITHUB_TOKEN` | Token para crear y actualizar repositorios de productos y configurar Pages. |
| `GITHUB_OWNER` | Usuario u organización que será propietario de los repositorios. |
| `GITHUB_BRANCH` | Rama de publicación, normalmente `main`. |

`APP_ID`, `APP_SECRET` y `DATABASE_URL` son exigidas por la plantilla del servidor. Esta versión no abre ninguna conexión MySQL ni guarda productos en una base de datos.

Genera valores seguros al instalar:

```bash
sed -i "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env
sed -i "s/^APP_ACCESS_KEY=.*/APP_ACCESS_KEY=$(openssl rand -hex 24)/" .env
chmod 600 .env
```

## Permisos del token de GitHub

Para un fine-grained personal access token, habilita el acceso necesario para trabajar con repositorios nuevos y configura:

- **Administration:** Read and write, o el permiso específico de creación de repositorios cuando esté disponible.
- **Contents:** Read and write.
- **Pages:** Read and write.

Si el token está restringido a una lista fija de repositorios, no podrá crear ni administrar correctamente los repositorios nuevos. Un classic token con `repo` también es compatible, pero tiene un alcance más amplio. Guarda el token solamente en `.env` y revócalo si llega a exponerse.

Ya no se necesitan `GITHUB_REPO`, `PUBLIC_LANDING_BASE_URL`, `LANDING_REMOTE_ROOT` ni secretos `DO_*` para publicar las landings.

## Dominio personalizado y DNS

En **Publicar → Dominio y GitHub Pages** escribe solamente el host, por ejemplo:

```text
k109.morekashop.com
```

No incluyas `https://` ni rutas. La aplicación configura el dominio en GitHub y crea el archivo `CNAME`, pero **no puede modificar el DNS de tu proveedor**.

Para un subdominio, crea en el proveedor DNS un registro CNAME hacia:

```text
TU_USUARIO.github.io
```

Para un dominio raíz o apex, sigue las instrucciones oficiales de GitHub para registros A y AAAA: https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site

El dominio puede requerir propagación DNS y la emisión del certificado HTTPS puede tardar. La aplicación no fuerza HTTPS inmediatamente para evitar fallos mientras el certificado está pendiente. Si dejas el campo vacío al republicar, se utilizará la URL `github.io` y se retirará el dominio personalizado previo de Pages.

## Despliegue aislado del editor en DigitalOcean

La instalación utiliza el contenedor `moreka-landing-studio`, la red `moreka-landing-studio-net`, la carpeta `/opt/moreka-landing-studio` y el puerto `3010`. No modifica Nginx del host, Certbot ni otros proyectos.

### Revisión sin cambios

```bash
free -h
df -h /
sudo docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
sudo ss -ltnp | grep -E ':3010\s' || true
```

Si el puerto está ocupado por otro proyecto, detente. No uses `docker system prune`, `docker volume prune`, `pkill`, `pm2 restart all` ni reinicios generales.

### Construcción de la imagen

`.github/workflows/build-studio.yml` construye el editor en GitHub Actions y publica `ghcr.io/{propietario}/moreka-landing-studio:latest`. Espera a que el workflow termine correctamente antes de descargar la imagen.

Si GHCR es privado:

```bash
read -p "Usuario de GitHub: " GHCR_USER
read -s -p "Token con read:packages: " GHCR_TOKEN; echo
printf '%s' "$GHCR_TOKEN" | sudo docker login ghcr.io -u "$GHCR_USER" --password-stdin
unset GHCR_TOKEN
```

### Instalación

```bash
cd /opt
sudo git clone https://github.com/TU_USUARIO/moreka-landing-studio.git
sudo chown -R "$USER":"$USER" /opt/moreka-landing-studio
cd /opt/moreka-landing-studio
cp .env.example .env
nano .env
```

Configura `STUDIO_IMAGE`, Shopify y GitHub. Después inicia solamente el editor:

```bash
cd /opt/moreka-landing-studio
sudo docker compose pull landing-studio
sudo docker compose up -d --no-deps landing-studio
sudo docker compose ps
curl http://127.0.0.1:3010/api/health
```

Para una prueba pública temporal puedes cambiar el puerto del editor a `0.0.0.0:3010:3000`. Mantén `APP_ACCESS_KEY` configurada y utiliza dominio con HTTPS para producción.

### Actualización únicamente del editor

Cuando GitHub Actions termine una nueva imagen:

```bash
cd /opt/moreka-landing-studio
git pull
sudo docker compose pull landing-studio
sudo docker compose up -d --no-deps landing-studio
```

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

También se aceptan metacampos bajo el namespace `specs`. No se inventan reseñas: si no existen, la sección se omite.

## Verificación

```bash
npm run check
npm run test
npm run build
npm start
```

Las pruebas cubren importación, slugs, colores, contraste, escape HTML, variantes, archivos de Pages, validación del dominio, creación del repositorio, commit atómico en raíz y activación de Pages con `CNAME`. Las conexiones reales requieren tus credenciales.

Logs exclusivos del editor:

```bash
cd /opt/moreka-landing-studio
sudo docker compose logs --tail=100 landing-studio
```

## Estructura principal

- `src/`: editor React y vista previa.
- `contracts/`: tipos, datos de Moreka y renderizador estático compartido.
- `api/services/shopify.ts`: consulta GraphQL y normalización del producto.
- `api/services/bundle.ts`: imágenes, HTML y archivos necesarios para Pages.
- `api/services/github.ts`: creación del repositorio, publicación atómica y configuración de Pages.
- `deploy/`: referencias de configuración del editor.

Límites por producto: 20 imágenes, 100 variantes, 6 beneficios, 100 especificaciones y 12 reseñas. Las imágenes de Shopify se solicitan a su CDN con ancho máximo de 1600 píxeles y se copian localmente al exportar.
