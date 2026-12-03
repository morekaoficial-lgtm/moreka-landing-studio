import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { assetFileName, renderLanding } from "../../contracts/renderer";
import type { LandingData, PublishSettings } from "../../contracts/landing";

export type BundleFile = { path: string; content: Buffer };

function publicAssetRoot(): string {
  const source = path.join(process.cwd(), "public");
  return existsSync(source) ? source : path.join(process.cwd(), "dist", "public");
}

function assertLocalAsset(url: string): void {
  if (!/^\/(brand|demo)\/[a-zA-Z0-9._-]+$/.test(url)) throw new Error(`Ruta local de recurso no permitida: ${url}`);
}

async function imageBuffer(url: string): Promise<Buffer> {
  if (url.startsWith("/brand/") || url.startsWith("/demo/")) {
    assertLocalAsset(url);
    return readFile(path.join(publicAssetRoot(), url.replace(/^\/(brand|demo)\//, "$1/")));
  }
  const parsed = new URL(url);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error(`URL de imagen no permitida: ${url}`);
  if (parsed.hostname === "cdn.shopify.com") parsed.searchParams.set("width", "1600");
  const response = await fetch(parsed, { signal: AbortSignal.timeout(30000), redirect: "follow" });
  if (!response.ok) throw new Error(`No se pudo descargar una imagen (HTTP ${response.status}): ${parsed.hostname}`);
  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > 20 * 1024 * 1024) throw new Error("Una de las imágenes supera el límite de 20 MB.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > 20 * 1024 * 1024) throw new Error("Una de las imágenes supera el límite de 20 MB.");
  if (!response.headers.get("content-type")?.startsWith("image/")) throw new Error(`El recurso descargado no es una imagen: ${parsed.hostname}`);
  return buffer;
}

export function deploymentWorkflow(data: LandingData, settings: PublishSettings): string {
  const folder = `${settings.basePath.replace(/^\/+|\/+$/g, "")}/${data.slug}`;
  const workflowName = `Publicar ${data.slug}`;
  const remoteRoot = (process.env.LANDING_REMOTE_ROOT || "/opt/moreka-landing-studio/landings").replace(/\/+$/, "");
  const lines = [
    `name: ${JSON.stringify(workflowName)}`,
    "on:",
    "  push:",
    `    branches: [${JSON.stringify(settings.branch)}]`,
    "    paths:",
    `      - ${JSON.stringify(`${folder}/**`)}`,
    `      - ${JSON.stringify(`.github/workflows/deploy-${data.slug}.yml`)}`,
    "  workflow_dispatch:",
    "concurrency:",
    `  group: deploy-${data.slug}`,
    "  cancel-in-progress: true",
    "permissions:",
    "  contents: read",
    "jobs:",
    "  deploy:",
    "    runs-on: ubuntu-latest",
    "    env:",
    `      LANDING_SOURCE: ${JSON.stringify(folder)}`,
    `      LANDING_REMOTE: ${JSON.stringify(`${remoteRoot}/${data.slug}`)}`,
    "    steps:",
    "      - uses: actions/checkout@v4",
    "      - name: Configurar acceso SSH",
    "        run: |",
    "          mkdir -p ~/.ssh && chmod 700 ~/.ssh",
    '          printf \'%s\\n\' "${{ secrets.DO_SSH_KEY }}" > ~/.ssh/id_ed25519',
    "          chmod 600 ~/.ssh/id_ed25519",
    '          PORT="${{ secrets.DO_SSH_PORT || \'22\' }}"',
    '          ssh-keyscan -p "$PORT" -H "${{ secrets.DO_HOST }}" >> ~/.ssh/known_hosts',
    "      - name: Copiar landing al Droplet",
    "        run: |",
    '          PORT="${{ secrets.DO_SSH_PORT || \'22\' }}"',
    '          TARGET="${{ secrets.DO_USER }}@${{ secrets.DO_HOST }}"',
    '          ssh -p "$PORT" "$TARGET" "mkdir -p \'$LANDING_REMOTE\'"',
    '          rsync -az --delete -e "ssh -p $PORT" "$LANDING_SOURCE/" "$TARGET:$LANDING_REMOTE/"',
    "",
  ];
  return lines.join("\n");
}

export async function createLandingFiles(data: LandingData, settings?: PublishSettings): Promise<BundleFile[]> {
  if (!data.heroTitle.trim()) throw new Error("El producto necesita un título.");
  if (!data.productUrl.trim()) throw new Error("Falta la URL de compra del producto.");
  const files: BundleFile[] = [
    { path: "index.html", content: Buffer.from(renderLanding(data, "export"), "utf8") },
    { path: "favicon.ico", content: await readFile(path.join(publicAssetRoot(), "favicon.ico")) },
    { path: "assets/favicon.png", content: await readFile(path.join(publicAssetRoot(), "icon-192.png")) },
  ];
  const urls = new Set<string>([
    data.brand.logoBlue,
    data.brand.logoWhite,
    data.heroImage,
    ...data.images.map((item) => item.url),
    ...data.benefits.map((item) => item.imageUrl),
  ]);
  urls.delete("");
  for (const url of urls) {
    files.push({ path: `assets/${assetFileName(url)}`, content: await imageBuffer(url) });
  }
  if (settings?.includeWorkflow) {
    files.push({ path: `.github/workflows/deploy-${data.slug}.yml`, content: Buffer.from(deploymentWorkflow(data, settings), "utf8") });
  }
  return files;
}
