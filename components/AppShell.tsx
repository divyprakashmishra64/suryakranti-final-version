"use client";

import { Accessibility, CircleHelp, Gift, House, Settings, TrainFront } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme";
import { auth, trips, type Session } from "@/lib/services";
import { sahayataPath } from "@/lib/services/sahayata-gateway";
import { walletPath } from "@/lib/services/wallet-upi-gateway";
import { BottomNav } from "./BottomNav";
import { Screen } from "./Screen";
import { TopBar } from "./TopBar";
import { SahayataHelpBar } from "./sahayata/SahayataHelpBar";
import { SuryaAssistant } from "./assistant/SuryaAssistant";
import { UpdateToast } from "./pwa/UpdateToast";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const InstallContext = createContext<{ prompt: InstallPrompt | null; installed: boolean }>({ prompt: null, installed: false });
const RiderSession = createContext<Session | null>(null);
const riderRoutes = ["/home", "/dashboard/leaderboard", "/dashboard/map-hub", "/dashboard/ride-connect", sahayataPath, walletPath, "/scan", "/entry-recorded", "/exit", "/manual", "/trip-result", "/trips", "/rewards", "/redeem-result", "/notifications", "/settings", "/station-map", "/ending"];
const bottomLinks = [
  ["/home", "nav.home", House],
  ["/trips", "nav.trips", TrainFront],
  ["/rewards", "nav.rewards", Gift],
  [sahayataPath, "sahayata.name", Accessibility],
  ["/help", "nav.help", CircleHelp],
  ["/settings", "nav.settings", Settings],
] as const;

export function useInstallPrompt() {
  return useContext(InstallContext);
}

export function useRiderSession() {
  const session = useContext(RiderSession);
  if (!session) throw new Error("RiderFrame is required");
  return session;
}

export function RiderFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let active = true;
    let expiryTimer: number | undefined;
    void (async () => {
      const current = await auth.getSession("rider");
      if (!active) return;
      if (!current) {
        const status = await auth.getSessionStatus("rider");
        if (active) router.replace(status === "expired" ? "/session-expired" : "/sign-in");
        return;
      }
      setSession(current);
      expiryTimer = window.setTimeout(() => router.replace("/session-expired"), Math.max(0, Date.parse(current.expiresAt) - Date.now()));
    })();
    return () => {
      active = false;
      window.clearTimeout(expiryTimer);
    };
  }, [router]);

  if (!session) return <Screen title={t("app.loading")}><p role="status">{t("app.loading")}</p></Screen>;
  return <RiderSession.Provider value={session}>{children}</RiderSession.Provider>;
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname() ?? "/";
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [hasRider, setHasRider] = useState(false);
  const staff = pathname === "/admin" || pathname.startsWith("/admin/");
  const dashboard = pathname.startsWith("/dashboard/");
  const authentication = pathname === "/sign-in" || pathname === "/session-expired";
  const rider = riderRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))
    || (hasRider && pathname === "/help");

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const markInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    const standalone = window.matchMedia("(display-mode: standalone)");
    if (standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone) markInstalled();
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", markInstalled);

    async function sync() {
      const rider = await auth.getSession("rider");
      if (rider && navigator.onLine) {
        const result = await trips.syncQueue(rider.id);
        window.dispatchEvent(new CustomEvent("suryakanti:queue-sync", { detail: result }));
      }
    }
    window.addEventListener("online", sync);
    void sync();
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("online", sync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void auth.getSession("rider").then((session) => { if (active) setHasRider(!!session); });
    return () => { active = false; };
  }, [pathname]);

  return <InstallContext.Provider value={{ prompt, installed }}>
    <div className={`app-shell ${rider ? "with-nav" : ""} ${dashboard ? "dashboard-shell" : ""}`}>
      <a href="#main-content" className="button skip-link">{t("app.skip")}</a>
      <TopBar rider={rider} staff={staff} authentication={authentication} />
      {children}
      {rider && <BottomNav label={t("nav.label")} aboveNav={pathname === sahayataPath ? <SahayataHelpBar /> : undefined}
        items={bottomLinks.map(([href, key, Icon]) => ({
        href, label: t(key), icon: <Icon size={20} />, highlight: href === sahayataPath,
      }))} />}
      {rider && <SuryaAssistant pathname={pathname} />}
      <UpdateToast />
    </div>
  </InstallContext.Provider>;
}

export function AppShell({ children }: { children: ReactNode }) {
  return <I18nProvider><ThemeProvider><Shell>{children}</Shell></ThemeProvider></I18nProvider>;
}
