export type ProductImage = {
  id: string;
  url: string;
  alt: string;
};

export type ProductVariant = {
  id: string;
  title: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  currency: string;
  available: boolean;
  imageUrl?: string;
  colorName: string;
  colorHex: string;
  colorSource: "auto" | "manual" | "unknown";
};

export type Benefit = {
  title: string;
  description: string;
  bullet: string;
  imageUrl: string;
};

export type Specification = {
  label: string;
  value: string;
};

export type Testimonial = {
  quote: string;
  name: string;
};

export type BrandConfig = {
  name: string;
  logoBlue: string;
  logoWhite: string;
  accent: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  mapUrl: string;
  footerText: string;
};

export type LandingData = {
  slug: string;
  sourceHandle: string;
  shopUrl: string;
  productUrl: string;
  eyebrow: string;
  heroTitle: string;
  heroAccent: string;
  subtitle: string;
  description: string;
  price: string;
  compareAtPrice: string;
  currency: string;
  selectedVariantId: string;
  variants: ProductVariant[];
  images: ProductImage[];
  heroImage: string;
  benefits: Benefit[];
  specifications: Specification[];
  testimonials: Testimonial[];
  contents: string;
  ctaLabel: string;
  finalHeadline: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  brand: BrandConfig;
};

export type StudioStatus = {
  shopifyConfigured: boolean;
  githubConfigured: boolean;
  accessKeyRequired: boolean;
  shop: string;
  githubOwner: string;
  githubBranch: string;
};

export type PublishSettings = {
  owner: string;
  repo: string;
  branch: string;
  customDomain: string;
};

export type PublishResult = {
  repoUrl: string;
  filesUrl: string;
  pagesSettingsUrl: string;
  landingUrl: string;
  filesWritten: number;
  repositoryCreated: boolean;
  pagesEnabled: boolean;
  customDomain: string;
  dnsTarget: string;
};

export function suggestedRepositoryName(slug: string): string {
  return `moreka-${slug || "producto"}`;
}

export const MOREKA_BRAND: BrandConfig = {
  name: "Moreka Shop",
  logoBlue: "/brand/moreka-azul.png",
  logoWhite: "/brand/moreka-blanco.png",
  accent: "#ff6a0a",
  whatsapp: "525626162867",
  email: "sales@morekashop.com",
  address: "Av. Ramón Corona 196, Centro, 44100 Guadalajara, Jal. México",
  hours: "Lunes a Viernes: 10:30 a 19:30 hrs\nSábados: 10:30 a 17:30 hrs",
  mapUrl:
    "https://maps.google.com/maps?q=Av.%20Ram%C3%B3n%20Corona%20196,%20Centro,%2044100%20Guadalajara,%20Jal.%20M%C3%A9xico&t=&z=16&ie=UTF8&iwloc=&output=embed",
  footerText: "© 2026 Moreka Shop. Todos los derechos reservados.",
};

export const DEMO_LANDING: LandingData = {
  slug: "k109",
  sourceHandle: "power-bank-magnetico-moreka-k109-10000mah-con-carga-rapida-inalambrica-15w-y-pd-20w",
  shopUrl: "https://www.morekashop.com",
  productUrl:
    "https://www.morekashop.com/en/products/power-bank-magnetico-moreka-k109-10000mah-con-carga-rapida-inalambrica-15w-y-pd-20w?variant=50714818150647",
  eyebrow: "Batería Portátil Premium",
  heroTitle: "Power Bank Magnético",
  heroAccent: "Moreka K109",
  subtitle: "Batería externa 10000mAh • Carga Rápida Inalámbrica 15W • PD 20W",
  description:
    "Libertad y energía portátil para tu celular. Compra el cargador inalámbrico magnético ideal que se adhiere perfectamente a tu dispositivo y evita quedarte sin batería en el peor momento.",
  price: "",
  compareAtPrice: "",
  currency: "MXN",
  selectedVariantId: "50714818150647",
  variants: [
    {
      id: "50714818150647",
      title: "Naranja",
      sku: "K109-NARANJA",
      price: "",
      compareAtPrice: "",
      currency: "MXN",
      available: true,
      colorName: "Naranja",
      colorHex: "#f97316",
      colorSource: "auto",
    },
  ],
  images: [
    { id: "demo-hero", url: "/demo/k109-hero.webp", alt: "Power Bank Magnético Moreka K109 cargando iPhone" },
    { id: "demo-detalle", url: "/demo/k109-detalle.webp", alt: "Acople magnético perfecto del power bank" },
    { id: "demo-estilo", url: "/demo/k109-estilo.webp", alt: "Diseño portátil del Moreka K109" },
  ],
  heroImage: "/demo/k109-hero.webp",
  benefits: [
    {
      title: "Carga inalámbrica magnética de precisión",
      description:
        "El sistema magnético se alinea perfectamente con dispositivos compatibles. Libérate de cables molestos al comprar este cargador portátil, ideal para usar tu teléfono mientras recargas la batería.",
      bullet: "Hasta 15W de potencia inalámbrica.",
      imageUrl: "/demo/k109-detalle.webp",
    },
    {
      title: "Capacidad real de 10000mAh en un diseño súper compacto",
      description:
        "El power bank Moreka K109 ofrece energía suficiente para recargar tu celular múltiples veces. Con protección inteligente integrada y puerto PD 20W, es el accesorio imprescindible para viajes o trabajo.",
      bullet: "Dimensiones ultracompactas (99 x 64 x 18 mm) y ligero (190g).",
      imageUrl: "/demo/k109-estilo.webp",
    },
  ],
  specifications: [
    { label: "Modelo", value: "K109" },
    { label: "Capacidad", value: "10000mAh / 38.5Wh / 3.85V" },
    { label: "Entrada Tipo-C", value: "DC5V-3A / 9V-2A (18W máximo)" },
    { label: "Salida Tipo-C", value: "DC5V-3A / 9V-2.22A / 12V-1.67A (20W máximo)" },
    { label: "Salida Inalámbrica", value: "5W / 7.5W / 10W / 15W" },
    { label: "Dimensiones y Peso", value: "99 x 64 x 18 mm | 190 gramos" },
    { label: "Seguridad", value: "Triple bloqueo: sobrecarga, descarga excesiva y protección estática" },
  ],
  testimonials: [
    {
      quote:
        "Excelente batería, la carga magnética es súper rápida y se adhiere perfecto a mi celular, no estorba nada al usarlo.",
      name: "Carlos Rivera",
    },
    {
      quote: "Muy práctica y no pesa nada. Me ha salvado la vida en los viajes de trabajo largos. La recomiendo 100%.",
      name: "Laura Mendoza",
    },
    {
      quote:
        "El mejor power bank de 10000mAh que he comprado. La calidad de los materiales es top y carga mi celular completo más de 2 veces.",
      name: "Diego Torres",
    },
  ],
  contents: "Power Bank Moreka K109, Cable de carga, Manual de instrucciones y Empaque original.",
  ctaLabel: "Adquirir en Oferta",
  finalHeadline: "¿Listo para dejar atrás la batería baja?",
  seoTitle: "Power Bank Magnético Moreka K109 | Comprar Batería Portátil 10000mAh",
  seoDescription:
    "Compra el Power Bank Magnético Moreka K109 de 10000mAh. Batería portátil con carga rápida inalámbrica 15W y PD 20W. Compatible con tecnología tipo MagSafe. Envío rápido.",
  seoKeywords:
    "power bank magnetico, bateria portatil 10000mah, cargador inalambrico, power bank carga rapida, moreka k109",
  brand: MOREKA_BRAND,
};

export function numericVariantId(id: string): string {
  return id.includes("/") ? id.split("/").pop() || id : id;
}

export function getSelectedVariant(data: LandingData): ProductVariant | undefined {
  return data.variants.find((variant) => variant.id === data.selectedVariantId) || data.variants[0];
}

export function getPurchaseUrl(data: LandingData, variantId = data.selectedVariantId): string {
  const base = data.productUrl.split("?")[0];
  const id = numericVariantId(variantId);
  return id ? `${base}?variant=${encodeURIComponent(id)}` : base;
}

export function formatPrice(amount: string, currency: string): string {
  if (!amount || Number.isNaN(Number(amount))) return "";
  try {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: currency || "MXN",
      maximumFractionDigits: 2,
    }).format(Number(amount));
  } catch {
    return `$${amount} ${currency}`;
  }
}
