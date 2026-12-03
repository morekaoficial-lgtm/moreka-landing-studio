import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { parse } from "node-html-parser";
import { DEMO_LANDING, getPurchaseUrl, type PublishSettings } from "../../contracts/landing";
import { detectVariantColor, landingPalette } from "../../contracts/colors";
import { renderLanding } from "../../contracts/renderer";
import { createLandingFiles } from "./bundle";
import { normalizeCustomDomain, publishLanding } from "./github";
import { extractProductHandle, slugify } from "./shopify";

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
});

const publishSettings: PublishSettings = {
  owner: "moreka",
  repo: "moreka-k109",
  branch: "main",
  customDomain: "k109.morekashop.com",
};

describe("importación de Shopify", () => {
  it("extrae el handle desde URLs localizadas", () => {
    expect(extractProductHandle("https://www.morekashop.com/en/products/moreka-k109?variant=123")).toBe("moreka-k109");
    expect(extractProductHandle("moreka-k109")).toBe("moreka-k109");
  });

  it("rechaza URLs que no sean de producto", () => {
    expect(() => extractProductHandle("https://www.morekashop.com/collections/ofertas")).toThrow(/products/);
  });

  it("genera slugs limpios", () => {
    expect(slugify("Power Bank Magnético K109")).toBe("power-bank-magnetico-k109");
  });

  it("detecta el color desde las opciones de Shopify", () => {
    expect(detectVariantColor("Azul marino / 128GB", [{ name: "Color", value: "Azul marino" }])).toEqual({
      colorName: "Azul marino",
      colorHex: "#172554",
      colorSource: "auto",
    });
    expect(detectVariantColor("Naranja / 128GB").colorName).toBe("Naranja");
  });

  it("marca como desconocido el color que no puede identificar", () => {
    const detected = detectVariantColor("Edición especial 128GB", [{ name: "Tamaño", value: "128GB" }]);
    expect(detected.colorSource).toBe("unknown");
    expect(detected.colorHex).toBe("#d1d5db");
  });
});

describe("renderizado estático", () => {
  it("escapa contenido y conserva enlaces de variante", () => {
    const data = structuredClone(DEMO_LANDING);
    data.heroTitle = '<img src=x onerror="alert(1)">';
    const html = renderLanding(data, "export");
    expect(html).not.toContain('<img src=x onerror="alert(1)">');
    expect(html).toContain("assets/k109-hero.webp");
    expect(html).toContain("assets/favicon.png");
    expect(getPurchaseUrl({ ...data, productUrl: "https://shop.com/products/k109", selectedVariantId: "gid://shopify/ProductVariant/123" })).toBe(
      "https://shop.com/products/k109?variant=123",
    );
  });

  it("omite reseñas cuando no existen", () => {
    const data = { ...structuredClone(DEMO_LANDING), testimonials: [] };
    expect(renderLanding(data)).not.toContain('id="opiniones"');
  });

  it.each(["preview", "export"] as const)("desplaza los enlaces internos sin navegar en modo %s", (mode) => {
    const html = renderLanding(structuredClone(DEMO_LANDING), mode);
    const document = parse(html);
    const internalLinks = document.querySelectorAll('a[href^="#"]');

    expect(internalLinks.length).toBeGreaterThanOrEqual(3);
    for (const link of internalLinks) {
      const hash = link.getAttribute("href") || "";
      expect(hash.length).toBeGreaterThan(1);
      expect(document.getElementById(hash.slice(1)), `Destino de ${hash}`).not.toBeNull();
    }
    expect(html).toContain("document.querySelectorAll('a[href^=\"#\"]')");
    expect(html).toContain("event.preventDefault()");
    expect(html).toContain("document.getElementById(hash.slice(1))");
    expect(html).toContain("target.scrollIntoView");
    expect(html).toContain("prefers-reduced-motion: reduce");
  });

  it("muestra solamente colores y señala los no identificados", () => {
    const data = structuredClone(DEMO_LANDING);
    data.variants = [
      { ...data.variants[0], id: "1", title: "Azul / 128GB", colorName: "Azul", colorHex: "#2563eb", colorSource: "auto" },
      { ...data.variants[0], id: "2", title: "Edición misteriosa", colorName: "", colorHex: "#d1d5db", colorSource: "unknown" },
    ];
    data.selectedVariantId = "1";
    const html = renderLanding(data, "export");
    expect(html).toContain('data-variant="1"');
    expect(html).toContain(">Azul</span>");
    expect(html).toContain(">No identificado</span>");
    expect(html).not.toContain(">Azul / 128GB</span>");
    expect(html).not.toContain('id="variant-selector"');
  });

  it("aplica la paleta elegida y ajusta el contraste", () => {
    const data = structuredClone(DEMO_LANDING);
    data.brand.accent = "#2563EB";
    const html = renderLanding(data, "export");
    expect(html).toContain("--accent:#2563eb");
    expect(html).toContain(`--accent-text:${landingPalette("#2563EB").accentText}`);
    expect(landingPalette("#ffffff").accentText).toBe("#17191f");
  });

  it("genera archivos de Pages y el CNAME del dominio", async () => {
    const files = await createLandingFiles(structuredClone(DEMO_LANDING), publishSettings);
    const byPath = new Map(files.map((file) => [file.path, file.content]));
    expect(byPath.has("index.html")).toBe(true);
    expect(byPath.has(".nojekyll")).toBe(true);
    expect(byPath.get("CNAME")?.toString()).toBe("k109.morekashop.com\n");
    expect(byPath.get("README.md")?.toString()).toContain("GitHub Pages");
    expect(files.some((file) => file.path.startsWith(".github/"))).toBe(false);
  });

  it("valida dominios sin esquemas ni rutas", () => {
    expect(normalizeCustomDomain(" K109.MorekaShop.com. ")).toBe("k109.morekashop.com");
    expect(normalizeCustomDomain("")).toBe("");
    expect(() => normalizeCustomDomain("https://k109.morekashop.com")).toThrow(/sin https/);
    expect(() => normalizeCustomDomain("k109.morekashop.com/producto")).toThrow(/sin https/);
  });
});

describe("publicación en GitHub Pages", () => {
  it("crea el repositorio, publica en raíz y activa Pages con dominio", async () => {
    const paths: string[] = [];
    const treePaths: string[] = [];
    const requestBodies: { url: string; body: Record<string, unknown> }[] = [];
    let blobNumber = 0;

    const server: Server = createServer(async (request, response) => {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      const url = request.url || "";
      paths.push(`${request.method} ${url}`);
      requestBodies.push({ url, body });
      response.setHeader("Content-Type", "application/json");

      if (url === "/repos/moreka/moreka-k109" && request.method === "GET") {
        response.statusCode = 404;
        response.end(JSON.stringify({ message: "Not Found" }));
      } else if (url === "/user") {
        response.end(JSON.stringify({ login: "moreka" }));
      } else if (url === "/user/repos" && request.method === "POST") {
        response.statusCode = 201;
        response.end(JSON.stringify({ full_name: "moreka/moreka-k109", default_branch: "main" }));
      } else if (url.endsWith("/git/ref/heads/main")) {
        response.end(JSON.stringify({ object: { sha: "base-sha" } }));
      } else if (url.endsWith("/git/commits/base-sha")) {
        response.end(JSON.stringify({ tree: { sha: "base-tree" } }));
      } else if (url.endsWith("/git/blobs")) {
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: `blob-${++blobNumber}` }));
      } else if (url.endsWith("/git/trees")) {
        for (const item of body.tree) treePaths.push(item.path);
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: "new-tree" }));
      } else if (url.endsWith("/git/commits")) {
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: "new-commit" }));
      } else if (url.endsWith("/git/refs/heads/main")) {
        response.end(JSON.stringify({ ref: "refs/heads/main" }));
      } else if (url === "/repos/moreka/moreka-k109/pages" && request.method === "GET") {
        response.statusCode = 404;
        response.end(JSON.stringify({ message: "Not Found" }));
      } else if (url === "/repos/moreka/moreka-k109/pages" && request.method === "POST") {
        response.statusCode = 201;
        response.end(JSON.stringify({ html_url: "https://moreka.github.io/moreka-k109/" }));
      } else if (url === "/repos/moreka/moreka-k109/pages" && request.method === "PUT") {
        response.end(JSON.stringify({}));
      } else {
        response.statusCode = 404;
        response.end(JSON.stringify({ message: "Not Found" }));
      }
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No se pudo iniciar el servidor de prueba");
    process.env.GITHUB_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.GITHUB_TOKEN = "token-de-prueba";

    try {
      const result = await publishLanding(structuredClone(DEMO_LANDING), publishSettings);
      expect(result.repositoryCreated).toBe(true);
      expect(result.pagesEnabled).toBe(true);
      expect(result.landingUrl).toBe("https://k109.morekashop.com/");
      expect(result.pagesSettingsUrl).toBe("https://github.com/moreka/moreka-k109/settings/pages");
      expect(result.dnsTarget).toBe("moreka.github.io");
      expect(treePaths).toContain("index.html");
      expect(treePaths).toContain("favicon.ico");
      expect(treePaths).toContain(".nojekyll");
      expect(treePaths).toContain("CNAME");
      expect(treePaths).toContain("README.md");
      expect(treePaths.some((path) => path.startsWith("landings/"))).toBe(false);
      expect(treePaths.some((path) => path.startsWith(".github/"))).toBe(false);
      expect(paths).toContain("POST /user/repos");
      expect(paths).toContain("POST /repos/moreka/moreka-k109/pages");
      expect(paths).toContain("PUT /repos/moreka/moreka-k109/pages");
      expect(paths.filter((path) => path === "POST /repos/moreka/moreka-k109/git/commits")).toHaveLength(1);

      const creation = requestBodies.find((item) => item.url === "/user/repos");
      expect(creation?.body).toMatchObject({ name: "moreka-k109", private: false, auto_init: true });
      const pagesUpdate = requestBodies.find((item) => item.url === "/repos/moreka/moreka-k109/pages" && item.body.cname);
      expect(pagesUpdate?.body).toMatchObject({
        build_type: "legacy",
        source: { branch: "main", path: "/" },
        cname: "k109.morekashop.com",
      });
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });
});
