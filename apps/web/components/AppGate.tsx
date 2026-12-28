"use client";
import { useActiveApps, type AppId } from "@/lib/apps";
import { Link } from "./Link";
import { TabPage } from "./TabPage";
import { useT } from "@/lib/i18n";
import { LOCAL } from "@/locales/local";
import { CHROME } from "@/locales/chrome";
export function AppGate({
  id,
  title,
  children,
}: {
  id: AppId;
  title: string;
  children: React.ReactNode;
}) {
  const enabled = useActiveApps();
  const t = useT(CHROME),
    l = useT(LOCAL);
  return enabled.includes(id) ? (
    children
  ) : (
    <TabPage title={title}>
      <div className="mt-8 text-sm" data-app-gate={id}>
        {l("hidden")}{" "}
        <Link className="underline" href="/settings/apps">
          {t("settings")} → {l("apps")}
        </Link>
      </div>
    </TabPage>
  );
}
