import type { OpnamtPluginApi, OpnamtPluginManifest } from "../../src/plugins/types.js";
import { createTacticalMapTool } from "./src/tools/tactical-map-tool.js";

export const manifest: OpnamtPluginManifest = {
  id: "tactical-map",
  name: "Tactical Map",
  version: "1.0.0",
  description: "Generate KML tactical map annotations for Google My Maps",
};

export function register(api: OpnamtPluginApi) {
  api.registerTool(createTacticalMapTool());
}
