import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppCard } from "../components/AppCard";
import { api, type AppSummary } from "../lib/api";

export function Home() {
  const { t } = useTranslation();
  const [apps, setApps] = useState<AppSummary[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .listApps()
      .then((r) => setApps(r.apps))
      .catch((e) => setErr(String(e)));
  }, []);

  return (
    <>
      <section className="bg-hero relative overflow-hidden">
        <div
          className="absolute inset-0 -z-10 bg-grid-light opacity-60 dark:bg-grid-dark"
          style={{ backgroundSize: "24px 24px" }}
        />
        <div className="container-x py-20 sm:py-28">
          <div className="max-w-2xl">
            <span className="chip mb-4">Android · APK · nonsc</span>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              {t("hero.title")}
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-400">
              {t("hero.subtitle")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#apps" className="btn-primary">
                {t("hero.cta_browse")}
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="apps" className="container-x py-12">
        <div className="mb-6 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold tracking-tight">
            {t("home.sectionTitle")}
          </h2>
          {apps && (
            <span className="text-sm text-slate-500">
              {apps.length} {apps.length === 1 ? "app" : "apps"}
            </span>
          )}
        </div>

        {err && (
          <div className="card border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:text-rose-300">
            {err}
          </div>
        )}

        {!apps && !err && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card animate-pulse p-5">
                <div className="flex items-start gap-4">
                  <div className="size-16 rounded-2xl bg-slate-200 dark:bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-white/10" />
                    <div className="h-3 w-3/4 rounded bg-slate-200/70 dark:bg-white/5" />
                    <div className="h-3 w-2/5 rounded bg-slate-200/70 dark:bg-white/5" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {apps && apps.length === 0 && (
          <div className="card p-10 text-center text-sm text-slate-500">
            {t("home.empty")}
          </div>
        )}

        {apps && apps.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {apps.map((a) => (
              <AppCard key={a.id} app={a} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
