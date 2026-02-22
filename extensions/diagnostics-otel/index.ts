import type { OpnamtPluginApi } from "opnamt/plugin-sdk";
import { emptyPluginConfigSchema } from "opnamt/plugin-sdk";
import { createDiagnosticsOtelService } from "./src/service.js";

const plugin = {
  id: "diagnostics-otel",
  name: "Diagnostics OpenTelemetry",
  description: "Export diagnostics events to OpenTelemetry",
  configSchema: emptyPluginConfigSchema(),
  register(api: OpnamtPluginApi) {
    api.registerService(createDiagnosticsOtelService());
  },
};

export default plugin;
