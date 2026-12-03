import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { DEMO_LANDING, getPurchaseUrl } from "../../contracts/landing";
import { detectVariantColor, landingPalette } from "../../contracts/colors";
import { renderLanding } from "../../contracts/renderer";
import { deploymentWorkflow } from "./bundle";
import { publishLanding } from "./github";
import { extractProductHandle, slugify } from "./shopify";

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
});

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

  it("genera un workflow acotado al producto", () => {
    const yaml = deploymentWorkflow(DEMO_LANDING, { owner: "moreka", repo: "landings", branch: "main", basePath: "landings", includeWorkflow: true });
    expect(yaml).toContain('LANDING_SOURCE: "landings/k109"');
    expect(yaml).toContain('LANDING_REMOTE: "/opt/moreka-landing-studio/landings/k109"');
    expect(yaml).toContain("secrets.DO_SSH_KEY");
    expect(yaml).not.toContain("GITHUB_TOKEN");
  });
});

describe("publicación en GitHub", () => {
  it("publica la landing y el workflow en un solo commit atómico", async () => {
    const paths: string[] = [];
    const treePaths: string[] = [];
    let blobNumber = 0;
    const server: Server = createServer(async (request, response) => {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = raw ? JSON.parse(raw) : {};
      paths.push(`${request.method} ${request.url}`);
      response.setHeader("Content-Type", "application/json");
      if (request.url === "/repos/moreka/landings") {
        response.end(JSON.stringify({ full_name: "moreka/landings" }));
      } else if (request.url?.endsWith("/git/ref/heads/main")) {
        response.end(JSON.stringify({ object: { sha: "base-sha" } }));
      } else if (request.url?.endsWith("/git/commits/base-sha")) {
        response.end(JSON.stringify({ tree: { sha: "base-tree" } }));
      } else if (request.url?.endsWith("/git/blobs")) {
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: `blob-${++blobNumber}` }));
      } else if (request.url?.endsWith("/git/trees")) {
        for (const item of body.tree) treePaths.push(item.path);
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: "new-tree" }));
      } else if (request.url?.endsWith("/git/commits")) {
        response.statusCode = 201;
        response.end(JSON.stringify({ sha: "new-commit" }));
      } else if (request.url?.endsWith("/git/refs/heads/main")) {
        response.end(JSON.stringify({ ref: "refs/heads/main" }));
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
      const result = await publishLanding(structuredClone(DEMO_LANDING), {
        owner: "moreka",
        repo: "landings",
        branch: "main",
        basePath: "landings",
        includeWorkflow: true,
      });
      expect(result.filesWritten).toBe(9);
      expect(treePaths).toContain("landings/k109/index.html");
      expect(treePaths).toContain("landings/k109/favicon.ico");
      expect(treePaths).toContain(".github/workflows/deploy-k109.yml");
      expect(treePaths.some((path) => path.includes("landings/.github"))).toBe(false);
      expect(paths.filter((path) => path === "POST /repos/moreka/landings/git/commits")).toHaveLength(1);
      expect(paths).toContain("PATCH /repos/moreka/landings/git/refs/heads/main");
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    }
  });
});
