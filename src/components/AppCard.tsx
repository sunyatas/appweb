import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AppSummary } from "../lib/api";
import clsx from "clsx";

export function AppCard({ app }: { app: AppSummary }) {
  const { t, i18n } = useTranslation();
  const name = i18n.language.startsWith("en") ? app.name_en || app.name : app.name;
  const tagline = i18n.language.startsWith("en")
    ? app.tagline_en || app.tagline
    : app.tagline || app.tagline_en;
  const accent = app.accent_color || "#3d71f2";

  return (
    <Link
      to={`/app/${app.slug}`}
      className="group relative block overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5
                 shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg
                 dark:border-white/5 dark:bg-slate-900/70 dark:shadow-card-dark dark:hover:border-brand-500/40"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100"
        style={{
          background: `radial-gradient(600px circle at var(--x,50%) var(--y,50%), ${accent}18, transparent 40%)`,
        }}
      />
      <div className="flex items-start gap-4">
        <div
          className="size-16 shrink-0 overflow-hidden rounded-2xl ring-1 ring-slate-200/70 dark:ring-white/10"
          style={{ background: `linear-gradient(135deg, ${accent}22, ${accent}05)` }}
        >
          {app.icon_url ? (
            <img
              src={app.icon_url}
              alt=""
              className="size-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="grid size-full place-items-center text-lg font-bold" style={{ color: accent }}>
              {name.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
              {name}
            </h3>
            {app.latest_version && (
              <span className={clsx("chip", "font-mono text-[11px]")}>v{app.latest_version}</span>
            )}
          </div>
          {tagline && (
            <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
              {tagline}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="chip">{t("home.apkBadge")}</span>
            {app.package_name && (
              <span className="chip font-mono">{app.package_name}</span>
            )}
            <span className="ml-auto text-xs text-slate-500 dark:text-slate-500">
              {t("home.downloads_other", { count: app.download_count })}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
