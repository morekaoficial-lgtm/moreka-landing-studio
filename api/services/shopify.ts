import { parse } from "node-html-parser";
import { MOREKA_BRAND, type Benefit, type LandingData, type Specification, type Testimonial } from "../../contracts/landing";
import { detectVariantColor, safeHex } from "../../contracts/colors";

const PRODUCT_QUERY = `
query LandingProduct($query: String!) {
  shop { name primaryDomain { url } }
  products(first: 1, query: $query) {
    nodes {
      id title handle descriptionHtml productType vendor tags onlineStoreUrl
      priceRangeV2 { minVariantPrice { currencyCode } }
      images(first: 20) { nodes { id url altText } }
      variants(first: 100) { nodes { id title sku price compareAtPrice availableForSale selectedOptions { name value } image { url } } }
      metafields(first: 100) { nodes { namespace key value type } }
    }
  }
}`;

type Metafield = { namespace: string; key: string; value: string; type: string };
type ShopifyProduct = {
  id: string;
  title: string;
  handle: string;
  descriptionHtml: string;
  productType: string;
  vendor: string;
  tags: string[];
  onlineStoreUrl: string | null;
  priceRangeV2: { minVariantPrice: { currencyCode: string } };
  images: { nodes: { id: string; url: string; altText: string | null }[] };
  variants: {
    nodes: {
      id: string;
      title: string;
      sku: string | null;
      price: string;
      compareAtPrice: string | null;
      availableForSale: boolean;
      selectedOptions: { name: string; value: string }[];
      image: { url: string } | null;
    }[];
  };
  metafields: { nodes: Metafield[] };
};

export function extractProductHandle(input: string): string {
  const value = input.trim();
  if (!value) throw new Error("Escribe la URL o el handle del producto.");
  try {
    const url = new URL(value);
    const match = url.pathname.match(/\/products\/([^/]+)/i);
    if (!match) throw new Error("La URL no contiene /products/{handle}.");
    return decodeURIComponent(match[1]).toLowerCase();
  } catch (error) {
    if (error instanceof Error && error.message.includes("/products/")) throw error;
  }
  const handle = value.replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,254}$/.test(handle)) {
    throw new Error("Usa una URL de producto de Shopify o un handle válido.");
  }
  return handle;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

function cleanText(value: string): string {
  return parse(value || "").textContent.replace(/\s+/g, " ").trim();
}

function descriptionParts(html: string): { paragraphs: string[]; items: string[] } {
  const root = parse(html || "");
  const paragraphs = root
    .querySelectorAll("p")
    .map((node) => node.textContent.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const items = root
    .querySelectorAll("li")
    .map((node) => node.textContent.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!paragraphs.length) {
    const text = cleanText(html);
    if (text) paragraphs.push(text);
  }
  return { paragraphs, items };
}

function metafieldMap(fields: Metafield[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const field of fields) {
    map.set(`${field.namespace}.${field.key}`, field.value);
    map.set(field.key, field.value);
  }
  return map;
}

function parseJson<T>(value: string | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function labelFromKey(key: string): string {
  const label = key.replace(/^spec[_-]?/i, "").replace(/[_-]+/g, " ").trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : key;
}

function parseSpecifications(fields: Metafield[], map: Map<string, string>): Specification[] {
  const raw = map.get("landing_specs") || map.get("specifications") || map.get("specs");
  const json = parseJson<unknown>(raw, null);
  if (json && !Array.isArray(json) && typeof json === "object") {
    return Object.entries(json as Record<string, unknown>).map(([label, value]) => ({ label, value: String(value) }));
  }
  if (Array.isArray(json)) {
    return json
      .map((item) => {
        if (typeof item === "object" && item) {
          const row = item as Record<string, unknown>;
          return { label: String(row.label || row.name || ""), value: String(row.value || "") };
        }
        return { label: "", value: String(item) };
      })
      .filter((item) => item.label && item.value);
  }
  const lines = raw
    ?.split(/\n|\|/)
    .map((line) => line.split(/\s*[:=]\s*/))
    .filter((parts) => parts.length >= 2)
    .map(([label, ...rest]) => ({ label: label.trim(), value: rest.join(": ").trim() }));
  if (lines?.length) return lines;
  return fields
    .filter((field) => field.namespace === "specs" || field.key.startsWith("spec_"))
    .map((field) => ({ label: labelFromKey(field.key), value: cleanText(field.value) }));
}

function parseBenefits(map: Map<string, string>, images: string[], fallback: Benefit[]): Benefit[] {
  const json = parseJson<Benefit[] | null>(map.get("landing_benefits"), null);
  if (Array.isArray(json) && json.length) {
    return json.slice(0, 6).map((item, index) => ({
      title: String(item.title || ""),
      description: String(item.description || ""),
      bullet: String(item.bullet || ""),
      imageUrl: String(item.imageUrl || images[index + 1] || images[0] || ""),
    }));
  }
  const indexed = [1, 2, 3].map((index) => ({
    title: map.get(`landing_benefit_${index}_title`) || "",
    description: map.get(`landing_benefit_${index}_description`) || "",
    bullet: map.get(`landing_benefit_${index}_bullet`) || "",
    imageUrl: images[index] || images[0] || "",
  }));
  return indexed.some((item) => item.title) ? indexed.filter((item) => item.title) : fallback;
}

function parseTestimonials(map: Map<string, string>): Testimonial[] {
  const value = parseJson<Testimonial[]>(map.get("landing_testimonials"), []);
  return Array.isArray(value)
    ? value.slice(0, 12).map((item) => ({ quote: String(item.quote || ""), name: String(item.name || "") })).filter((item) => item.quote && item.name)
    : [];
}

export async function importShopifyProduct(input: string): Promise<LandingData> {
  const shop = (process.env.SHOPIFY_SHOP || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const token = process.env.SHOPIFY_ACCESS_TOKEN || "";
  if (!shop || !token) throw new Error("Shopify todavía no está configurado en el archivo .env del servidor.");
  const handle = extractProductHandle(input);
  const apiVersion = process.env.SHOPIFY_API_VERSION || "2026-10";
  const response = await fetch(`https://${shop}/admin/api/${apiVersion}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query: PRODUCT_QUERY, variables: { query: `handle:${handle}` } }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Shopify respondió HTTP ${response.status}. Revisa la tienda, el token y sus permisos de lectura.`);
  const payload = (await response.json()) as {
    data?: { shop: { name: string; primaryDomain: { url: string } | null }; products: { nodes: ShopifyProduct[] } };
    errors?: { message: string }[];
  };
  if (payload.errors?.length) throw new Error(`Shopify: ${payload.errors.map((error) => error.message).join(" ")}`.slice(0, 500));
  const product = payload.data?.products.nodes[0];
  if (!product) throw new Error(`No se encontró un producto con el handle “${handle}”.`);
  const fields = product.metafields.nodes;
  const map = metafieldMap(fields);
  const images = product.images.nodes.map((item) => ({ id: item.id, url: item.url, alt: item.altText || product.title }));
  for (const variant of product.variants.nodes) {
    if (variant.image?.url && !images.some((item) => item.url === variant.image?.url)) {
      images.push({ id: `variant-${variant.id}`, url: variant.image.url, alt: `${product.title} — ${variant.title}` });
    }
  }
  const currency = product.priceRangeV2.minVariantPrice.currencyCode || "MXN";
  const variants = product.variants.nodes.map((variant) => ({
    id: variant.id,
    title: variant.title,
    sku: variant.sku || "",
    price: variant.price,
    compareAtPrice: variant.compareAtPrice || "",
    currency,
    available: variant.availableForSale,
    imageUrl: variant.image?.url,
    ...detectVariantColor(variant.title, variant.selectedOptions || []),
  }));
  const shopUrl = payload.data?.shop.primaryDomain?.url || process.env.SHOPIFY_STOREFRONT_URL || `https://${shop}`;
  const productUrl = product.onlineStoreUrl || `${shopUrl.replace(/\/$/, "")}/products/${product.handle}`;
  const { paragraphs, items } = descriptionParts(product.descriptionHtml);
  const fallbackBenefits: Benefit[] = [
    {
      title: `Conoce ${product.title}`,
      description: paragraphs[0] || cleanText(product.descriptionHtml),
      bullet: items[0] || "",
      imageUrl: images[1]?.url || images[0]?.url || "",
    },
    {
      title: `Compra directamente en ${MOREKA_BRAND.name}`,
      description: "Selecciona la variante disponible y completa tu compra de forma segura en la tienda oficial.",
      bullet: items[1] || "Atención y compra en la tienda oficial.",
      imageUrl: images[2]?.url || images[0]?.url || "",
    },
  ];
  const selected = variants.find((variant) => variant.available) || variants[0];
  const model = product.title.match(/\b[A-Z]{1,4}-?\d{2,}[A-Z]?\b/)?.[0];
  const specs = parseSpecifications(fields, map);
  if (product.vendor && !specs.some((item) => item.label.toLowerCase() === "marca")) specs.unshift({ label: "Marca", value: product.vendor });
  if (selected?.sku && !specs.some((item) => item.label.toLowerCase() === "sku")) specs.push({ label: "SKU", value: selected.sku });

  return {
    slug: slugify(map.get("landing_slug") || model || product.handle),
    sourceHandle: product.handle,
    shopUrl,
    productUrl,
    eyebrow: map.get("landing_eyebrow") || product.productType || "Disponible en Moreka",
    heroTitle: map.get("landing_hero_title") || product.title,
    heroAccent: map.get("landing_hero_accent") || "",
    subtitle: map.get("landing_subtitle") || product.tags.slice(0, 3).join(" • "),
    description: map.get("landing_description") || paragraphs[0] || cleanText(product.descriptionHtml),
    price: selected?.price || "",
    compareAtPrice: selected?.compareAtPrice || "",
    currency: selected?.currency || "MXN",
    selectedVariantId: selected?.id || "",
    variants,
    images,
    heroImage: map.get("landing_hero_image") || images[0]?.url || "",
    benefits: parseBenefits(map, images.map((item) => item.url), fallbackBenefits),
    specifications: specs,
    testimonials: parseTestimonials(map),
    contents: map.get("landing_contents") || "",
    ctaLabel: map.get("landing_cta_label") || "Comprar ahora",
    finalHeadline: map.get("landing_final_headline") || `¿Listo para estrenar ${product.title}?`,
    seoTitle: map.get("landing_seo_title") || `${product.title} | ${MOREKA_BRAND.name}`,
    seoDescription: map.get("landing_seo_description") || (paragraphs[0] || cleanText(product.descriptionHtml)).slice(0, 155),
    seoKeywords: map.get("landing_seo_keywords") || product.tags.join(", "),
    brand: { ...MOREKA_BRAND, accent: safeHex(map.get("landing_accent"), MOREKA_BRAND.accent) },
  };
}
