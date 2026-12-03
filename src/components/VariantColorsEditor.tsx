import { RefreshCw } from "lucide-react";
import { Field } from "./EditorField";
import { detectVariantColor, safeHex, UNKNOWN_VARIANT_COLOR, variantColorLabel } from "@contracts/colors";
import type { ProductVariant } from "@contracts/landing";

type Props = {
  variants: ProductVariant[];
  onChange: (variants: ProductVariant[]) => void;
};

export default function VariantColorsEditor({ variants, onChange }: Props) {
  if (!variants.length) return <p className="inline-note">Shopify no devolvió variantes para este producto.</p>;

  function updateVariant(id: string, value: Partial<ProductVariant>) {
    onChange(variants.map((variant) => (variant.id === id ? { ...variant, ...value } : variant)));
  }

  return (
    <div className="variant-color-editor">
      <div className="variant-color-heading">
        <div>
          <h4>Colores que verá el cliente</h4>
          <p>La landing muestra solamente el color, no el resto del nombre de la variante.</p>
        </div>
        <button className="small-button" type="button" onClick={() => onChange(variants.map((variant) => ({ ...variant, ...detectVariantColor(variant.title) })))}>
          <RefreshCw size={15} /> Detectar de nuevo
        </button>
      </div>
      <div className="variant-color-list">
        {variants.map((variant, index) => {
          const unknown = variant.colorSource === "unknown" || !variant.colorName.trim();
          return (
            <article className={`variant-color-row${unknown ? " needs-color" : ""}`} key={variant.id}>
              <div className="variant-color-status">
                <span className="variant-editor-dot" style={{ background: safeHex(variant.colorHex, UNKNOWN_VARIANT_COLOR) }} aria-hidden="true">{unknown ? "?" : ""}</span>
                <div>
                  <strong>{index + 1}. {variantColorLabel(variant)}</strong>
                  <span>Variante Shopify: {variant.title}</span>
                </div>
                <span className={`detection-badge ${variant.colorSource}`}>{variant.colorSource === "auto" ? "Automático" : variant.colorSource === "manual" ? "Manual" : "Revisar"}</span>
              </div>
              {unknown ? <p className="variant-warning">No se identificó este color. Escribe su nombre y selecciona el tono manualmente.</p> : null}
              <div className="variant-color-fields">
                <Field
                  label="Nombre del color"
                  value={variant.colorName}
                  placeholder="Ej. Azul marino"
                  onChange={(colorName) => updateVariant(variant.id, { colorName, colorSource: "manual" })}
                />
                <Field
                  label="Tono del color"
                  value={safeHex(variant.colorHex, UNKNOWN_VARIANT_COLOR)}
                  type="color"
                  hint={safeHex(variant.colorHex, UNKNOWN_VARIANT_COLOR).toUpperCase()}
                  onChange={(colorHex) => updateVariant(variant.id, { colorHex, colorSource: "manual" })}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
