import type { OpnamtPluginApi } from "../../src/plugins/types.js";
import { createCalendarTool } from "./src/tools/calendar-tool.js";
import { createGmailTool } from "./src/tools/gmail-tool.js";

const plugin = {
  id: "google-workspace",
  name: "Google Workspace",
  description: "Google Calendar (with Meet) and Gmail integration for scheduling meetings and sending emails",

  register(api: OpnamtPluginApi) {
    const pluginConfig = api.pluginConfig as Record<string, unknown> | undefined;
    const calendarEnabled = pluginConfig?.calendar !== false;
    const gmailEnabled = pluginConfig?.gmail !== false;

    // Register Calendar tool (includes Meet support)
    if (calendarEnabled) {
      api.registerTool(createCalendarTool(api));
    }

    // Register Gmail tool
    if (gmailEnabled) {
      api.registerTool(createGmailTool(api));
    }
  },
};

export default plugin;
