import type { ProductVariant } from "./landing";

export type VariantColorSource = "auto" | "manual" | "unknown";
export type VariantOption = { name: string; value: string };

export const UNKNOWN_VARIANT_COLOR = "#d1d5db";

export const BRAND_COLOR_PRESETS = [
  { name: "Naranja Moreka", value: "#ff6a0a" },
  { name: "Azul", value: "#2563eb" },
  { name: "Verde", value: "#16a34a" },
  { name: "Turquesa", value: "#0d9488" },
  { name: "Morado", value: "#7c3aed" },
  { name: "Rosa", value: "#db2777" },
  { name: "Rojo", value: "#dc2626" },
  { name: "Grafito", value: "#27272a" },
];

const VARIANT_COLORS: Record<string, string> = {
  "azul marino": "#172554",
  "azul cielo": "#38bdf8",
  "azul claro": "#7dd3fc",
  "azul oscuro": "#1e3a8a",
  "gris oscuro": "#4b5563",
  "gris claro": "#d1d5db",
  "negro mate": "#18181b",
  "blanco perla": "#f8fafc",
  "verde menta": "#86efac",
  "verde oscuro": "#166534",
  "verde lima": "#84cc16",
  "rosa claro": "#f9a8d4",
  "rojo oscuro": "#991b1b",
  amarillo: "#facc15",
  ambar: "#f59e0b",
  azul: "#2563eb",
  beige: "#d6c7a1",
  blanco: "#ffffff",
  cafe: "#92400e",
  celeste: "#38bdf8",
  dorado: "#d4a017",
  gris: "#9ca3af",
  lavanda: "#c4b5fd",
  lila: "#c084fc",
  magenta: "#d946ef",
  morado: "#8b5cf6",
  naranja: "#f97316",
  negro: "#18181b",
  oro: "#d4a017",
  plata: "#c0c7d1",
  plateado: "#c0c7d1",
  rojo: "#dc2626",
  rosa: "#ec4899",
  rosado: "#ec4899",
  turquesa: "#14b8a6",
  verde: "#22c55e",
  violeta: "#8b5cf6",
  black: "#18181b",
  blue: "#2563eb",
  brown: "#92400e",
  gold: "#d4a017",
  gray: "#9ca3af",
  grey: "#9ca3af",
  green: "#22c55e",
  navy: "#172554",
  orange: "#f97316",
  pink: "#ec4899",
  purple: "#8b5cf6",
  red: "#dc2626",
  silver: "#c0c7d1",
  white: "#ffffff",
  yellow: "#facc15",
};

function normalizedText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function safeHex(value: string | undefined, fallback = "#ff6a0a"): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

function rgb(hex: string): [number, number, number] {
  const value = safeHex(hex).slice(1);
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16)) as [number, number, number];
}

function mix(from: string, to: string, amount: number): string {
  const a = rgb(from);
  const b = rgb(to);
  return `#${a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const channels = rgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function contrastingText(background: string): string {
  return luminance(background) > 0.42 ? "#17191f" : "#ffffff";
}

export function landingPalette(accentValue: string) {
  const accent = safeHex(accentValue);
  const finalBackground = mix(accent, "#17191f", 0.25);
  return {
    accent,
    accentText: contrastingText(accent),
    accentStrong: mix(accent, "#17191f", 0.38),
    soft: mix(accent, "#ffffff", 0.91),
    softText: mix(accent, "#17191f", 0.66),
    finalBackground,
    finalText: contrastingText(finalBackground),
  };
}

function knownColor(value: string): { name: string; hex: string } | null {
  const normalized = normalizedText(value);
  if (!normalized) return null;
  if (VARIANT_COLORS[normalized]) {
    return { name: value.trim(), hex: VARIANT_COLORS[normalized] };
  }
  const entries = Object.entries(VARIANT_COLORS).sort((a, b) => b[0].length - a[0].length);
  for (const [name, hex] of entries) {
    if (new RegExp(`(?:^|[^a-z0-9])${name.replace(/ /g, "\\s+")}(?:$|[^a-z0-9])`).test(normalized)) {
      return { name: name.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()), hex };
    }
  }
  return null;
}

export function detectVariantColor(title: string, options: VariantOption[] = []): Pick<ProductVariant, "colorName" | "colorHex" | "colorSource"> {
  const colorOption = options.find((option) => /^(color|colour|color del producto)$/i.test(normalizedText(option.name)));
  const candidate = colorOption?.value || title;
  const detected = knownColor(candidate) || (colorOption ? null : knownColor(title.split("/")[0]));
  if (detected) return { colorName: detected.name, colorHex: detected.hex, colorSource: "auto" };
  return { colorName: colorOption?.value.trim() || "", colorHex: UNKNOWN_VARIANT_COLOR, colorSource: "unknown" };
}

export function normalizeVariant(variant: Partial<ProductVariant> & Pick<ProductVariant, "id" | "title">): ProductVariant {
  const detected = detectVariantColor(variant.title);
  const source = variant.colorSource || detected.colorSource;
  return {
    id: variant.id,
    title: variant.title,
    sku: variant.sku || "",
    price: variant.price || "",
    compareAtPrice: variant.compareAtPrice || "",
    currency: variant.currency || "MXN",
    available: variant.available !== false,
    imageUrl: variant.imageUrl,
    colorName: variant.colorName ?? detected.colorName,
    colorHex: safeHex(variant.colorHex, detected.colorHex),
    colorSource: source,
  };
}

export function variantColorLabel(variant: Pick<ProductVariant, "colorName" | "colorSource">): string {
  return variant.colorSource === "unknown" || !variant.colorName.trim() ? "No identificado" : variant.colorName;
}
