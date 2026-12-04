import type { Metadata } from "next";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { requireAdminPermission } from "@/features/admin/lib/guard";
import { SettingsSectionForm } from "@/features/admin/settings/components/settings-section-form";
import { SETTINGS_SECTION_META } from "@/features/admin/settings/fields";
import {
  MANAGED_SETTING_KEYS,
  SETTINGS_FIELD_KEYS,
  type SettingsSection,
} from "@/features/admin/settings/schemas";
import { getSettings } from "@/repositories/settings.repository";

export const metadata: Metadata = {
  title: "Configuración",
};

function buildDefaults(
  section: SettingsSection,
  settings: Record<string, unknown>,
): Record<string, string | boolean> {
  const defaults: Record<string, string | boolean> = {};
  const keys = SETTINGS_FIELD_KEYS[section];
  const meta = SETTINGS_SECTION_META.find((item) => item.key === section);

  for (const field of meta?.fields ?? []) {
    const settingKey = keys[field.name];
    const value = settingKey ? settings[settingKey] : undefined;
    if (field.kind === "switch") {
      defaults[field.name] = value === true;
    } else {
      defaults[field.name] = typeof value === "string" ? value : value == null ? "" : String(value);
    }
  }

  return defaults;
}

export default async function AdminSettingsPage() {
  await requireAdminPermission("settings.manage");
  const settings = await getSettings(MANAGED_SETTING_KEYS);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Configuración"
        eyebrow="Sistema"
        description="Ajustes generales del sitio guardados como SiteSetting. Cada sección valida con Zod y deja un registro de auditoría con los valores anteriores y nuevos."
      />

      <Alert variant="info">
        <AlertTitle>Cómo se guardan estos valores</AlertTitle>
        <AlertDescription>
          La configuración se guarda como JSON en <code>SiteSetting</code>. Los
          secretos (API keys de IA, credenciales externas) no se administran en
          esta pantalla: se cifran con AES-256-GCM en sus módulos correspondientes
          y nunca se muestran al cliente.
        </AlertDescription>
      </Alert>

      <Tabs defaultValue="site" className="gap-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1">
          {SETTINGS_SECTION_META.map((section) => (
            <TabsTrigger key={section.key} value={section.key} className="flex-none">
              {section.title}
            </TabsTrigger>
          ))}
        </TabsList>

        {SETTINGS_SECTION_META.map((section) => (
          <TabsContent key={section.key} value={section.key}>
            <Card>
              <CardHeader>
                <CardTitle className="text-h4">{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <SettingsSectionForm
                  section={section.key}
                  defaults={buildDefaults(section.key, settings)}
                />
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
