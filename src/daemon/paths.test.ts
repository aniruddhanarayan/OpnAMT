import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveGatewayStateDir } from "./paths.js";

describe("resolveGatewayStateDir", () => {
  it("uses the default state dir when no overrides are set", () => {
    const env = { HOME: "/Users/test" };
    expect(resolveGatewayStateDir(env)).toBe(path.join("/Users/test", ".opnamt"));
  });

  it("appends the profile suffix when set", () => {
    const env = { HOME: "/Users/test", OPNAMT_PROFILE: "rescue" };
    expect(resolveGatewayStateDir(env)).toBe(path.join("/Users/test", ".opnamt-rescue"));
  });

  it("treats default profiles as the base state dir", () => {
    const env = { HOME: "/Users/test", OPNAMT_PROFILE: "Default" };
    expect(resolveGatewayStateDir(env)).toBe(path.join("/Users/test", ".opnamt"));
  });

  it("uses OPNAMT_STATE_DIR when provided", () => {
    const env = { HOME: "/Users/test", OPNAMT_STATE_DIR: "/var/lib/opnamt" };
    expect(resolveGatewayStateDir(env)).toBe(path.resolve("/var/lib/opnamt"));
  });

  it("expands ~ in OPNAMT_STATE_DIR", () => {
    const env = { HOME: "/Users/test", OPNAMT_STATE_DIR: "~/opnamt-state" };
    expect(resolveGatewayStateDir(env)).toBe(path.resolve("/Users/test/opnamt-state"));
  });

  it("preserves Windows absolute paths without HOME", () => {
    const env = { OPNAMT_STATE_DIR: "C:\\State\\opnamt" };
    expect(resolveGatewayStateDir(env)).toBe("C:\\State\\opnamt");
  });
});
