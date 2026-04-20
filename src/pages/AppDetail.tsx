import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  api,
  formatBytes,
  formatDate,
  type AdminConfig,
  type AppDetail as AppDetailT,
  type Version,
} from "../lib/api";
import { Markdown } from "../components/Markdown";
import { Turnstile } from "../components/Turnstile";

function useLocalizedText(app: AppDetailT | null) {
  const { i18n } = useTranslation();
  if (!app) return { name: "", tagline: "", description: "" };
  const en = i18n.language.startsWith("en");
  return {
    name: en ? app.name_en || app.name : app.name,
    tagline: en ? app.tagline_en || app.tagline : app.tagline || app.tagline_en,
    description: en
      ? app.description_en || app.description || ""
      : app.description || app.description_en || "",
  };
}

function changelogText(v: Version, lang: string) {
  const en = lang.startsWith("en");
  return en ? v.changelog_en || v.changelog || "" : v.changelog || v.changelog_en || "";
}

export function AppDetail() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const [app, setApp] = useState<AppDetailT | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cfg, setCfg] = useState<AdminConfig | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  useEffect(() => {
    setApp(null);
    setErr(null);
    api.getApp(slug).then(setApp).catch((e) => setErr(String(e)));
    api.config().then(setCfg).catch(() => undefined);
  }, [slug]);

  const text = useLocalizedText(app);

  if (err) {
    return (
      <div className="container-x py-24 text-center">
        <p className="text-slate-500">{t("detail.notFound")}</p>
        <Link to="/" className="mt-4 inline-block text-brand-600 hover:underline">
          ← {t("detail.back")}
        </Link>
      </div>
    );
  }
  if (!app) {
    return (
      <div className="container-x py-24">
        <div className="card mx-auto h-40 max-w-3xl animate-pulse" />
      </div>
    );
  }

  const latest = app.versions.find((v) => v.is_latest === 1) ?? app.versions[0];
  const targetVersion =
    app.versions.find((v) => v.id === selectedVersionId) ?? latest ?? null;
  const accent = app.accent_color || "#3d71f2";

  async function handleDownload() {
    if (!targetVersion || !token) return;
    setBusy(true);
    try {
      const { url } = await api.getDownloadUrl(targetVersion.id, token);
      window.location.href = url;
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-x py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600 dark:text-slate-400"
      >
        ← {t("detail.back")}
      </Link>

      <header
        className="mt-4 overflow-hidden rounded-3xl border border-slate-200/70 p-8 dark:border-white/5"
        style={{
          background: `linear-gradient(135deg, ${accent}18, transparent 60%)`,
        }}
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div
            className="size-24 shrink-0 overflow-hidden rounded-3xl ring-1 ring-slate-200/70 dark:ring-white/10"
            style={{ background: `linear-gradient(135deg, ${accent}33, ${accent}08)` }}
          >
            {app.icon_url ? (
              <img src={app.icon_url} alt="" className="size-full object-cover" />
            ) : (
              <div
                className="grid size-full place-items-center text-3xl font-bold"
                style={{ color: accent }}
              >
                {text.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {text.name}
            </h1>
            {text.tagline && (
              <p className="mt-2 text-slate-600 dark:text-slate-300">{text.tagline}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {app.package_name && (
                <span className="chip font-mono">{app.package_name}</span>
              )}
              {latest && (
                <span className="chip">
                  {t("detail.latestVersion")}: v{latest.version_name}
                </span>
              )}
              <span className="chip">
                {t("detail.downloads")}: {app.download_count}
              </span>
              {app.source_url && (
                <a className="chip hover:text-brand-600" href={app.source_url} target="_blank" rel="noreferrer">
                  {t("detail.source")} ↗
                </a>
              )}
              {app.website_url && (
                <a className="chip hover:text-brand-600" href={app.website_url} target="_blank" rel="noreferrer">
                  {t("detail.website")} ↗
                </a>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {text.description && (
            <section className="card p-6">
              <Markdown source={text.description} />
            </section>
          )}

          <section className="card p-6">
            <h2 className="mb-4 text-lg font-semibold">{t("detail.allVersions")}</h2>
            {app.versions.length === 0 ? (
              <p className="text-sm text-slate-500">—</p>
            ) : (
              <ul className="space-y-4">
                {app.versions.map((v) => {
                  const cl = changelogText(v, i18n.language);
                  const active = (selectedVersionId ?? latest?.id) === v.id;
                  return (
                    <li
                      key={v.id}
                      className={`rounded-xl border p-4 transition ${
                        active
                          ? "border-brand-300 bg-brand-50/50 dark:border-brand-500/40 dark:bg-brand-500/5"
                          : "border-slate-200/70 hover:border-slate-300 dark:border-white/5 dark:hover:border-white/10"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedVersionId(v.id)}
                          className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-white"
                        >
                          v{v.version_name}
                        </button>
                        {v.is_latest === 1 && (
                          <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200">
                            {t("home.latest")}
                          </span>
                        )}
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDate(v.created_at, i18n.language)}
                        </span>
                        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
                          {formatBytes(v.size_bytes)} · {v.download_count} ↓
                        </span>
                      </div>
                      {cl ? (
                        <div className="mt-2">
                          <Markdown source={cl} />
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-slate-500">{t("detail.noChangelog")}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h3 className="text-base font-semibold">{t("detail.downloadApk")}</h3>
            {targetVersion ? (
              <>
                <p className="mt-1 text-sm text-slate-500">
                  v{targetVersion.version_name} · {formatBytes(targetVersion.size_bytes)}
                </p>
                <div className="mt-4">
                  {cfg?.turnstile_site_key ? (
                    <Turnstile siteKey={cfg.turnstile_site_key} onVerify={setToken} />
                  ) : (
                    <p className="text-xs text-rose-600">Turnstile site key is missing.</p>
                  )}
                </div>
                <button
                  className="btn-primary mt-4 w-full"
                  disabled={!token || busy}
                  onClick={handleDownload}
                >
                  {busy ? t("detail.downloading") : `${t("detail.downloadApk")} v${targetVersion.version_name}`}
                </button>
                <p className="mt-2 text-xs text-slate-500">{t("detail.verifyTip")}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">—</p>
            )}
          </section>

          <section className="card p-6">
            <h3 className="text-base font-semibold">{t("detail.info")}</h3>
            <dl className="mt-3 space-y-2 text-sm">
              {targetVersion && (
                <>
                  <Row k={t("detail.size")} v={formatBytes(targetVersion.size_bytes)} />
                  {targetVersion.min_sdk != null && (
                    <Row k={t("detail.minSdk")} v={String(targetVersion.min_sdk)} />
                  )}
                  {targetVersion.target_sdk != null && (
                    <Row k={t("detail.targetSdk")} v={String(targetVersion.target_sdk)} />
                  )}
                  <Row
                    k={t("detail.releasedAt")}
                    v={formatDate(targetVersion.created_at, i18n.language)}
                  />
                  <Row k={t("detail.sha256")} v={<code className="break-all font-mono text-[11px]">{targetVersion.sha256}</code>} />
                </>
              )}
              {app.package_name && (
                <Row
                  k={t("detail.packageName")}
                  v={<code className="font-mono text-xs">{app.package_name}</code>}
                />
              )}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <dt className="w-24 shrink-0 text-slate-500 dark:text-slate-400">{k}</dt>
      <dd className="min-w-0 flex-1 text-slate-800 dark:text-slate-200">{v}</dd>
    </div>
  );
}
