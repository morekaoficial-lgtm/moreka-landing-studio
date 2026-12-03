import {
  formatPrice,
  getPurchaseUrl,
  getSelectedVariant,
  numericVariantId,
  type LandingData,
} from "./landing";
import { LANDING_CSS } from "./landing-css";
import { landingPalette, safeHex, UNKNOWN_VARIANT_COLOR, variantColorLabel } from "./colors";

export type RenderMode = "preview" | "export";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function assetFileName(url: string): string {
  if (url.startsWith("/brand/") || url.startsWith("/demo/")) {
    return url.split("/").pop() || "image.webp";
  }
  let extension = "jpg";
  try {
    extension = new URL(url).pathname.match(/\.(jpe?g|png|webp|gif)$/i)?.[1].toLowerCase() || "jpg";
  } catch {
    extension = "jpg";
  }
  return `product-${hashString(url)}.${extension}`;
}

export function renderedAsset(url: string, mode: RenderMode): string {
  if (mode === "preview" || !url) return url;
  return `assets/${assetFileName(url)}`;
}

function multiline(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br>");
}

function safeJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
}

function image(url: string, alt: string, mode: RenderMode, className = "", eager = false): string {
  if (!url) return "";
  return `<img src="${escapeHtml(renderedAsset(url, mode))}" alt="${escapeHtml(alt)}"${className ? ` class="${className}"` : ""} loading="${eager ? "eager" : "lazy"}" decoding="async">`;
}

function variantScript(data: LandingData, mode: RenderMode): string {
  const variants = data.variants.map((variant) => ({
    id: numericVariantId(variant.id),
    price: formatPrice(variant.price, variant.currency || data.currency),
    compare: formatPrice(variant.compareAtPrice, variant.currency || data.currency),
    available: variant.available,
    url: getPurchaseUrl(data, variant.id),
    image: variant.imageUrl ? renderedAsset(variant.imageUrl, mode) : "",
  }));
  return `
const variants=${safeJson(variants)};
const hero=document.getElementById('hero-image');
const alt=hero?.getAttribute('alt')||'';
document.querySelectorAll('[data-image]').forEach((button)=>button.addEventListener('click',()=>{
  if(!hero)return;
  hero.src=button.getAttribute('data-image');
  hero.alt=button.getAttribute('data-alt')||alt;
  document.querySelectorAll('[data-image]').forEach((item)=>item.classList.remove('active'));
  button.classList.add('active');
}));
function updateVariant(id){
  const variant=variants.find((item)=>item.id===id);if(!variant)return;
  document.querySelectorAll('[data-variant]').forEach((button)=>{
    const selected=button.getAttribute('data-variant')===id;
    button.classList.toggle('selected',selected);
    button.setAttribute('aria-pressed',selected?'true':'false');
  });
  document.querySelectorAll('[data-purchase]').forEach((link)=>link.setAttribute('href',variant.url));
  document.querySelectorAll('[data-price]').forEach((node)=>{node.textContent=variant.price;node.hidden=!variant.price});
  document.querySelectorAll('[data-compare]').forEach((node)=>{node.textContent=variant.compare;node.hidden=!variant.compare});
  document.querySelectorAll('[data-purchase]').forEach((link)=>{link.setAttribute('aria-disabled',variant.available?'false':'true')});
  if(hero&&variant.image)hero.src=variant.image;
}
document.querySelectorAll('[data-variant]').forEach((button)=>button.addEventListener('click',()=>updateVariant(button.getAttribute('data-variant'))));
document.querySelectorAll('a[href^="#"]').forEach((link)=>link.addEventListener('click',(event)=>{
  const hash=link.getAttribute('href')||'';
  if(hash.length<2)return;
  const target=document.getElementById(hash.slice(1));
  if(!target)return;
  event.preventDefault();
  target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}));
`;
}

export function renderLanding(data: LandingData, mode: RenderMode = "preview"): string {
  const selected = getSelectedVariant(data);
  const palette = landingPalette(data.brand.accent);
  const price = formatPrice(data.price || selected?.price || "", data.currency || selected?.currency || "MXN");
  const compare = formatPrice(data.compareAtPrice || selected?.compareAtPrice || "", data.currency || selected?.currency || "MXN");
  const purchaseUrl = getPurchaseUrl(data);
  const productName = `${data.heroTitle} ${data.heroAccent}`.trim();
  const thumbs = data.images
    .map(
      (item, index) => `<button type="button" class="thumb${item.url === data.heroImage ? " active" : ""}" data-image="${escapeHtml(renderedAsset(item.url, mode))}" data-alt="${escapeHtml(item.alt)}" aria-label="Ver imagen ${index + 1}: ${escapeHtml(item.alt)}">${image(item.url, "", mode)}</button>`,
    )
    .join("");
  const benefits = data.benefits
    .filter((benefit) => benefit.title.trim())
    .map(
      (benefit, index) => `<article class="benefit${index % 2 ? " reverse" : ""}">
        <div class="benefit-image">${image(benefit.imageUrl || data.heroImage, benefit.title, mode)}</div>
        <div><h3>${escapeHtml(benefit.title)}</h3><p>${multiline(benefit.description)}</p>${benefit.bullet ? `<p class="benefit-bullet">${escapeHtml(benefit.bullet)}</p>` : ""}</div>
      </article>`,
    )
    .join("");
  const reviews = data.testimonials
    .filter((review) => review.quote.trim() && review.name.trim())
    .map(
      (review) => `<article class="review"><div class="stars" aria-label="5 de 5 estrellas">★★★★★</div><blockquote>“${escapeHtml(review.quote)}”</blockquote><div class="review-author"><span class="avatar" aria-hidden="true">${escapeHtml(review.name.charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(review.name)}</strong><span class="verified">Reseña de cliente</span></div></div></article>`,
    )
    .join("");
  const specs = data.specifications
    .filter((spec) => spec.label.trim() && spec.value.trim())
    .map((spec) => `<div class="spec"><dt>${escapeHtml(spec.label)}</dt><dd>${multiline(spec.value)}</dd></div>`)
    .join("");
  const variants = data.variants.filter((variant) => variant.title && variant.title !== "Default Title");
  const variantChoices = variants
    .map((variant) => {
      const isSelected = variant.id === selected?.id;
      const isUnknown = variant.colorSource === "unknown" || !variant.colorName.trim();
      const label = variantColorLabel(variant);
      return `<button type="button" class="variant-chip${isSelected ? " selected" : ""}${isUnknown ? " unknown" : ""}" data-variant="${escapeHtml(numericVariantId(variant.id))}" aria-pressed="${isSelected ? "true" : "false"}" aria-label="Color ${escapeHtml(label)}${variant.available ? "" : ", agotado"}"><span class="variant-dot" style="--variant-color:${safeHex(variant.colorHex, UNKNOWN_VARIANT_COLOR)}" aria-hidden="true">${isUnknown ? "?" : ""}</span><span>${escapeHtml(label)}</span>${variant.available ? "" : "<small>Agotado</small>"}</button>`;
    })
    .join("");
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: productName,
    image: data.images.filter((item) => item.url.startsWith("http")).map((item) => item.url),
    description: data.seoDescription || data.description,
    sku: selected?.sku || undefined,
    brand: { "@type": "Brand", name: data.brand.name },
    offers: selected?.price
      ? {
          "@type": "Offer",
          url: purchaseUrl,
          priceCurrency: selected.currency || data.currency,
          price: selected.price,
          availability: selected.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        }
      : undefined,
  };
  const ogImage = data.heroImage.startsWith("http") ? `<meta property="og:image" content="${escapeHtml(data.heroImage)}">` : "";

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(data.seoTitle || productName)}</title><meta name="description" content="${escapeHtml(data.seoDescription || data.description)}"><meta name="keywords" content="${escapeHtml(data.seoKeywords)}">
<meta property="og:type" content="product"><meta property="og:title" content="${escapeHtml(data.seoTitle || productName)}"><meta property="og:description" content="${escapeHtml(data.seoDescription || data.description)}">${ogImage}
<link rel="icon" type="image/x-icon" href="${mode === "export" ? "favicon.ico" : "/favicon.ico"}">
<link rel="alternate icon" type="image/png" href="${mode === "export" ? "assets/favicon.png" : "/icon-192.png"}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${LANDING_CSS}:root{--accent:${palette.accent};--accent-text:${palette.accentText};--accent-strong:${palette.accentStrong};--soft:${palette.soft};--soft-text:${palette.softText};--final-bg:${palette.finalBackground};--final-text:${palette.finalText}}</style><script type="application/ld+json">${safeJson(schema)}</script></head>
<body><a class="skip" href="#contenido">Saltar al contenido</a>
<nav class="nav" aria-label="Navegación principal"><div class="container nav-inner"><a href="#contenido" aria-label="${escapeHtml(data.brand.name)}, inicio">${image(data.brand.logoBlue, `${data.brand.name} oficial`, mode, "brand-logo", true)}</a><div class="nav-actions">${price ? `<span class="nav-price" data-price>${escapeHtml(price)}</span>` : ""}<a class="button button-primary" data-purchase href="${escapeHtml(purchaseUrl)}" target="_blank" rel="noopener noreferrer">Comprar ahora</a></div></div></nav>
<main id="contenido"><section class="hero"><div class="container hero-grid"><div class="hero-copy">
${data.eyebrow ? `<span class="eyebrow"><svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M11.3 1.05A1 1 0 0112 2v5h4a1 1 0 01.82 1.57l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.57l7-10a1 1 0 011.12-.38z"/></svg>${escapeHtml(data.eyebrow)}</span>` : ""}
<h1>${escapeHtml(data.heroTitle)}${data.heroAccent ? ` <span class="accent">${escapeHtml(data.heroAccent)}</span>` : ""}</h1>
${data.subtitle ? `<p class="subtitle">${escapeHtml(data.subtitle)}</p>` : ""}<p class="description">${multiline(data.description)}</p>
${price || compare ? `<div class="price-row"><strong class="price" data-price${price ? "" : " hidden"}>${escapeHtml(price)}</strong><span class="compare" data-compare${compare ? "" : " hidden"}>${escapeHtml(compare)}</span></div>` : ""}
${variants.length ? `<div class="variant-wrap"><span class="variant-label" id="variant-label">Color</span><div class="variant-options" role="group" aria-labelledby="variant-label">${variantChoices}</div></div>` : ""}
<div class="hero-actions"><a class="button button-primary" data-purchase href="${escapeHtml(purchaseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(data.ctaLabel || "Comprar ahora")}</a><a class="button button-secondary" href="#especificaciones">Ver características</a></div>
</div><div class="gallery"><div class="main-image-wrap">${data.heroImage ? image(data.heroImage, data.images.find((item) => item.url === data.heroImage)?.alt || productName, mode, "main-image", true).replace("<img ", '<img id="hero-image" ') : '<div class="empty-images">Agrega una imagen del producto</div>'}</div>${thumbs ? `<div class="thumbs" aria-label="Galería del producto">${thumbs}</div>` : ""}</div></div></section>
${benefits ? `<section class="section section-soft"><div class="container"><div class="section-heading"><p class="section-kicker">Diseñado para tu día a día</p><h2>Descubre todo lo que puedes hacer</h2></div>${benefits}</div></section>` : ""}
${reviews ? `<section class="section" id="opiniones"><div class="container"><div class="section-heading reviews-head"><div><p class="section-kicker">Experiencias reales</p><h2>Lo que opinan nuestros clientes</h2></div><p>Opiniones sobre ${escapeHtml(productName)}</p></div><div class="review-grid">${reviews}</div></div></section>` : ""}
<section class="section section-soft" id="especificaciones"><div class="container"><div class="section-heading"><p class="section-kicker">Detalles del producto</p><h2>Especificaciones técnicas</h2></div>${specs ? `<dl class="specs">${specs}</dl>` : '<p class="description">Agrega las especificaciones del producto en el editor.</p>'}${data.contents ? `<p class="contents"><strong>Contenido del producto:</strong> ${escapeHtml(data.contents)}</p>` : ""}</div></section>
<section class="section" id="contacto"><div class="container"><div class="section-heading"><p class="section-kicker">Visítanos y contáctanos</p><h2>Estamos listos para atenderte</h2></div><div class="contact-grid"><div class="contact-info"><h3>Información de la tienda</h3>
<div class="contact-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1116 0z"/><circle cx="12" cy="10" r="2.5"/></svg><div><strong>Ubicación</strong><p>${multiline(data.brand.address)}</p></div></div>
<div class="contact-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><div><strong>Horario de atención</strong><p>${multiline(data.brand.hours)}</p></div></div>
<div class="contact-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M4 7l8 6 8-6"/></svg><div><strong>Correo</strong><p><a href="mailto:${escapeHtml(data.brand.email)}">${escapeHtml(data.brand.email)}</a></p></div></div>
</div><iframe class="map" src="${escapeHtml(data.brand.mapUrl)}" title="Ubicación de ${escapeHtml(data.brand.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></div></section>
<section class="final"><div class="container"><h2>${escapeHtml(data.finalHeadline || `¿Listo para conocer ${productName}?`)}</h2><p>Adquiere ${escapeHtml(productName)} en la tienda oficial de ${escapeHtml(data.brand.name)}.</p><a class="button" data-purchase href="${escapeHtml(purchaseUrl)}" target="_blank" rel="noopener noreferrer">Comprar ahora</a></div></section></main>
<footer class="footer">${image(data.brand.logoWhite, data.brand.name, mode)}<p>${escapeHtml(data.brand.footerText)}</p></footer>
<a class="wa" href="https://wa.me/${escapeHtml(data.brand.whatsapp.replace(/\D/g, ""))}" target="_blank" rel="noopener noreferrer" aria-label="Contactar a ${escapeHtml(data.brand.name)} por WhatsApp"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18a8 8 0 01-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1112 20zm4.4-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 01-3.3-2.9c-.1-.2 0-.3.1-.4l.7-.8c.2-.2.2-.4.1-.6l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 .9-1 2.1s.9 2.4 1 2.6c.1.2 1.7 2.7 4.2 3.7 2.5 1 2.5.7 3 .6.5 0 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.2 0-.2-.2-.3-.5-.4z"/></svg></a>
<script>${variantScript(data, mode)}</script></body></html>`;
}
