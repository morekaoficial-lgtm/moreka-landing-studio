import type { LandingData, PublishResult, PublishSettings } from "../../contracts/landing";
import { createLandingFiles } from "./bundle";

const DEFAULT_API = "https://api.github.com";

type RepositoryInfo = { default_branch: string; size: number };
type PagesInfo = { html_url?: string; cname?: string | null };

export function normalizeCustomDomain(value: string): string {
  const domain = value.trim().toLowerCase().replace(/\.$/, "");
  if (!domain) return "";
  if (domain.length > 253 || domain.includes("://") || domain.includes("/") || domain.includes("@")) {
    throw new Error("Escribe solamente el dominio, por ejemplo k109.morekashop.com, sin https ni rutas.");
  }
  const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  if (!new RegExp(`^${label}(?:\\.${label})+$`).test(domain)) {
    throw new Error("El dominio personalizado no es válido. Ejemplo: k109.morekashop.com.");
  }
  return domain;
}

function validateSettings(settings: PublishSettings, data: LandingData): void {
  if (!/^[a-zA-Z0-9_.-]+$/.test(settings.owner)) throw new Error("El usuario u organización de GitHub no es válido.");
  if (!/^[a-zA-Z0-9_.-]+$/.test(settings.repo) || [".", ".."].includes(settings.repo)) {
    throw new Error("El nombre del repositorio no es válido.");
  }
  if (!/^[a-zA-Z0-9/_.-]+$/.test(settings.branch) || settings.branch.split("/").includes("..")) {
    throw new Error("La rama de GitHub no es válida.");
  }
  if (!/^[a-z0-9][a-z0-9-]{0,71}$/.test(data.slug)) throw new Error("El slug debe contener solo letras minúsculas, números y guiones.");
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
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`GitHub respondió HTTP ${response.status}: ${detail}`);
  }
  return response;
}

async function githubJson<T>(pathname: string, init: RequestInit = {}): Promise<T> {
  const response = await githubRequest(pathname, init);
  return (await response.json()) as T;
}

async function ensureRepository(owner: string, repo: string, data: LandingData): Promise<boolean> {
  const repository = `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const existing = await githubRequest(`/repos/${repository}`, {}, true);
  if (existing.ok) {
    await existing.arrayBuffer();
    return false;
  }
  await existing.arrayBuffer();

  const user = await githubJson<{ login: string }>("/user");
  const isOwnAccount = user.login.toLowerCase() === owner.toLowerCase();
  const pathname = isOwnAccount ? "/user/repos" : `/orgs/${encodeURIComponent(owner)}/repos`;
  await githubJson(pathname, {
    method: "POST",
    body: JSON.stringify({
      name: repo,
      description: `Landing estática de ${data.heroTitle} ${data.heroAccent}`.trim().slice(0, 350),
      private: false,
      auto_init: true,
      has_issues: false,
      has_projects: false,
      has_wiki: false,
    }),
  });
  return true;
}

async function baseCommitSha(repository: string, branch: string, data: LandingData): Promise<string> {
  const branchPath = branch.split("/").map(encodeURIComponent).join("/");
  const existingRef = await githubRequest(`/repos/${repository}/git/ref/heads/${branchPath}`, {}, true);
  if (existingRef.ok) {
    const ref = (await existingRef.json()) as { object: { sha: string } };
    return ref.object.sha;
  }
  await existingRef.arrayBuffer();

  const info = await githubJson<RepositoryInfo>(`/repos/${repository}`);
  if (info.size === 0) {
    const initial = await githubJson<{ commit: { sha: string } }>(`/repos/${repository}/contents/README.md`, {
      method: "PUT",
      body: JSON.stringify({
        message: `Inicializar landing ${data.slug}`,
        content: Buffer.from(`# ${data.heroTitle} ${data.heroAccent}\n`, "utf8").toString("base64"),
        branch,
      }),
    });
    return initial.commit.sha;
  }

  const defaultBranchPath = info.default_branch.split("/").map(encodeURIComponent).join("/");
  const defaultRef = await githubJson<{ object: { sha: string } }>(`/repos/${repository}/git/ref/heads/${defaultBranchPath}`);
  await githubJson(`/repos/${repository}/git/refs`, {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: defaultRef.object.sha }),
  });
  return defaultRef.object.sha;
}

export async function publishLanding(data: LandingData, inputSettings: PublishSettings): Promise<PublishResult> {
  const settings: PublishSettings = {
    ...inputSettings,
    owner: inputSettings.owner.trim(),
    repo: inputSettings.repo.trim(),
    branch: inputSettings.branch.trim() || "main",
    customDomain: normalizeCustomDomain(inputSettings.customDomain),
  };
  validateSettings(settings, data);

  const files = await createLandingFiles(data, settings);
  const repository = `${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  const repositoryCreated = await ensureRepository(settings.owner, settings.repo, data);
  const baseSha = await baseCommitSha(repository, settings.branch, data);
  const baseCommit = await githubJson<{ tree: { sha: string } }>(`/repos/${repository}/git/commits/${baseSha}`);

  const tree: { path: string; mode: string; type: string; sha: string }[] = [];
  for (const file of files) {
    const blob = await githubJson<{ sha: string }>(`/repos/${repository}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content: file.content.toString("base64"), encoding: "base64" }),
    });
    tree.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
  }

  const newTree = await githubJson<{ sha: string }>(`/repos/${repository}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree }),
  });
  const commit = await githubJson<{ sha: string }>(`/repos/${repository}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message: `Publicar landing ${data.slug}`, tree: newTree.sha, parents: [baseSha] }),
  });
  const branchPath = settings.branch.split("/").map(encodeURIComponent).join("/");
  await githubJson(`/repos/${repository}/git/refs/heads/${branchPath}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: false }),
  });

  const repoUrl = `https://github.com/${settings.owner}/${settings.repo}`;
  let pages: PagesInfo = {};
  try {
    const currentPages = await githubRequest(`/repos/${repository}/pages`, {}, true);
    if (currentPages.ok) {
      pages = (await currentPages.json()) as PagesInfo;
    } else {
      await currentPages.arrayBuffer();
      pages = await githubJson<PagesInfo>(`/repos/${repository}/pages`, {
        method: "POST",
        body: JSON.stringify({ build_type: "legacy", source: { branch: settings.branch, path: "/" } }),
      });
    }

    await githubRequest(`/repos/${repository}/pages`, {
      method: "PUT",
      body: JSON.stringify({
        build_type: "legacy",
        source: { branch: settings.branch, path: "/" },
        cname: settings.customDomain || null,
      }),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Error desconocido";
    throw new Error(`Los archivos quedaron publicados en ${repoUrl}, pero no se pudo completar GitHub Pages: ${detail}`);
  }

  const defaultLandingUrl = `https://${settings.owner}.github.io/${settings.repo}/`;
  return {
    repoUrl,
    filesUrl: `${repoUrl}/tree/${branchPath}`,
    pagesSettingsUrl: `${repoUrl}/settings/pages`,
    landingUrl: settings.customDomain ? `https://${settings.customDomain}/` : pages.html_url || defaultLandingUrl,
    filesWritten: files.length,
    repositoryCreated,
    pagesEnabled: true,
    customDomain: settings.customDomain,
    dnsTarget: `${settings.owner}.github.io`,
  };
}
