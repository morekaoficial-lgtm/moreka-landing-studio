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

export async function createLandingFiles(data: LandingData, settings?: PublishSettings): Promise<BundleFile[]> {
  if (!data.heroTitle.trim()) throw new Error("El producto necesita un título.");
  if (!data.productUrl.trim()) throw new Error("Falta la URL de compra del producto.");

  const productName = `${data.heroTitle} ${data.heroAccent}`.trim();
  const readme = [
    `# ${productName}`,
    "",
    `Landing estática de Moreka para el producto ${data.slug}.`,
    "",
    "Publicada con GitHub Pages desde la raíz de este repositorio.",
    `Compra: ${data.productUrl}`,
    "",
  ].join("\n");

  const files: BundleFile[] = [
    { path: "index.html", content: Buffer.from(renderLanding(data, "export"), "utf8") },
    { path: "favicon.ico", content: await readFile(path.join(publicAssetRoot(), "favicon.ico")) },
    { path: "assets/favicon.png", content: await readFile(path.join(publicAssetRoot(), "icon-192.png")) },
    { path: ".nojekyll", content: Buffer.alloc(0) },
    { path: "README.md", content: Buffer.from(readme, "utf8") },
  ];

  if (settings?.customDomain) {
    files.push({ path: "CNAME", content: Buffer.from(`${settings.customDomain}\n`, "utf8") });
  }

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
  return files;
}
