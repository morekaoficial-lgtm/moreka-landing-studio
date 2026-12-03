import type { LandingData, PublishResult, PublishSettings, StudioStatus } from "@contracts/landing";

const KEY_STORAGE = "moreka-studio-access";

export function getAccessKey(): string {
  return sessionStorage.getItem(KEY_STORAGE) || "";
}

export function saveAccessKey(value: string): void {
  if (value) sessionStorage.setItem(KEY_STORAGE, value);
  else sessionStorage.removeItem(KEY_STORAGE);
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`/api/studio${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      "x-app-key": getAccessKey(),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    const error = new Error(payload.error || `La solicitud falló con HTTP ${response.status}.`);
    error.name = response.status === 401 ? "Unauthorized" : "RequestError";
    throw error;
  }
  return response;
}

export async function getStudioStatus(): Promise<StudioStatus> {
  return (await request("/status")).json();
}

export async function importProduct(product: string): Promise<LandingData> {
  const response = await request("/shopify/import", { method: "POST", body: JSON.stringify({ product }) });
  const payload = (await response.json()) as { data: LandingData };
  return payload.data;
}

export async function exportLanding(data: LandingData): Promise<Blob> {
  const response = await request("/export", { method: "POST", body: JSON.stringify({ data }) });
  return response.blob();
}

export async function publishToGithub(data: LandingData, settings: PublishSettings): Promise<PublishResult> {
  const response = await request("/github/publish", {
    method: "POST",
    body: JSON.stringify({ data, settings, confirm: true }),
  });
  const payload = (await response.json()) as { result: PublishResult };
  return payload.result;
}
