import { useTranslation } from "react-i18next";

export function LangToggle() {
  const { i18n } = useTranslation();
  const current = i18n.resolvedLanguage?.startsWith("zh") ? "zh" : "en";
  const next = current === "zh" ? "en" : "zh";
  return (
    <button
      type="button"
      aria-label="Switch language"
      onClick={() => void i18n.changeLanguage(next)}
      className="rounded-md px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900
                 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
    >
      {current === "zh" ? "EN" : "中"}
    </button>
  );
}
