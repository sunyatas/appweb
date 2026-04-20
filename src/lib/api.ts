export interface AppSummary {
  id: string;
  slug: string;
  name: string;
  name_en?: string | null;
  tagline?: string | null;
  tagline_en?: string | null;
  icon_url?: string | null;
  accent_color?: string | null;
  package_name?: string | null;
  updated_at: number;
  latest_version?: string | null;
  latest_version_id?: string | null;
  download_count: number;
}

export interface Version {
  id: string;
  app_id: string;
  version_name: string;
  version_code?: number | null;
  min_sdk?: number | null;
  target_sdk?: number | null;
  size_bytes: number;
  sha256: string;
  changelog?: string | null;
  changelog_en?: string | null;
  is_latest: number;
  created_at: number;
  download_count: number;
}

export interface AppDetail extends AppSummary {
  description?: string | null;
  description_en?: string | null;
  source_url?: string | null;
  website_url?: string | null;
  published: number;
  versions: Version[];
}

export interface AdminConfig {
  turnstile_site_key: string;
  max_upload_bytes: number;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const isJson = res.headers.get("content-type")?.includes("application/json");
  if (!res.ok) {
    let msg = res.statusText;
    if (isJson) {
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        msg = body.error ?? body.message ?? msg;
      } catch {
        /* ignore */
      }
    }
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return (isJson ? await res.json() : (undefined as unknown)) as T;
}

export const api = {
  listApps: () => req<{ apps: AppSummary[] }>("/api/apps"),
  getApp: (slug: string) => req<AppDetail>(`/api/apps/${encodeURIComponent(slug)}`),
  config: () => req<AdminConfig>("/api/config"),
  getDownloadUrl: (versionId: string, turnstileToken: string) =>
    req<{ url: string }>(`/api/download-ticket`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ version_id: versionId, turnstile_token: turnstileToken }),
    }),

  // Admin endpoints (Cloudflare Access protects /api/admin/*)
  admin: {
    listApps: () => req<{ apps: AppDetail[] }>("/api/admin/apps"),
    createApp: (data: Partial<AppDetail>) =>
      req<{ app: AppDetail }>("/api/admin/apps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      }),
    updateApp: (id: string, data: Partial<AppDetail>) =>
      req<{ app: AppDetail }>(`/api/admin/apps/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      }),
    deleteApp: (id: string) =>
      req<{ ok: true }>(`/api/admin/apps/${id}`, { method: "DELETE" }),
    uploadIcon: (id: string, file: File) =>
      req<{ icon_url: string }>(`/api/admin/apps/${id}/icon`, {
        method: "POST",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      }),
    uploadVersion: (
      id: string,
      file: File,
      meta: {
        version_name: string;
        version_code?: number;
        min_sdk?: number;
        target_sdk?: number;
        changelog?: string;
        changelog_en?: string;
      },
      onProgress?: (percent: number) => void,
    ) =>
      new Promise<{ version: Version }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `/api/admin/apps/${id}/versions`);
        xhr.setRequestHeader("x-apk-meta", btoa(unescape(encodeURIComponent(JSON.stringify(meta)))));
        xhr.setRequestHeader("content-type", "application/vnd.android.package-archive");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && onProgress) {
            onProgress(Math.round((e.loaded / e.total) * 100));
          }
        };
        xhr.onerror = () => reject(new Error("network error"));
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error("invalid response"));
            }
          } else {
            let msg = xhr.statusText;
            try {
              const body = JSON.parse(xhr.responseText);
              msg = body.error ?? msg;
            } catch {
              /* ignore */
            }
            reject(new Error(msg || `HTTP ${xhr.status}`));
          }
        };
        xhr.send(file);
      }),
    setLatest: (versionId: string) =>
      req<{ ok: true }>(`/api/admin/versions/${versionId}/latest`, { method: "POST" }),
    deleteVersion: (versionId: string) =>
      req<{ ok: true }>(`/api/admin/versions/${versionId}`, { method: "DELETE" }),
  },
};

export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(2)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function formatDate(ts: number, lang: string): string {
  return new Date(ts).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
