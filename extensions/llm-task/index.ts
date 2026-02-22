import type { OpnamtPluginApi } from "../../src/plugins/types.js";
import { createLlmTaskTool } from "./src/llm-task-tool.js";

export default function register(api: OpnamtPluginApi) {
  api.registerTool(createLlmTaskTool(api), { optional: true });
}
