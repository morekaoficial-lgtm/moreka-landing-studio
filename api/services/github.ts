import type { LandingData, PublishResult, PublishSettings } from "../../contracts/landing";
import { createLandingFiles } from "./bundle";

const DEFAULT_API = "https://api.github.com";

function cleanSegment(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}

function validateSettings(settings: PublishSettings, data: LandingData): void {
  if (!/^[a-zA-Z0-9_.-]+$/.test(settings.owner)) throw new Error("El usuario u organización de GitHub no es válido.");
  if (!/^[a-zA-Z0-9_.-]+$/.test(settings.repo)) throw new Error("El nombre del repositorio no es válido.");
  if (!/^[a-zA-Z0-9/_.-]+$/.test(settings.branch)) throw new Error("La rama de GitHub no es válida.");
  if (!/^[a-zA-Z0-9/_.-]+$/.test(settings.basePath)) throw new Error("La carpeta de destino no es válida.");
  if (!/^[a-z0-9][a-z0-9-]{0,71}$/.test(data.slug)) throw new Error("El slug debe contener solo letras minúsculas, números y guiones.");
  if (settings.basePath.split("/").includes("..") || settings.branch.split("/").includes("..")) throw new Error("La ruta contiene segmentos no permitidos.");
}

async function githubRequest(pathname: string, init: RequestInit = {}, allow404 = false): Promise<Response> {
  const token = process.env.GITHUB_TOKEN || "";
  if (!token) throw new Error("GitHub todavía no está configurado en el archivo .env del servidor.");
  const base = (process.env.GITHUB_API_URL || DEFAULT_API).replace(/\/$/, "");
  const response = await fetch(`${base}${pathname}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "moreka-landing-studio",
      ...init.headers,
    },
    signal: AbortSignal.timeout(30000),
  });
  if (allow404 && response.status === 404) return response;
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`GitHub respondió HTTP ${response.status}: ${detail}`);
  }
  return response;
}

async function githubJson<T>(pathname: string, init: RequestInit = {}): Promise<T> {
  const response = await githubRequest(pathname, init);
  return (await response.json()) as T;
}

export async function publishLanding(data: LandingData, settings: PublishSettings): Promise<PublishResult> {
  validateSettings(settings, data);
  const basePath = cleanSegment(settings.basePath);
  const normalized = { ...settings, basePath };
  const files = await createLandingFiles(data, normalized);
  const repository = `${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  const repoResponse = await githubRequest(`/repos/${repository}`, {}, true);
  if (repoResponse.status === 404) throw new Error("El repositorio no existe o el token no tiene acceso. Créalo en GitHub antes de publicar.");
  if (!repoResponse.ok) {
    const detail = (await repoResponse.text()).slice(0, 300);
    throw new Error(`No se pudo comprobar el repositorio (HTTP ${repoResponse.status}): ${detail}`);
  }
  await repoResponse.arrayBuffer();

  const branchPath = settings.branch.split("/").map(encodeURIComponent).join("/");
  const ref = await githubJson<{ object: { sha: string } }>(`/repos/${repository}/git/ref/heads/${branchPath}`);
  const baseCommit = await githubJson<{ tree: { sha: string } }>(`/repos/${repository}/git/commits/${ref.object.sha}`);
  const tree: { path: string; mode: string; type: string; sha: string }[] = [];
  for (const file of files) {
    const isWorkflow = file.path.startsWith(".github/");
    const destination = cleanSegment(isWorkflow ? file.path : `${basePath}/${data.slug}/${file.path}`);
    const blob = await githubJson<{ sha: string }>(`/repos/${repository}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: file.content.toString("base64"), encoding: "base64" }),
    });
    tree.push({ path: destination, mode: "100644", type: "blob", sha: blob.sha });
  }
  const newTree = await githubJson<{ sha: string }>(`/repos/${repository}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree }),
  });
  const commit = await githubJson<{ sha: string }>(`/repos/${repository}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message: `Publicar landing ${data.slug}`, tree: newTree.sha, parents: [ref.object.sha] }),
  });
  await githubJson(`/repos/${repository}/git/refs/heads/${branchPath}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: false }),
  });

  const repoUrl = `https://github.com/${settings.owner}/${settings.repo}`;
  const publicBase = (process.env.PUBLIC_LANDING_BASE_URL || "").replace(/\/$/, "");
  return {
    repoUrl,
    filesUrl: `${repoUrl}/tree/${settings.branch.split("/").map(encodeURIComponent).join("/")}/${basePath}/${data.slug}`,
    landingUrl: publicBase ? `${publicBase}/${data.slug}/` : "",
    filesWritten: files.length,
    workflowIncluded: settings.includeWorkflow,
  };
}
