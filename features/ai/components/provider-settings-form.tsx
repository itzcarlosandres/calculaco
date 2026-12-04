"use client";

import { useActionState, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";

import {
  clearApiKeyAction,
  saveProviderAction,
  testConnectionAction,
} from "@/features/ai/actions/settings";
import { formatDateTime } from "@/features/ai/format";
import {
  EMPTY_AI_ACTION_STATE,
  type AiActionState,
} from "@/features/ai/types";
import type { AIPricing } from "@/lib/ai/budget";
import type { AIProviderAdminView } from "@/lib/ai/settings";

/**
 * Configuración del proveedor de IA.
 *
 * La API key llega al servidor y se cifra allí; la UI solo muestra `****1234`.
 * Las tarifas de referencia son opcionales: sin ellas el costo registrado es 0
 * y así se informa (no se inventan precios).
 */

type Props = {
  provider: AIProviderAdminView;
  pricing: AIPricing | null;
};

function StateAlert({ state }: { state: AiActionState }) {
  if (state.status === "idle" || !state.message) return null;

  const variant =
    state.status === "success"
      ? "success"
      : state.status === "warning"
        ? "warning"
        : "destructive";

  return (
    <Alert variant={variant}>
      <AlertTitle>
        {state.status === "success"
          ? "Guardado"
          : state.status === "warning"
            ? "Atención"
            : "Error"}
      </AlertTitle>
      <AlertDescription>{state.message}</AlertDescription>
    </Alert>
  );
}

export function ProviderSettingsForm({ provider, pricing }: Props) {
  const [saveState, saveAction, savePending] = useActionState(
    saveProviderAction,
    EMPTY_AI_ACTION_STATE,
  );
  const [testState, testAction, testPending] = useActionState(
    testConnectionAction,
    EMPTY_AI_ACTION_STATE,
  );
  const [clearState, clearAction, clearPending] = useActionState(
    clearApiKeyAction,
    EMPTY_AI_ACTION_STATE,
  );
  const [confirmClear, setConfirmClear] = useState(false);

  const errorFor = (key: string): string | undefined =>
    saveState.fieldErrors?.[key];

  return (
    <div className="grid gap-8">
      <StateAlert state={saveState} />

      <form action={saveAction} className="grid gap-8" noValidate>
        <FormFieldset
          legend="Credenciales"
          description="La clave se guarda cifrada con AES-256-GCM y nunca se devuelve al navegador."
        >
          <FormField
            id="apiKey"
            label="API key de DeepSeek"
            description={
              provider.hasApiKey
                ? `Clave actual: ${provider.apiKeyMasked ?? "configurada"}. Deja el campo vacío para conservarla.`
                : "No hay una API key configurada. Sin ella la IA no se ejecuta."
            }
            error={errorFor("apiKey")}
          >
            <Input
              name="apiKey"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              placeholder={
                provider.hasApiKey ? (provider.apiKeyMasked ?? "••••") : "sk-…"
              }
            />
          </FormField>
        </FormFieldset>

        <Separator />

        <FormFieldset
          legend="Conexión"
          description="Endpoint compatible con la API de chat completions de OpenAI."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="baseUrl"
              label="URL base"
              description="Debe empezar por https:// (o http:// en redes locales)."
              error={errorFor("baseUrl")}
              required
            >
              <Input
                name="baseUrl"
                type="url"
                defaultValue={provider.baseUrl}
                placeholder="https://api.deepseek.com"
                required
              />
            </FormField>

            <FormField
              id="model"
              label="Modelo"
              description="Identificador del modelo que acepta el proveedor."
              error={errorFor("model")}
              required
            >
              <Input
                name="model"
                defaultValue={provider.model}
                list="ai-model-options"
                required
              />
            </FormField>

            <FormField
              id="temperature"
              label="Temperatura (0 a 2)"
              description="Valores bajos producen respuestas más deterministas."
              error={errorFor("temperature")}
            >
              <Input
                name="temperature"
                type="number"
                min={0}
                max={2}
                step={0.1}
                defaultValue={provider.temperature ?? 0.7}
                inputMode="decimal"
              />
            </FormField>

            <FormField
              id="maxTokens"
              label="Máximo de tokens de salida"
              error={errorFor("maxTokens")}
            >
              <Input
                name="maxTokens"
                type="number"
                min={64}
                max={32768}
                step={1}
                defaultValue={provider.maxTokens}
                inputMode="numeric"
              />
            </FormField>

            <FormField
              id="timeoutMs"
              label="Tiempo de espera (ms)"
              error={errorFor("timeoutMs")}
            >
              <Input
                name="timeoutMs"
                type="number"
                min={5000}
                max={300000}
                step={1000}
                defaultValue={provider.timeoutMs}
                inputMode="numeric"
              />
            </FormField>

            <FormField
              id="maxRetries"
              label="Reintentos ante errores transitorios"
              description="Solo se reintenta en 429, 5xx y timeout."
              error={errorFor("maxRetries")}
            >
              <Input
                name="maxRetries"
                type="number"
                min={0}
                max={5}
                step={1}
                defaultValue={provider.maxRetries}
                inputMode="numeric"
              />
            </FormField>
          </div>

          <datalist id="ai-model-options">
            <option value="deepseek-chat" />
            <option value="deepseek-reasoner" />
          </datalist>
        </FormFieldset>

        <Separator />

        <FormFieldset
          legend="Presupuesto y tarifas de referencia"
          description="Los presupuestos se comparan con la suma de AIUsage.costUsd del día y del mes en hora de Colombia. Las tarifas son opcionales: si las dejas vacías, el costo registrado será 0 y la UI lo indicará."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="dailyBudgetUsd"
              label="Presupuesto diario (USD)"
              description="Vacío = sin límite diario."
              error={errorFor("dailyBudgetUsd")}
            >
              <Input
                name="dailyBudgetUsd"
                type="number"
                min={0}
                step={0.01}
                defaultValue={provider.dailyBudgetUsd ?? ""}
                inputMode="decimal"
              />
            </FormField>

            <FormField
              id="monthlyBudgetUsd"
              label="Presupuesto mensual (USD)"
              description="Vacío = sin límite mensual."
              error={errorFor("monthlyBudgetUsd")}
            >
              <Input
                name="monthlyBudgetUsd"
                type="number"
                min={0}
                step={0.01}
                defaultValue={provider.monthlyBudgetUsd ?? ""}
                inputMode="decimal"
              />
            </FormField>

            <FormField
              id="pricingInputPer1MUsd"
              label="Tarifa de entrada (USD por 1M tokens)"
              description="Tarifa de referencia que publique el proveedor."
              error={errorFor("pricingInputPer1MUsd")}
            >
              <Input
                name="pricingInputPer1MUsd"
                type="number"
                min={0}
                step={0.0001}
                defaultValue={pricing?.inputPer1MUsd ?? ""}
                inputMode="decimal"
              />
            </FormField>

            <FormField
              id="pricingOutputPer1MUsd"
              label="Tarifa de salida (USD por 1M tokens)"
              description="Si configuras una tarifa, configura también la otra."
              error={errorFor("pricingOutputPer1MUsd")}
            >
              <Input
                name="pricingOutputPer1MUsd"
                type="number"
                min={0}
                step={0.0001}
                defaultValue={pricing?.outputPer1MUsd ?? ""}
                inputMode="decimal"
              />
            </FormField>
          </div>
        </FormFieldset>

        <Separator />

        <div className="flex flex-wrap items-start gap-3">
          <Switch
            id="isEnabled"
            name="isEnabled"
            defaultChecked={provider.isEnabled}
            aria-describedby="isEnabled-description"
          />
          <div className="grid gap-1">
            <Label htmlFor="isEnabled">Habilitar generación con IA</Label>
            <p
              id="isEnabled-description"
              className="text-small text-muted-foreground"
            >
              Con el interruptor apagado, los trabajos permanecen en cola y el
              worker no llama al proveedor.
            </p>
          </div>
        </div>

        <div>
          <Button type="submit" disabled={savePending}>
            {savePending ? "Guardando…" : "Guardar configuración"}
          </Button>
        </div>
      </form>

      <Separator />

      <section className="grid gap-3" aria-labelledby="test-connection-title">
        <div className="grid gap-1">
          <h3 id="test-connection-title" className="text-h4 font-semibold">
            Probar conexión
          </h3>
          <p className="text-small text-muted-foreground">
            Hace una llamada mínima real al proveedor. Sin API key no se llama a
            la red y se registra el estado en la base de datos.
            {provider.lastCheckAt
              ? ` Última comprobación: ${formatDateTime(provider.lastCheckAt)}.`
              : ""}
          </p>
          {provider.lastCheckOk !== null ? (
            <p className="text-small text-muted-foreground">
              Resultado anterior:{" "}
              {provider.lastCheckOk ? "conexión correcta" : "falló"}
              {provider.lastCheckMessage ? ` — ${provider.lastCheckMessage}` : ""}
            </p>
          ) : null}
        </div>

        <form action={testAction} className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={testPending}>
            {testPending ? "Probando…" : "Probar conexión"}
          </Button>
          <p className="text-small text-muted-foreground" role="status" aria-live="polite">
            {testState.status !== "idle" ? testState.message : ""}
          </p>
        </form>

        {testState.connection?.ok ? (
          <Alert variant="success">
            <AlertTitle>Conexión verificada</AlertTitle>
            <AlertDescription>
              Latencia: {testState.connection.latencyMs ?? "—"} ms · Modelo:{" "}
              {testState.connection.model ?? "—"}
              {testState.connection.sample
                ? ` · Respuesta: ${testState.connection.sample}`
                : ""}
            </AlertDescription>
          </Alert>
        ) : null}
      </section>

      {provider.hasApiKey ? (
        <>
          <Separator />
          <section className="grid gap-3" aria-labelledby="clear-key-title">
            <div className="grid gap-1">
              <h3 id="clear-key-title" className="text-h4 font-semibold">
                Eliminar API key
              </h3>
              <p className="text-small text-muted-foreground">
                Borra la clave cifrada y deshabilita el proveedor. Los trabajos
                en cola no se pierden.
              </p>
            </div>

            <StateAlert state={clearState} />

            <form action={clearAction} className="flex flex-wrap items-center gap-2">
              {confirmClear ? (
                <>
                  <p className="text-small font-medium text-foreground">
                    ¿Confirmas que quieres eliminar la API key?
                  </p>
                  <Button type="submit" variant="destructive" disabled={clearPending}>
                    {clearPending ? "Eliminando…" : "Sí, eliminar"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancelar
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmClear(true)}
                >
                  Eliminar API key
                </Button>
              )}
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
