import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import { formatBytes } from "../lib/api";
import { parseApkFile, type ApkMetadata } from "../lib/apkParser";

interface Props {
  onPicked: (file: File, meta: ApkMetadata) => void;
  label?: string;
  hint?: string;
  accept?: string;
}

export function ApkDropZone({ onPicked, label, hint, accept = ".apk,application/vnd.android.package-archive" }: Props) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setErr(null);
    setParsing(true);
    try {
      if (!file.name.toLowerCase().endsWith(".apk")) {
        throw new Error("Only .apk files are supported");
      }
      const meta = await parseApkFile(file);
      onPicked(file, meta);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setParsing(false);
    }
  }

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setHover(true);
        }}
        onDragLeave={() => setHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setHover(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={clsx(
          "relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition",
          hover
            ? "border-brand-500 bg-brand-50/60 dark:bg-brand-500/10"
            : "border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-100/60 dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-white/25 dark:hover:bg-white/5",
          parsing && "pointer-events-none opacity-60",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            if (inputRef.current) inputRef.current.value = "";
          }}
        />

        <div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md">
          {parsing ? (
            <svg className="size-6 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M21 12a9 9 0 1 1-6.22-8.56" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12" />
              <path d="m6 9 6-6 6 6" />
              <path d="M5 21h14" />
            </svg>
          )}
        </div>

        <div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {label ?? t("admin.dz.title")}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {hint ?? t("admin.dz.hint")}
          </p>
        </div>

        {parsing && (
          <p className="text-xs text-brand-600 dark:text-brand-300">
            {t("admin.dz.parsing")}
          </p>
        )}
        {err && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{err}</p>
        )}
      </label>
    </div>
  );
}

export function ApkMetaPreview({ file, meta }: { file: File; meta: ApkMetadata }) {
  const { t } = useTranslation();
  const items: { k: string; v: string | number | undefined }[] = [
    { k: t("admin.dz.fileName"), v: file.name },
    { k: t("admin.dz.fileSize"), v: formatBytes(file.size) },
    { k: t("admin.packageName"), v: meta.package_name },
    { k: t("admin.versionName"), v: meta.version_name },
    { k: t("admin.versionCode"), v: meta.version_code },
    { k: t("admin.minSdkApi"), v: meta.min_sdk },
    { k: t("admin.targetSdkApi"), v: meta.target_sdk },
  ];
  return (
    <div className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4 text-sm dark:border-white/10 dark:bg-white/[0.02]">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 11l3 3 8-8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t("admin.dz.detected")}
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {items.map(
          (it) =>
            it.v !== undefined &&
            it.v !== "" && (
              <div key={it.k} className="flex justify-between gap-4 py-0.5">
                <dt className="text-slate-500 dark:text-slate-400">{it.k}</dt>
                <dd className="truncate text-right font-mono text-[12px] text-slate-800 dark:text-slate-200">
                  {String(it.v)}
                </dd>
              </div>
            ),
        )}
      </dl>
    </div>
  );
}
