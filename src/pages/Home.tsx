import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  Braces,
  Building2,
  Check,
  ChevronRight,
  Cloud,
  Github,
  Import,
  LoaderCircle,
  LockKeyhole,
  Monitor,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  X,
} from "lucide-react";
import LandingEditor, { type EditorTab } from "@/components/LandingEditor";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DEMO_LANDING,
  MOREKA_BRAND,
  suggestedRepositoryName,
  type LandingData,
  type ProductVariant,
  type PublishResult,
  type PublishSettings,
  type StudioStatus,
} from "@contracts/landing";
import { normalizeVariant } from "@contracts/colors";
import { renderLanding } from "@contracts/renderer";
import { exportLanding, getStudioStatus, importProduct, publishToGithub, saveAccessKey } from "@/lib/studio-api";
import "../App.css";

const DRAFT_KEY = "moreka-landing-draft-v1";
const SETTINGS_KEY = "moreka-publish-settings-v1";

function freshDemo(): LandingData {
  return structuredClone(DEMO_LANDING);
}

function loadDraft(): LandingData {
  try {
    const saved = localStorage.getItem(DRAFT_KEY);
    if (!saved) return freshDemo();
    const parsed = JSON.parse(saved) as LandingData;
    if (!parsed.heroTitle || !parsed.brand || !Array.isArray(parsed.images)) return freshDemo();
    return {
      ...parsed,
      variants: Array.isArray(parsed.variants)
        ? parsed.variants.map((variant) => normalizeVariant(variant as Partial<ProductVariant> & Pick<ProductVariant, "id" | "title">))
        : [],
      brand: { ...MOREKA_BRAND, ...parsed.brand },
    };
  } catch {
    return freshDemo();
  }
}

function loadSettings(): PublishSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") as Partial<PublishSettings>;
    return {
      owner: saved.owner || "",
      repo: saved.repo === "moreka-landings" ? "" : saved.repo || "",
      branch: saved.branch || "main",
      customDomain: saved.customDomain || "",
    };
  } catch {
    return { owner: "", repo: "", branch: "main", customDomain: "" };
  }
}

const tabs: { id: EditorTab; label: string; icon: typeof Import }[] = [
  { id: "import", label: "Importar", icon: Import },
  { id: "content", label: "Contenido", icon: Braces },
  { id: "specs", label: "Especificaciones", icon: ShoppingBag },
  { id: "brand", label: "Marca", icon: Building2 },
  { id: "publish", label: "Publicar", icon: Cloud },
];

export default function Home() {
  const [data, setData] = useState<LandingData>(loadDraft);
  const [activeTab, setActiveTab] = useState<EditorTab>("import");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [productInput, setProductInput] = useState("");
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [settings, setSettings] = useState<PublishSettings>(loadSettings);
  const [result, setResult] = useState<PublishResult | null>(null);
  const previewHtml = useMemo(() => renderLanding(data, "preview"), [data]);

  async function loadStatus() {
    setLoadingStatus(true);
    try {
      const nextStatus = await getStudioStatus();
      setStatus(nextStatus);
      setNeedsAuth(false);
      setSettings((current) => ({
        ...current,
        owner: current.owner || nextStatus.githubOwner,
        repo: current.repo || suggestedRepositoryName(data.slug),
        branch: current.branch || nextStatus.githubBranch,
      }));
    } catch (error) {
      if (error instanceof Error && error.name === "Unauthorized") setNeedsAuth(true);
      else setNotice({ type: "error", text: error instanceof Error ? error.message : "No se pudo conectar con el servidor." });
    } finally {
      setLoadingStatus(false);
    }
  }

  useEffect(() => {
    void loadStatus();
  }, []);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  function updateData(next: LandingData) {
    setData(next);
    setResult(null);
  }

  function submitAccess(event: FormEvent) {
    event.preventDefault();
    saveAccessKey(accessKey.trim());
    setNotice(null);
    void loadStatus();
  }

  async function handleImport(event: FormEvent) {
    event.preventDefault();
    setImporting(true);
    setNotice(null);
    try {
      const imported = await importProduct(productInput);
      updateData(imported);
      setSettings((current) => ({ ...current, repo: suggestedRepositoryName(imported.slug), customDomain: "" }));
      setActiveTab("content");
      setNotice({ type: "success", text: `Producto importado: ${imported.images.length} imágenes y ${imported.variants.length} variantes. Revisa el contenido antes de publicar.` });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "No se pudo importar." });
    } finally {
      setImporting(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    setNotice(null);
    try {
      const blob = await exportLanding(data);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `landing-${data.slug}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ type: "success", text: "El ZIP se generó correctamente con el HTML y las imágenes locales." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "No se pudo exportar." });
    } finally {
      setExporting(false);
    }
  }

  async function confirmPublish() {
    setPublishing(true);
    setNotice(null);
    try {
      const publishResult = await publishToGithub(data, settings);
      setResult(publishResult);
      setConfirmOpen(false);
      setActiveTab("publish");
      setNotice({ type: "success", text: "El repositorio quedó publicado y GitHub Pages fue activado. La primera disponibilidad de la URL puede tardar unos minutos." });
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "No se pudo publicar en GitHub." });
    } finally {
      setPublishing(false);
    }
  }

  if (loadingStatus && !status && !needsAuth) {
    return <div className="app-loading"><LoaderCircle className="spin" size={28} /><span>Preparando Landing Studio…</span></div>;
  }

  if (needsAuth) {
    return (
      <main className="access-screen">
        <form className="access-card" onSubmit={submitAccess}>
          <img src="/brand/moreka-azul.png" alt="Moreka Shop" />
          <LockKeyhole size={28} />
          <h1>Acceso a Landing Studio</h1>
          <p>Escribe la clave configurada en el servidor. El token de GitHub nunca se solicita en esta pantalla.</p>
          <label className="field"><span className="field-label">Clave de acceso</span><input autoFocus type="password" value={accessKey} onChange={(event) => setAccessKey(event.target.value)} required /></label>
          {notice?.type === "error" ? <p className="form-error">{notice.text}</p> : null}
          <button className="button-accent" type="submit" disabled={loadingStatus}>{loadingStatus ? "Comprobando…" : "Entrar al editor"}</button>
          <button className="text-button" type="button" onClick={() => { saveAccessKey(""); setAccessKey(""); }}>Borrar clave guardada en esta sesión</button>
        </form>
      </main>
    );
  }

  return (
    <div className="studio-shell">
      <header className="studio-header">
        <div className="studio-brand"><img src="/brand/moreka-azul.png" alt="Moreka" /><span>Landing <strong>Studio</strong></span></div>
        <div className="header-meta"><span className="save-state"><Check size={14} /> Borrador local guardado</span><button className="button-dark header-export" type="button" onClick={handleExport} disabled={exporting}><ArrowDownToLine size={17} />{exporting ? "Generando…" : "Exportar ZIP"}</button></div>
      </header>

      <div className="status-strip">
        <span className={`connection-pill${status?.shopifyConfigured ? " connected" : ""}`}><span />{status?.shopifyConfigured ? `Shopify · ${status.shop}` : "Shopify en modo demostración"}</span>
        <span className={`connection-pill${status?.githubConfigured ? " connected" : ""}`}><span />{status?.githubConfigured ? "GitHub conectado" : "GitHub pendiente"}</span>
        {!status?.accessKeyRequired ? <span className="security-warning">Configura APP_ACCESS_KEY antes de exponer el editor en internet</span> : null}
      </div>

      {notice ? <div className={`notice ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}><span>{notice.text}</span><button type="button" aria-label="Cerrar aviso" onClick={() => setNotice(null)}><X size={17} /></button></div> : null}

      <main className="workspace">
        <section className="editor-panel" aria-label="Editor de landing">
          <nav className="editor-tabs" aria-label="Secciones del editor">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return <button key={tab.id} type="button" className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}><Icon size={17} /><span>{tab.label}</span></button>;
            })}
          </nav>

          {activeTab === "import" ? (
            <div className="editor-body import-body">
              <div className="import-heading"><span className="import-icon"><Import size={24} /></span><div><h1>De Shopify a una landing lista para vender</h1><p>Pega la URL completa del producto o escribe su handle. Importaremos textos, imágenes, variantes y metacampos.</p></div></div>
              <form className="import-form" onSubmit={handleImport}>
                <label className="field"><span className="field-label">URL o handle del producto</span><input value={productInput} onChange={(event) => setProductInput(event.target.value)} placeholder="https://tu-tienda.com/products/nombre-del-producto" required /></label>
                <button className="button-accent import-submit" type="submit" disabled={importing || !status?.shopifyConfigured}>{importing ? <LoaderCircle className="spin" size={18} /> : <Import size={18} />}{importing ? "Consultando Shopify…" : "Importar desde Shopify"}<ChevronRight size={18} /></button>
              </form>
              {!status?.shopifyConfigured ? <div className="demo-callout"><strong>La importación real está pendiente de credenciales</strong><p>Puedes explorar y exportar el ejemplo K109. Para conectar tu tienda, configura las variables SHOPIFY_SHOP y SHOPIFY_ACCESS_TOKEN en el Droplet.</p></div> : null}
              <div className="current-product"><div><span className="summary-label">Borrador actual</span><h2>{data.heroTitle} {data.heroAccent}</h2><p>{data.sourceHandle}</p></div><div className="product-stats"><span><strong>{data.images.length}</strong> imágenes</span><span><strong>{data.variants.length}</strong> variantes</span><span><strong>{data.specifications.length}</strong> specs</span></div></div>
              <div className="import-actions"><button className="button-dark" type="button" onClick={() => setActiveTab("content")}>Editar borrador <ChevronRight size={17} /></button><button className="text-button" type="button" onClick={() => { updateData(freshDemo()); setNotice({ type: "info", text: "Se restauró el ejemplo K109." }); }}><RotateCcw size={16} /> Restaurar ejemplo K109</button></div>
              <div className="metafield-note"><h2>Control avanzado desde Shopify</h2><p>Usa metacampos como <code>custom.landing_specs</code>, <code>custom.landing_benefits</code>, <code>custom.landing_testimonials</code> y <code>custom.landing_seo_title</code> para que los próximos productos lleguen más completos.</p></div>
            </div>
          ) : (
            <LandingEditor data={data} setData={updateData} activeTab={activeTab} status={status} settings={settings} setSettings={setSettings} onExport={handleExport} onPublish={() => setConfirmOpen(true)} exporting={exporting} publishing={publishing} result={result} />
          )}
        </section>

        <aside className="preview-panel" aria-label="Vista previa de la landing">
          <div className="preview-toolbar"><div><span className="live-dot" /><strong>Vista en vivo</strong></div><div className="device-switch" aria-label="Tamaño de vista previa"><button type="button" className={device === "desktop" ? "active" : ""} aria-label="Vista de escritorio" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}><Monitor size={17} /></button><button type="button" className={device === "mobile" ? "active" : ""} aria-label="Vista móvil" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}><Smartphone size={17} /></button></div></div>
          <div className="browser-chrome"><span className="browser-dot" /><span className="browser-dot" /><span className="browser-dot" /><span className="browser-address">{settings.customDomain || `${settings.owner || "usuario"}.github.io/`}<strong>{settings.customDomain ? "" : settings.repo}</strong></span></div>
          <div className={`preview-stage ${device}`}><iframe title="Vista previa de la landing generada" srcDoc={previewHtml} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style={{ width: device === "mobile" ? "min(375px, 100%)" : "100%" }} /></div>
          <div className="preview-foot"><span>HTML estático · Imágenes incluidas al exportar</span><a href={data.productUrl} target="_blank" rel="noreferrer">Abrir producto <ChevronRight size={14} /></a></div>
        </aside>
      </main>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => { if (!publishing) setConfirmOpen(open); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>¿Publicar esta landing en GitHub Pages?</AlertDialogTitle><AlertDialogDescription>Se creará si es necesario el repositorio público <strong>{settings.owner}/{settings.repo}</strong> y se actualizará su raíz en la rama <strong>{settings.branch}</strong>. Después se activará GitHub Pages. No se modificará Shopify ni se copiará la landing al Droplet.</AlertDialogDescription></AlertDialogHeader>
          <div className="confirm-summary"><span>{data.heroTitle} {data.heroAccent}</span><span>{settings.customDomain ? `Dominio: ${settings.customDomain}` : `URL: ${settings.owner}.github.io/${settings.repo}`}</span></div>
          <AlertDialogFooter><AlertDialogCancel disabled={publishing}>Cancelar</AlertDialogCancel><button className="button-accent" type="button" disabled={publishing} onClick={confirmPublish}>{publishing ? <LoaderCircle className="spin" size={17} /> : <Github size={17} />}{publishing ? "Publicando…" : "Sí, publicar ahora"}</button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
