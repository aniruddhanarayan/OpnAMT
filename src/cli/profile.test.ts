import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatCliCommand } from "./command-format.js";
import { applyCliProfileEnv, parseCliProfileArgs } from "./profile.js";

describe("parseCliProfileArgs", () => {
  it("leaves gateway --dev for subcommands", () => {
    const res = parseCliProfileArgs([
      "node",
      "opnamt",
      "gateway",
      "--dev",
      "--allow-unconfigured",
    ]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBeNull();
    expect(res.argv).toEqual(["node", "opnamt", "gateway", "--dev", "--allow-unconfigured"]);
  });

  it("still accepts global --dev before subcommand", () => {
    const res = parseCliProfileArgs(["node", "opnamt", "--dev", "gateway"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("dev");
    expect(res.argv).toEqual(["node", "opnamt", "gateway"]);
  });

  it("parses --profile value and strips it", () => {
    const res = parseCliProfileArgs(["node", "opnamt", "--profile", "work", "status"]);
    if (!res.ok) {
      throw new Error(res.error);
    }
    expect(res.profile).toBe("work");
    expect(res.argv).toEqual(["node", "opnamt", "status"]);
  });

  it("rejects missing profile value", () => {
    const res = parseCliProfileArgs(["node", "opnamt", "--profile"]);
    expect(res.ok).toBe(false);
  });

  it("rejects combining --dev with --profile (dev first)", () => {
    const res = parseCliProfileArgs(["node", "opnamt", "--dev", "--profile", "work", "status"]);
    expect(res.ok).toBe(false);
  });

  it("rejects combining --dev with --profile (profile first)", () => {
    const res = parseCliProfileArgs(["node", "opnamt", "--profile", "work", "--dev", "status"]);
    expect(res.ok).toBe(false);
  });
});

describe("applyCliProfileEnv", () => {
  it("fills env defaults for dev profile", () => {
    const env: Record<string, string | undefined> = {};
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    const expectedStateDir = path.join("/home/peter", ".opnamt-dev");
    expect(env.OPNAMT_PROFILE).toBe("dev");
    expect(env.OPNAMT_STATE_DIR).toBe(expectedStateDir);
    expect(env.OPNAMT_CONFIG_PATH).toBe(path.join(expectedStateDir, "opnamt.json"));
    expect(env.OPNAMT_GATEWAY_PORT).toBe("19001");
  });

  it("does not override explicit env values", () => {
    const env: Record<string, string | undefined> = {
      OPNAMT_STATE_DIR: "/custom",
      OPNAMT_GATEWAY_PORT: "19099",
    };
    applyCliProfileEnv({
      profile: "dev",
      env,
      homedir: () => "/home/peter",
    });
    expect(env.OPNAMT_STATE_DIR).toBe("/custom");
    expect(env.OPNAMT_GATEWAY_PORT).toBe("19099");
    expect(env.OPNAMT_CONFIG_PATH).toBe(path.join("/custom", "opnamt.json"));
  });
});

describe("formatCliCommand", () => {
  it("returns command unchanged when no profile is set", () => {
    expect(formatCliCommand("opnamt doctor --fix", {})).toBe("opnamt doctor --fix");
  });

  it("returns command unchanged when profile is default", () => {
    expect(formatCliCommand("opnamt doctor --fix", { OPNAMT_PROFILE: "default" })).toBe(
      "opnamt doctor --fix",
    );
  });

  it("returns command unchanged when profile is Default (case-insensitive)", () => {
    expect(formatCliCommand("opnamt doctor --fix", { OPNAMT_PROFILE: "Default" })).toBe(
      "opnamt doctor --fix",
    );
  });

  it("returns command unchanged when profile is invalid", () => {
    expect(formatCliCommand("opnamt doctor --fix", { OPNAMT_PROFILE: "bad profile" })).toBe(
      "opnamt doctor --fix",
    );
  });

  it("returns command unchanged when --profile is already present", () => {
    expect(
      formatCliCommand("opnamt --profile work doctor --fix", { OPNAMT_PROFILE: "work" }),
    ).toBe("opnamt --profile work doctor --fix");
  });

  it("returns command unchanged when --dev is already present", () => {
    expect(formatCliCommand("opnamt --dev doctor", { OPNAMT_PROFILE: "dev" })).toBe(
      "opnamt --dev doctor",
    );
  });

  it("inserts --profile flag when profile is set", () => {
    expect(formatCliCommand("opnamt doctor --fix", { OPNAMT_PROFILE: "work" })).toBe(
      "opnamt --profile work doctor --fix",
    );
  });

  it("trims whitespace from profile", () => {
    expect(formatCliCommand("opnamt doctor --fix", { OPNAMT_PROFILE: "  jbopnamt  " })).toBe(
      "opnamt --profile jbopnamt doctor --fix",
    );
  });

  it("handles command with no args after opnamt", () => {
    expect(formatCliCommand("opnamt", { OPNAMT_PROFILE: "test" })).toBe(
      "opnamt --profile test",
    );
  });

  it("handles pnpm wrapper", () => {
    expect(formatCliCommand("pnpm opnamt doctor", { OPNAMT_PROFILE: "work" })).toBe(
      "pnpm opnamt --profile work doctor",
    );
  });
});
