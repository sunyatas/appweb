import { Route, Routes } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Header } from "./components/Header";
import { Home } from "./pages/Home";
import { AppDetail } from "./pages/AppDetail";
import { Admin } from "./pages/Admin";

function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="mt-16 border-t border-slate-200/60 py-8 text-center text-xs text-slate-500 dark:border-white/5 dark:text-slate-500">
      <div className="container-x">
        <span>{t("footer.made")}</span>
        <span className="mx-2">·</span>
        <span>{t("footer.deployed")}</span>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/app/:slug" element={<AppDetail />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/:appId" element={<Admin />} />
          <Route
            path="*"
            element={
              <div className="container-x py-24 text-center text-slate-500">404</div>
            }
          />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
