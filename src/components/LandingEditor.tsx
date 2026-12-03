import { CheckCircle2, Download, ExternalLink, Github, Globe, Image as ImageIcon, Plus, Store, Trash2 } from "lucide-react";
import { Field, PanelHeading } from "./EditorField";
import VariantColorsEditor from "./VariantColorsEditor";
import { BRAND_COLOR_PRESETS, variantColorLabel } from "@contracts/colors";
import {
  formatPrice,
  MOREKA_BRAND,
  suggestedRepositoryName,
  type LandingData,
  type PublishResult,
  type PublishSettings,
  type StudioStatus,
} from "@contracts/landing";

export type EditorTab = "import" | "content" | "specs" | "brand" | "publish";

type Props = {
  data: LandingData;
  setData: (data: LandingData) => void;
  activeTab: EditorTab;
  status: StudioStatus | null;
  settings: PublishSettings;
  setSettings: (settings: PublishSettings) => void;
  onExport: () => void;
  onPublish: () => void;
  exporting: boolean;
  publishing: boolean;
  result: PublishResult | null;
};

export default function LandingEditor({
  data,
  setData,
  activeTab,
  status,
  settings,
  setSettings,
  onExport,
  onPublish,
  exporting,
  publishing,
  result,
}: Props) {
  const patch = (value: Partial<LandingData>) => setData({ ...data, ...value });
  const patchBrand = (value: Partial<LandingData["brand"]>) => setData({ ...data, brand: { ...data.brand, ...value } });
  const selectedVariant = data.variants.find((variant) => variant.id === data.selectedVariantId) || data.variants[0];
  const currentPrice = formatPrice(data.price || selectedVariant?.price || "", data.currency || "MXN");

  if (activeTab === "content") {
    return (
      <div className="editor-body">
        <PanelHeading title="Contenido de la landing" description="Edita el producto sin modificar los datos originales de Shopify." />
        <section className="form-section">
          <h3>Variante y compra</h3>
          {data.variants.length ? (
            <label className="field">
              <span className="field-label">Variante principal</span>
              <select
                value={data.selectedVariantId}
                onChange={(event) => {
                  const variant = data.variants.find((item) => item.id === event.target.value);
                  if (!variant) return;
                  patch({
                    selectedVariantId: variant.id,
                    price: variant.price,
                    compareAtPrice: variant.compareAtPrice,
                    currency: variant.currency,
                  });
                }}
              >
                {data.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variantColorLabel(variant)} — {variant.title} {variant.available ? "" : "— Agotado"}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <VariantColorsEditor variants={data.variants} onChange={(variants) => patch({ variants })} />
          <div className="price-summary">
            <span>Precio que se mostrará</span>
            <strong>{currentPrice || "No mostrar precio"}</strong>
          </div>
          <Field label="Texto del botón principal" value={data.ctaLabel} onChange={(ctaLabel) => patch({ ctaLabel })} />
          <Field label="URL de compra" value={data.productUrl} onChange={(productUrl) => patch({ productUrl })} type="url" />
        </section>

        <section className="form-section">
          <h3>Portada</h3>
          <Field label="Etiqueta superior" value={data.eyebrow} onChange={(eyebrow) => patch({ eyebrow })} />
          <div className="two-columns">
            <Field label="Título" value={data.heroTitle} onChange={(heroTitle) => patch({ heroTitle })} />
            <Field label="Texto destacado" value={data.heroAccent} onChange={(heroAccent) => patch({ heroAccent })} />
          </div>
          <Field label="Resumen de características" value={data.subtitle} onChange={(subtitle) => patch({ subtitle })} multiline />
          <Field label="Descripción principal" value={data.description} onChange={(description) => patch({ description })} multiline />
          <Field label="Titular del cierre" value={data.finalHeadline} onChange={(finalHeadline) => patch({ finalHeadline })} />
        </section>

        <section className="form-section">
          <h3>Galería del producto</h3>
          <p className="section-help">Elige la imagen principal y ajusta los textos alternativos para accesibilidad y SEO.</p>
          <div className="image-list">
            {data.images.map((item, index) => (
              <div className={`image-editor${data.heroImage === item.url ? " selected" : ""}`} key={item.id}>
                <img src={item.url} alt="" />
                <div>
                  <span className="image-number">Imagen {index + 1}</span>
                  <Field
                    label="Texto alternativo"
                    value={item.alt}
                    onChange={(alt) => patch({ images: data.images.map((image) => (image.id === item.id ? { ...image, alt } : image)) })}
                  />
                  <button
                    className="text-button"
                    type="button"
                    disabled={data.heroImage === item.url}
                    onClick={() => patch({ heroImage: item.url })}
                  >
                    <ImageIcon size={16} /> {data.heroImage === item.url ? "Imagen principal" : "Usar como principal"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="form-section">
          <PanelHeading
            title="Beneficios"
            description="Hasta seis bloques con imagen, explicación y dato destacado."
            action={
              <button
                className="small-button"
                type="button"
                disabled={data.benefits.length >= 6}
                onClick={() =>
                  patch({
                    benefits: [...data.benefits, { title: "Nuevo beneficio", description: "", bullet: "", imageUrl: data.heroImage }],
                  })
                }
              >
                <Plus size={16} /> Añadir
              </button>
            }
          />
          {data.benefits.map((benefit, index) => (
            <details className="edit-disclosure" key={index} open={index === 0}>
              <summary>{benefit.title || `Beneficio ${index + 1}`}</summary>
              <div className="disclosure-content">
                <Field
                  label="Título del beneficio"
                  value={benefit.title}
                  onChange={(title) => patch({ benefits: data.benefits.map((item, i) => (i === index ? { ...item, title } : item)) })}
                />
                <Field
                  label="Descripción"
                  value={benefit.description}
                  multiline
                  onChange={(description) => patch({ benefits: data.benefits.map((item, i) => (i === index ? { ...item, description } : item)) })}
                />
                <Field
                  label="Dato destacado"
                  value={benefit.bullet}
                  onChange={(bullet) => patch({ benefits: data.benefits.map((item, i) => (i === index ? { ...item, bullet } : item)) })}
                />
                <label className="field">
                  <span className="field-label">Imagen</span>
                  <select
                    value={benefit.imageUrl}
                    onChange={(event) => patch({ benefits: data.benefits.map((item, i) => (i === index ? { ...item, imageUrl: event.target.value } : item)) })}
                  >
                    {data.images.map((image, imageIndex) => (
                      <option key={image.id} value={image.url}>Imagen {imageIndex + 1}</option>
                    ))}
                  </select>
                </label>
                <button className="danger-button" type="button" onClick={() => patch({ benefits: data.benefits.filter((_, i) => i !== index) })}>
                  <Trash2 size={16} /> Eliminar beneficio
                </button>
              </div>
            </details>
          ))}
        </section>

        <section className="form-section">
          <PanelHeading
            title="Reseñas"
            description="Agrega únicamente opiniones reales. Si no hay reseñas, esta sección no se publica."
            action={
              <button
                className="small-button"
                type="button"
                disabled={data.testimonials.length >= 12}
                onClick={() => patch({ testimonials: [...data.testimonials, { quote: "", name: "" }] })}
              >
                <Plus size={16} /> Añadir
              </button>
            }
          />
          {data.testimonials.length === 0 ? <p className="inline-note">No hay reseñas. La landing se generará sin esta sección.</p> : null}
          {data.testimonials.map((review, index) => (
            <div className="review-editor" key={index}>
              <Field
                label={`Reseña ${index + 1}`}
                value={review.quote}
                multiline
                onChange={(quote) => patch({ testimonials: data.testimonials.map((item, i) => (i === index ? { ...item, quote } : item)) })}
              />
              <div className="inline-field">
                <Field
                  label="Nombre del cliente"
                  value={review.name}
                  onChange={(name) => patch({ testimonials: data.testimonials.map((item, i) => (i === index ? { ...item, name } : item)) })}
                />
                <button className="icon-button danger" type="button" aria-label={`Eliminar reseña ${index + 1}`} onClick={() => patch({ testimonials: data.testimonials.filter((_, i) => i !== index) })}>
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="form-section">
          <h3>SEO y contenido del empaque</h3>
          <Field label="Contenido del producto" value={data.contents} onChange={(contents) => patch({ contents })} multiline />
          <Field label="Título SEO" value={data.seoTitle} onChange={(seoTitle) => patch({ seoTitle })} hint={`${data.seoTitle.length} caracteres`} />
          <Field label="Descripción SEO" value={data.seoDescription} onChange={(seoDescription) => patch({ seoDescription })} multiline hint={`${data.seoDescription.length} caracteres`} />
          <Field label="Palabras clave" value={data.seoKeywords} onChange={(seoKeywords) => patch({ seoKeywords })} multiline />
        </section>
      </div>
    );
  }

  if (activeTab === "specs") {
    return (
      <div className="editor-body">
        <PanelHeading
          title="Especificaciones técnicas"
          description="Se importan desde los metacampos de Shopify y puedes corregirlas antes de publicar."
          action={
            <button className="small-button" type="button" onClick={() => patch({ specifications: [...data.specifications, { label: "", value: "" }] })}>
              <Plus size={16} /> Añadir fila
            </button>
          }
        />
        <div className="spec-editor-list">
          {data.specifications.map((spec, index) => (
            <div className="spec-editor" key={index}>
              <Field
                label="Característica"
                value={spec.label}
                onChange={(label) => patch({ specifications: data.specifications.map((item, i) => (i === index ? { ...item, label } : item)) })}
              />
              <Field
                label="Valor"
                value={spec.value}
                onChange={(value) => patch({ specifications: data.specifications.map((item, i) => (i === index ? { ...item, value } : item)) })}
              />
              <button className="icon-button danger" type="button" aria-label={`Eliminar especificación ${index + 1}`} onClick={() => patch({ specifications: data.specifications.filter((_, i) => i !== index) })}>
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
        {!data.specifications.length ? <p className="inline-note">No hay especificaciones. Añade una fila para completar esta sección.</p> : null}
      </div>
    );
  }

  if (activeTab === "brand") {
    return (
      <div className="editor-body">
        <PanelHeading
          title="Información de la marca"
          description="Estos datos se reutilizan en todas las landings. Los cambios se guardan en este borrador."
          action={
            <button className="small-button" type="button" onClick={() => patch({ brand: MOREKA_BRAND })}>
              Restaurar Moreka
            </button>
          }
        />
        <div className="brand-preview"><img src={data.brand.logoBlue} alt={data.brand.name} /><span>{data.brand.name}</span></div>
        <section className="form-section color-section">
          <h3>Color de esta landing</h3>
          <p className="section-help">Elige un color y se actualizarán botones, destacados, fondos suaves y la sección final. El texto ajusta su contraste automáticamente.</p>
          <div className="color-presets" aria-label="Colores sugeridos">
            {BRAND_COLOR_PRESETS.map((preset) => (
              <button
                className={`color-preset${data.brand.accent.toLowerCase() === preset.value ? " active" : ""}`}
                type="button"
                key={preset.value}
                aria-pressed={data.brand.accent.toLowerCase() === preset.value}
                onClick={() => patchBrand({ accent: preset.value })}
              >
                <span style={{ background: preset.value }} aria-hidden="true" />{preset.name}
              </button>
            ))}
          </div>
          <div className="custom-color-row">
            <Field label="Otro color de marca" value={data.brand.accent} onChange={(accent) => patchBrand({ accent })} type="color" hint={data.brand.accent.toUpperCase()} />
            <button className="text-button" type="button" onClick={() => patchBrand({ accent: MOREKA_BRAND.accent })}>Volver al naranja Moreka</button>
          </div>
        </section>
        <section className="form-section">
          <h3>Identidad</h3>
          <Field label="Nombre comercial" value={data.brand.name} onChange={(name) => patchBrand({ name })} />
          <Field label="Texto del pie de página" value={data.brand.footerText} onChange={(footerText) => patchBrand({ footerText })} />
        </section>
        <section className="form-section">
          <h3>Contacto y ubicación</h3>
          <Field label="WhatsApp" value={data.brand.whatsapp} onChange={(whatsapp) => patchBrand({ whatsapp })} hint="Código de país y número, sin espacios ni símbolos." />
          <Field label="Correo" value={data.brand.email} onChange={(email) => patchBrand({ email })} type="email" />
          <Field label="Dirección" value={data.brand.address} onChange={(address) => patchBrand({ address })} multiline />
          <Field label="Horario" value={data.brand.hours} onChange={(hours) => patchBrand({ hours })} multiline />
          <Field label="URL del mapa" value={data.brand.mapUrl} onChange={(mapUrl) => patchBrand({ mapUrl })} type="url" />
        </section>
      </div>
    );
  }

  if (activeTab === "publish") {
    return (
      <div className="editor-body">
        <PanelHeading title="Exportar y publicar" description="Crea un repositorio por producto y publica la landing directamente en GitHub Pages." />
        <div className="connection-list">
          <div className="connection-row">
            <Store size={20} />
            <div><strong>Shopify</strong><span>{status?.shopifyConfigured ? `Conectado a ${status.shop}` : "Configura SHOPIFY_SHOP y SHOPIFY_ACCESS_TOKEN en el servidor"}</span></div>
            <span className={`status-dot${status?.shopifyConfigured ? " ok" : ""}`}>{status?.shopifyConfigured ? "Listo" : "Pendiente"}</span>
          </div>
          <div className="connection-row">
            <Github size={20} />
            <div><strong>GitHub</strong><span>{status?.githubConfigured ? "Token disponible únicamente en el backend" : "Configura GITHUB_TOKEN en el servidor"}</span></div>
            <span className={`status-dot${status?.githubConfigured ? " ok" : ""}`}>{status?.githubConfigured ? "Listo" : "Pendiente"}</span>
          </div>
        </div>

        <section className="form-section">
          <h3>Repositorio del producto</h3>
          <p className="section-help">Si no existe, se creará como repositorio público. La landing necesita ser pública para funcionar en GitHub Pages.</p>
          <div className="two-columns">
            <Field label="Usuario u organización" value={settings.owner} onChange={(owner) => setSettings({ ...settings, owner })} placeholder="tu-usuario" />
            <Field label="Repositorio de este producto" value={settings.repo} onChange={(repo) => setSettings({ ...settings, repo })} placeholder="moreka-k109" />
          </div>
          <div className="two-columns">
            <Field label="Rama" value={settings.branch} onChange={(branch) => setSettings({ ...settings, branch })} />
            <Field
              label="Slug de la landing"
              value={data.slug}
              onChange={(value) => {
                const previousSuggestion = suggestedRepositoryName(data.slug);
                const slug = value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
                patch({ slug });
                setSettings({ ...settings, repo: settings.repo === previousSuggestion || !settings.repo ? suggestedRepositoryName(slug) : settings.repo });
              }}
              hint="El repositorio se genera con este identificador; puedes cambiarlo arriba."
            />
          </div>
        </section>

        <section className="form-section">
          <h3><Globe size={18} /> Dominio y GitHub Pages</h3>
          <Field
            label="Dominio personalizado (opcional)"
            value={settings.customDomain}
            onChange={(customDomain) => setSettings({ ...settings, customDomain: customDomain.trim().toLowerCase() })}
            placeholder={`${data.slug}.morekashop.com`}
            hint="Sin https:// ni rutas. Si lo dejas vacío, se usará la dirección github.io y se quitará cualquier dominio previo."
          />
          <p className="inline-note">
            Al publicar se creará el archivo CNAME y se guardará el dominio en GitHub Pages. En tu proveedor DNS, un subdominio debe apuntar mediante CNAME a <strong>{settings.owner || "tu-usuario"}.github.io</strong>. La propagación DNS y el certificado HTTPS dependen de esa configuración.
          </p>
        </section>

        <div className="publish-summary">
          <span className="summary-label">Resumen</span>
          <strong>{data.heroTitle} {data.heroAccent}</strong>
          <span>{data.images.length} imágenes · {data.specifications.length} especificaciones · {data.testimonials.length} reseñas</span>
        </div>
        <div className="publish-actions">
          <button className="button-dark" type="button" onClick={onExport} disabled={exporting}>
            <Download size={18} /> {exporting ? "Generando ZIP…" : "Descargar ZIP"}
          </button>
          <button className="button-accent" type="button" onClick={onPublish} disabled={!status?.githubConfigured || publishing || !data.slug || !settings.owner || !settings.repo || !settings.branch}>
            <Github size={18} /> {publishing ? "Publicando…" : "Revisar y publicar"}
          </button>
        </div>
        {!status?.githubConfigured ? <p className="inline-note">La exportación sí está disponible. Para habilitar GitHub, agrega el token en el archivo .env y reinicia la aplicación.</p> : null}
        {result ? (
          <div className="success-box" role="status">
            <CheckCircle2 size={24} />
            <div>
              <strong>{result.repositoryCreated ? "Repositorio creado y Pages activado" : "Landing actualizada y Pages activado"}</strong>
              <p>Se escribieron {result.filesWritten} archivos. GitHub puede tardar unos minutos en construir la primera versión.</p>
              {result.customDomain ? <p>Dominio: <strong>{result.customDomain}</strong>. Configura su CNAME hacia <strong>{result.dnsTarget}</strong> en el proveedor DNS.</p> : null}
              <div className="result-links">
                <a href={result.repoUrl} target="_blank" rel="noreferrer">Ver repositorio <ExternalLink size={14} /></a>
                <a href={result.pagesSettingsUrl} target="_blank" rel="noreferrer">Configuración de Pages <ExternalLink size={14} /></a>
                <a href={result.landingUrl} target="_blank" rel="noreferrer">Abrir landing <ExternalLink size={14} /></a>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return null;
}
