import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import JSZip from "jszip";
import { importShopifyProduct } from "../services/shopify";
import { createLandingFiles } from "../services/bundle";
import { publishLanding } from "../services/github";
import type { LandingData, PublishSettings } from "../../contracts/landing";

const text = (max: number) => z.string().max(max);
const url = z.string().max(2048);
const imageSchema = z.object({ id: text(300), url, alt: text(500) });
const variantSchema = z.object({
  id: text(300),
  title: text(300),
  sku: text(300),
  price: text(50),
  compareAtPrice: text(50),
  currency: text(8),
  available: z.boolean(),
  imageUrl: url.optional(),
  colorName: text(120),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  colorSource: z.enum(["auto", "manual", "unknown"]),
});
const landingSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,71}$/),
  sourceHandle: text(300),
  shopUrl: url,
  productUrl: url.min(1),
  eyebrow: text(180),
  heroTitle: text(240).min(1),
  heroAccent: text(160),
  subtitle: text(500),
  description: text(8000),
  price: text(50),
  compareAtPrice: text(50),
  currency: text(8),
  selectedVariantId: text(300),
  variants: z.array(variantSchema).max(100),
  images: z.array(imageSchema).max(20),
  heroImage: url,
  benefits: z.array(z.object({ title: text(300), description: text(6000), bullet: text(500), imageUrl: url })).max(6),
  specifications: z.array(z.object({ label: text(180), value: text(2000) })).max(100),
  testimonials: z.array(z.object({ quote: text(3000), name: text(180) })).max(12),
  contents: text(2000),
  ctaLabel: text(100),
  finalHeadline: text(240),
  seoTitle: text(240),
  seoDescription: text(500),
  seoKeywords: text(800),
  brand: z.object({
    name: text(180),
    logoBlue: url,
    logoWhite: url,
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    whatsapp: text(30),
    email: z.string().email().max(254),
    address: text(600),
    hours: text(600),
    mapUrl: url,
    footerText: text(300),
  }),
});
const publishSettingsSchema = z.object({
  owner: z.string().min(1).max(100),
  repo: z.string().min(1).max(100),
  branch: z.string().min(1).max(180),
  basePath: z.string().min(1).max(300),
  includeWorkflow: z.boolean(),
});

export const studioRoutes = new Hono();

studioRoutes.use("*", async (c, next) => {
  const expected = process.env.APP_ACCESS_KEY || "";
  if (expected && c.req.header("x-app-key") !== expected) {
    return c.json({ error: "La clave de acceso no es correcta." }, 401);
  }
  await next();
});

studioRoutes.get("/status", (c) => {
  const shop = (process.env.SHOPIFY_SHOP || "").replace(/\.myshopify\.com$/, "");
  return c.json({
    shopifyConfigured: Boolean(process.env.SHOPIFY_SHOP && process.env.SHOPIFY_ACCESS_TOKEN),
    githubConfigured: Boolean(process.env.GITHUB_TOKEN),
    accessKeyRequired: Boolean(process.env.APP_ACCESS_KEY),
    shop,
    githubOwner: process.env.GITHUB_OWNER || "",
    githubRepo: process.env.GITHUB_REPO || "",
    githubBranch: process.env.GITHUB_BRANCH || "main",
    publicLandingBaseUrl: process.env.PUBLIC_LANDING_BASE_URL || "",
  });
});

studioRoutes.post("/shopify/import", bodyLimit({ maxSize: 20 * 1024, onError: (c) => c.body(null, 413) }), async (c) => {
  try {
    const body = await c.req.json();
    const input = z.object({ product: z.string().min(1).max(2048) }).parse(body);
    const data = await importShopifyProduct(input.product);
    return c.json({ data });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "No se pudo importar el producto." }, 400);
  }
});

studioRoutes.post("/export", bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.body(null, 413) }), async (c) => {
  try {
    const body = await c.req.json();
    const data = landingSchema.parse(body.data) as LandingData;
    const files = await createLandingFiles(data);
    const zip = new JSZip();
    for (const file of files) zip.file(file.path, file.content);
    zip.file(
      "LEEME.txt",
      `Landing: ${data.heroTitle} ${data.heroAccent}\n\nSube el contenido de este paquete a tu hosting. El archivo index.html es la entrada.\nLas imágenes están incluidas localmente en assets/. Los botones de compra apuntan a Shopify.\n`,
    );
    const output = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
    c.header("Content-Type", "application/zip");
    c.header("Content-Disposition", `attachment; filename="landing-${data.slug}.zip"`);
    c.header("Content-Length", String(output.byteLength));
    const bodyBuffer = output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength) as ArrayBuffer;
    return c.body(bodyBuffer);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "No se pudo generar la landing." }, 400);
  }
});

studioRoutes.post("/github/publish", bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.body(null, 413) }), async (c) => {
  try {
    const body = await c.req.json();
    const data = landingSchema.parse(body.data) as LandingData;
    const settings = publishSettingsSchema.parse(body.settings) as PublishSettings;
    if (body.confirm !== true) return c.json({ error: "Debes confirmar explícitamente antes de publicar." }, 400);
    const result = await publishLanding(data, settings);
    return c.json({ result });
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "No se pudo publicar en GitHub." }, 400);
  }
});
