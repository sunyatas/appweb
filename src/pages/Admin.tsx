import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, formatBytes, formatDate, type AppDetail as AppT, type Version } from "../lib/api";
import { ApkDropZone, ApkMetaPreview } from "../components/ApkDropZone";
import { nameFromPackage, slugFromPackage, type ApkMetadata } from "../lib/apkParser";

type AppForm = Partial<AppT> & { slug: string; name: string };

const emptyForm: AppForm = {
  slug: "",
  name: "",
  name_en: "",
  tagline: "",
  tagline_en: "",
  description: "",
  description_en: "",
  package_name: "",
  accent_color: "",
  source_url: "",
  website_url: "",
  published: 1,
};

export function Admin() {
  const { t } = useTranslation();
  const [apps, setApps] = useState<AppT[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const r = await api.admin.listApps();
      setApps(r.apps);
      setErr(null);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const selected = useMemo(
    () => apps?.find((a) => a.id === selectedId) ?? null,
    [apps, selectedId],
  );

  return (
    <div className="container-x py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">{t("admin.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("admin.subtitle")}</p>
      </header>

      {err && (
        <div className="card mb-4 border-rose-200 p-3 text-sm text-rose-700 dark:border-rose-500/30 dark:text-rose-300">
          {err}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[280px,1fr]">
        <aside className="card p-3">
          <button
            type="button"
            className="btn-primary w-full"
            onClick={() => {
              setCreating(true);
              setSelectedId(null);
            }}
          >
            + {t("admin.newApp")}
          </button>
          <div className="mt-3 space-y-1">
            {loading && <p className="p-3 text-xs text-slate-500">{t("admin.loading")}</p>}
            {!loading && apps?.length === 0 && (
              <p className="p-3 text-xs text-slate-500">{t("admin.noApps")}</p>
            )}
            {apps?.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm transition ${
                  selectedId === a.id
                    ? "bg-brand-50 text-brand-900 dark:bg-brand-500/10 dark:text-brand-100"
                    : "hover:bg-slate-100 dark:hover:bg-white/5"
                }`}
                onClick={() => {
                  setSelectedId(a.id);
                  setCreating(false);
                }}
              >
                <div
                  className="size-8 shrink-0 overflow-hidden rounded-md ring-1 ring-slate-200 dark:ring-white/10"
                  style={{ background: a.accent_color || "#3d71f2" + "22" }}
                >
                  {a.icon_url ? (
                    <img src={a.icon_url} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-xs font-bold text-slate-500">
                      {a.name.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.name}</div>
                  <div className="truncate text-[11px] text-slate-500">{a.slug}</div>
                </div>
                {a.published === 0 && <span className="chip text-[10px]">draft</span>}
              </button>
            ))}
          </div>
        </aside>

        <section>
          {creating ? (
            <NewAppFlow
              onCreated={async (app) => {
                setCreating(false);
                await refresh();
                setSelectedId(app.id);
              }}
              onCancel={() => setCreating(false)}
            />
          ) : selected ? (
            <AppPanel app={selected} onChanged={refresh} />
          ) : (
            <div className="card grid h-60 place-items-center p-8 text-sm text-slate-500">
              {t("admin.noApps")}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function AppPanel({ app, onChanged }: { app: AppT; onChanged: () => Promise<void> }) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<"edit" | "versions">("versions");

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div
          className="size-12 overflow-hidden rounded-xl ring-1 ring-slate-200 dark:ring-white/10"
          style={{ background: app.accent_color || "#3d71f2" + "22" }}
        >
          {app.icon_url ? (
            <img src={app.icon_url} alt="" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center font-semibold">
              {app.name.charAt(0)}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{app.name}</h2>
          <p className="truncate text-xs text-slate-500">/{app.slug}</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/5">
          <button
            className={`rounded-md px-3 py-1 text-sm ${mode === "versions" ? "bg-white shadow dark:bg-slate-800" : ""}`}
            onClick={() => setMode("versions")}
          >
            {t("admin.versions")}
          </button>
          <button
            className={`rounded-md px-3 py-1 text-sm ${mode === "edit" ? "bg-white shadow dark:bg-slate-800" : ""}`}
            onClick={() => setMode("edit")}
          >
            {t("admin.editApp")}
          </button>
        </div>
      </div>

      {mode === "edit" ? (
        <AppEditor
          initial={app as AppForm}
          onSaved={() => onChanged()}
          onDeleted={() => onChanged()}
          onIconUploaded={() => onChanged()}
        />
      ) : (
        <VersionsPanel app={app} onChanged={onChanged} lang={i18n.language} />
      )}
    </div>
  );
}

/**
 * New-app flow: drop an APK → auto-fill everything → single click to create app + upload first version.
 */
function NewAppFlow({
  onCreated,
  onCancel,
}: {
  onCreated: (app: AppT) => void | Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<ApkMetadata | null>(null);
  const [form, setForm] = useState<AppForm>(emptyForm);
  const [changelog, setChangelog] = useState("");
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [stage, setStage] = useState<"creating" | "uploading" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  function handlePicked(f: File, m: ApkMetadata) {
    setFile(f);
    setMeta(m);
    const pkg = m.package_name || "";
    const inferredSlug = pkg ? slugFromPackage(pkg) : form.slug;
    const inferredName = pkg ? nameFromPackage(pkg) : form.name;
    setForm((prev) => ({
      ...prev,
      package_name: pkg || prev.package_name,
      slug: prev.slug || inferredSlug,
      name: prev.name || inferredName,
    }));
    setErr(null);
  }

  function handleReset() {
    setFile(null);
    setMeta(null);
    setForm(emptyForm);
    setChangelog("");
    setPercent(0);
    setStage(null);
    setErr(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !meta) return;
    setBusy(true);
    setErr(null);
    try {
      setStage("creating");
      const createResp = await api.admin.createApp({
        slug: form.slug,
        name: form.name,
        name_en: form.name_en || null,
        tagline: form.tagline || null,
        tagline_en: form.tagline_en || null,
        description: form.description || null,
        description_en: form.description_en || null,
        package_name: form.package_name || null,
        accent_color: form.accent_color || null,
        source_url: form.source_url || null,
        website_url: form.website_url || null,
        published: form.published,
      });
      const app = createResp.app;

      setStage("uploading");
      await api.admin.uploadVersion(
        app.id,
        file,
        {
          version_name: meta.version_name || "1.0.0",
          version_code: meta.version_code,
          min_sdk: meta.min_sdk,
          target_sdk: meta.target_sdk,
          changelog: changelog || undefined,
        },
        setPercent,
      );

      await onCreated(app);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  if (!file || !meta) {
    return (
      <div className="card space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("admin.newApp")}</h2>
          <button type="button" className="btn-ghost" onClick={onCancel}>
            {t("admin.cancel")}
          </button>
        </div>
        <ApkDropZone onPicked={handlePicked} />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("admin.newApp")}</h2>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" onClick={handleReset} disabled={busy}>
            {t("admin.dz.replaceFile")}
          </button>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            {t("admin.cancel")}
          </button>
        </div>
      </div>

      <ApkMetaPreview file={file} meta={meta} />
      <p className="text-xs text-slate-500 dark:text-slate-400">{t("admin.dz.nextSteps")}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("admin.name") + " *"}>
          <input
            className="input"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label={t("admin.slug") + " *"} hint={meta.package_name ? t("admin.dz.autoFilled") : undefined}>
          <input
            className="input font-mono"
            required
            pattern="[a-z0-9][-a-z0-9]{0,63}"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
        </Field>
        <Field label={t("admin.packageName")} hint={t("admin.dz.autoFilled")}>
          <input
            className="input font-mono"
            value={form.package_name || ""}
            onChange={(e) => setForm({ ...form, package_name: e.target.value })}
          />
        </Field>
        <Field label={t("admin.tagline")}>
          <input
            className="input"
            value={form.tagline || ""}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
          />
        </Field>
      </div>

      <Field label={t("admin.description")}>
        <textarea
          className="input font-mono"
          rows={4}
          value={form.description || ""}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>

      <Field label={t("admin.changelog")}>
        <textarea
          className="input font-mono"
          rows={3}
          placeholder="v1.0.0 初始发布"
          value={changelog}
          onChange={(e) => setChangelog(e.target.value)}
        />
      </Field>

      {busy && stage && (
        <div>
          <p className="mb-1 text-xs text-slate-500">
            {stage === "creating"
              ? t("admin.dz.creating")
              : t("admin.dz.uploading", { percent })}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/5">
            <div
              className="h-full bg-brand-500 transition-all"
              style={{ width: stage === "uploading" ? `${percent}%` : "30%" }}
            />
          </div>
        </div>
      )}
      {err && (
        <p className="rounded-md border border-rose-300 bg-rose-50 p-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {err}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary" disabled={busy || !form.slug || !form.name}>
          {busy ? t("admin.dz.uploading", { percent }) : t("admin.dz.uploadAndCreate")}
        </button>
      </div>
    </form>
  );
}

function AppEditor({
  initial,
  onSaved,
  onCancel,
  onDeleted,
  onIconUploaded,
}: {
  initial: AppForm;
  onSaved: (a: AppT) => void | Promise<void>;
  onCancel?: () => void;
  onDeleted?: () => void | Promise<void>;
  onIconUploaded?: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const isNew = !("id" in initial) || !initial.id;
  const [form, setForm] = useState<AppForm>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const iconInput = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const payload: Partial<AppT> = {
        ...form,
        published: form.published ? 1 : 0,
      };
      const res = isNew
        ? await api.admin.createApp(payload)
        : await api.admin.updateApp(initial.id!, payload);
      await onSaved(res.app);
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function uploadIcon(file: File) {
    if (!initial.id) return;
    setBusy(true);
    try {
      await api.admin.uploadIcon(initial.id, file);
      await onIconUploaded?.();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!initial.id) return;
    if (!window.confirm(t("admin.confirmDeleteApp"))) return;
    setBusy(true);
    try {
      await api.admin.deleteApp(initial.id);
      await onDeleted?.();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-6 p-6">
      <h2 className="text-lg font-semibold">
        {isNew ? t("admin.newApp") : t("admin.editApp")}
      </h2>

      {err && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {err}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("admin.name") + " *"}>
          <input
            className="input"
            required
            value={form.name || ""}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <Field label={t("admin.name_en")}>
          <input
            className="input"
            value={form.name_en || ""}
            onChange={(e) => setForm({ ...form, name_en: e.target.value })}
          />
        </Field>
        <Field label={t("admin.slug") + " *"}>
          <input
            className="input font-mono"
            required
            pattern="[a-z0-9][-a-z0-9]{0,63}"
            placeholder="my-app"
            value={form.slug || ""}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
        </Field>
        <Field label={t("admin.packageName")}>
          <input
            className="input font-mono"
            placeholder="com.nonsc.app"
            value={form.package_name || ""}
            onChange={(e) => setForm({ ...form, package_name: e.target.value })}
          />
        </Field>
        <Field label={t("admin.tagline")}>
          <input
            className="input"
            value={form.tagline || ""}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
          />
        </Field>
        <Field label={t("admin.tagline_en")}>
          <input
            className="input"
            value={form.tagline_en || ""}
            onChange={(e) => setForm({ ...form, tagline_en: e.target.value })}
          />
        </Field>
        <Field label={t("admin.accentColor")}>
          <input
            className="input font-mono"
            placeholder="#3d71f2"
            value={form.accent_color || ""}
            onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
          />
        </Field>
        <Field label={t("admin.sourceUrl")}>
          <input
            className="input"
            type="url"
            value={form.source_url || ""}
            onChange={(e) => setForm({ ...form, source_url: e.target.value })}
          />
        </Field>
        <Field label={t("admin.websiteUrl")}>
          <input
            className="input"
            type="url"
            value={form.website_url || ""}
            onChange={(e) => setForm({ ...form, website_url: e.target.value })}
          />
        </Field>
        <Field label={t("admin.published")}>
          <label className="mt-2 inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={!!form.published}
              onChange={(e) => setForm({ ...form, published: e.target.checked ? 1 : 0 })}
            />
            {t("admin.published")}
          </label>
        </Field>
      </div>

      <Field label={t("admin.description")}>
        <textarea
          className="input font-mono"
          rows={6}
          value={form.description || ""}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>

      <Field label={t("admin.description_en")}>
        <textarea
          className="input font-mono"
          rows={6}
          value={form.description_en || ""}
          onChange={(e) => setForm({ ...form, description_en: e.target.value })}
        />
      </Field>

      {!isNew && (
        <div>
          <label className="label">{t("admin.iconFile")}</label>
          <div className="flex items-center gap-3">
            <input
              ref={iconInput}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadIcon(f);
              }}
            />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => iconInput.current?.click()}
            >
              {t("admin.uploadIcon")}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={busy} type="submit">
          {t("admin.save")}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            {t("admin.cancel")}
          </button>
        )}
        {!isNew && (
          <button type="button" className="btn-danger ml-auto" onClick={handleDelete}>
            {t("admin.delete")}
          </button>
        )}
      </div>
    </form>
  );
}

function VersionsPanel({
  app,
  onChanged,
  lang,
}: {
  app: AppT;
  onChanged: () => Promise<void>;
  lang: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <VersionUploader app={app} onUploaded={onChanged} />
      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-500">
          {t("admin.versions")} ({app.versions.length})
        </h3>
        {app.versions.length === 0 ? (
          <p className="p-3 text-sm text-slate-500">—</p>
        ) : (
          <ul className="space-y-2">
            {app.versions.map((v) => (
              <VersionRow key={v.id} v={v} onChanged={onChanged} lang={lang} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function VersionRow({
  v,
  onChanged,
  lang,
}: {
  v: Version;
  onChanged: () => Promise<void>;
  lang: string;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function setLatest() {
    setBusy(true);
    try {
      await api.admin.setLatest(v.id);
      await onChanged();
    } finally {
      setBusy(false);
    }
  }
  async function doDelete() {
    if (!window.confirm(t("admin.confirmDeleteVersion"))) return;
    setBusy(true);
    try {
      await api.admin.deleteVersion(v.id);
      await onChanged();
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200/70 p-3 text-sm dark:border-white/5">
      <span className="font-mono font-semibold">v{v.version_name}</span>
      {v.is_latest === 1 && (
        <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-200">
          latest
        </span>
      )}
      <span className="text-xs text-slate-500">{formatBytes(v.size_bytes)}</span>
      <span className="text-xs text-slate-500">{formatDate(v.created_at, lang)}</span>
      <span className="text-xs text-slate-500">{v.download_count} ↓</span>
      <code className="ml-2 truncate text-[10px] text-slate-400">{v.sha256.slice(0, 12)}…</code>
      <div className="ml-auto flex gap-2">
        {v.is_latest !== 1 && (
          <button className="btn-ghost" disabled={busy} onClick={setLatest}>
            {t("admin.setLatest")}
          </button>
        )}
        <button className="btn-danger" disabled={busy} onClick={doDelete}>
          {t("admin.deleteVersion")}
        </button>
      </div>
    </li>
  );
}

/**
 * Version uploader for existing apps — drop-zone driven, auto-fills version fields.
 */
function VersionUploader({ app, onUploaded }: { app: AppT; onUploaded: () => Promise<void> }) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<ApkMetadata | null>(null);
  const [changelog, setChangelog] = useState("");
  const [changelogEn, setChangelogEn] = useState("");
  const [overrides, setOverrides] = useState<{ version_name?: string; version_code?: string; min_sdk?: string; target_sdk?: string }>({});
  const [percent, setPercent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function handlePicked(f: File, m: ApkMetadata) {
    setFile(f);
    setMeta(m);
    setDone(false);
    setErr(null);
    setPercent(0);
    if (m.package_name && app.package_name && m.package_name !== app.package_name) {
      setErr(
        `⚠ Package mismatch: this APK is "${m.package_name}" but this app's package is "${app.package_name}"`,
      );
    }
  }

  function reset() {
    setFile(null);
    setMeta(null);
    setOverrides({});
    setChangelog("");
    setChangelogEn("");
    setPercent(0);
    setErr(null);
    setDone(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !meta) return;
    setBusy(true);
    setErr(null);
    try {
      const versionName = overrides.version_name || meta.version_name || "";
      if (!versionName) throw new Error("missing version name");
      await api.admin.uploadVersion(
        app.id,
        file,
        {
          version_name: versionName,
          version_code: overrides.version_code ? Number(overrides.version_code) : meta.version_code,
          min_sdk: overrides.min_sdk ? Number(overrides.min_sdk) : meta.min_sdk,
          target_sdk: overrides.target_sdk ? Number(overrides.target_sdk) : meta.target_sdk,
          changelog: changelog || undefined,
          changelog_en: changelogEn || undefined,
        },
        setPercent,
      );
      setDone(true);
      reset();
      await onUploaded();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4 p-6">
      <h3 className="text-base font-semibold">{t("admin.uploadVersion")}</h3>

      {!file || !meta ? (
        <ApkDropZone onPicked={handlePicked} />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ApkMetaPreview file={file} meta={meta} />
          {err && (
            <p className="rounded-md border border-rose-300 bg-rose-50 p-2 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              {err}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("admin.versionName") + " *"} hint={meta.version_name ? t("admin.dz.autoFilled") : undefined}>
              <input
                className="input"
                required
                defaultValue={meta.version_name || ""}
                onChange={(e) => setOverrides({ ...overrides, version_name: e.target.value })}
              />
            </Field>
            <Field label={t("admin.versionCode")} hint={meta.version_code != null ? t("admin.dz.autoFilled") : undefined}>
              <input
                className="input"
                type="number"
                defaultValue={meta.version_code ?? ""}
                onChange={(e) => setOverrides({ ...overrides, version_code: e.target.value })}
              />
            </Field>
            <Field label={t("admin.minSdkApi")} hint={meta.min_sdk != null ? t("admin.dz.autoFilled") : undefined}>
              <input
                className="input"
                type="number"
                defaultValue={meta.min_sdk ?? ""}
                onChange={(e) => setOverrides({ ...overrides, min_sdk: e.target.value })}
              />
            </Field>
            <Field label={t("admin.targetSdkApi")} hint={meta.target_sdk != null ? t("admin.dz.autoFilled") : undefined}>
              <input
                className="input"
                type="number"
                defaultValue={meta.target_sdk ?? ""}
                onChange={(e) => setOverrides({ ...overrides, target_sdk: e.target.value })}
              />
            </Field>
          </div>

          <Field label={t("admin.changelog")}>
            <textarea
              className="input font-mono"
              rows={3}
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
            />
          </Field>
          <Field label={t("admin.changelog_en")}>
            <textarea
              className="input font-mono"
              rows={3}
              value={changelogEn}
              onChange={(e) => setChangelogEn(e.target.value)}
            />
          </Field>

          {busy && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/5">
              <div className="h-full bg-brand-500 transition-all" style={{ width: `${percent}%` }} />
            </div>
          )}
          {done && !err && <p className="text-sm text-emerald-600">{t("admin.uploadOk")}</p>}

          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? t("admin.uploading", { percent }) : t("admin.dz.uploadVersionNow")}
            </button>
            <button type="button" className="btn-ghost" onClick={reset} disabled={busy}>
              {t("admin.dz.replaceFile")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label className="label flex items-center gap-2">
        <span>{label}</span>
        {hint && <span className="text-[10px] font-normal text-brand-600 dark:text-brand-300">{hint}</span>}
      </label>
      {children}
    </div>
  );
}
