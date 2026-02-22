import { describe, expect, it } from "vitest";
import {
  buildParseArgv,
  getFlagValue,
  getCommandPath,
  getPrimaryCommand,
  getPositiveIntFlagValue,
  getVerboseFlag,
  hasHelpOrVersion,
  hasFlag,
  shouldMigrateState,
  shouldMigrateStateFromPath,
} from "./argv.js";

describe("argv helpers", () => {
  it("detects help/version flags", () => {
    expect(hasHelpOrVersion(["node", "opnamt", "--help"])).toBe(true);
    expect(hasHelpOrVersion(["node", "opnamt", "-V"])).toBe(true);
    expect(hasHelpOrVersion(["node", "opnamt", "status"])).toBe(false);
  });

  it("extracts command path ignoring flags and terminator", () => {
    expect(getCommandPath(["node", "opnamt", "status", "--json"], 2)).toEqual(["status"]);
    expect(getCommandPath(["node", "opnamt", "agents", "list"], 2)).toEqual(["agents", "list"]);
    expect(getCommandPath(["node", "opnamt", "status", "--", "ignored"], 2)).toEqual(["status"]);
  });

  it("returns primary command", () => {
    expect(getPrimaryCommand(["node", "opnamt", "agents", "list"])).toBe("agents");
    expect(getPrimaryCommand(["node", "opnamt"])).toBeNull();
  });

  it("parses boolean flags and ignores terminator", () => {
    expect(hasFlag(["node", "opnamt", "status", "--json"], "--json")).toBe(true);
    expect(hasFlag(["node", "opnamt", "--", "--json"], "--json")).toBe(false);
  });

  it("extracts flag values with equals and missing values", () => {
    expect(getFlagValue(["node", "opnamt", "status", "--timeout", "5000"], "--timeout")).toBe(
      "5000",
    );
    expect(getFlagValue(["node", "opnamt", "status", "--timeout=2500"], "--timeout")).toBe(
      "2500",
    );
    expect(getFlagValue(["node", "opnamt", "status", "--timeout"], "--timeout")).toBeNull();
    expect(getFlagValue(["node", "opnamt", "status", "--timeout", "--json"], "--timeout")).toBe(
      null,
    );
    expect(getFlagValue(["node", "opnamt", "--", "--timeout=99"], "--timeout")).toBeUndefined();
  });

  it("parses verbose flags", () => {
    expect(getVerboseFlag(["node", "opnamt", "status", "--verbose"])).toBe(true);
    expect(getVerboseFlag(["node", "opnamt", "status", "--debug"])).toBe(false);
    expect(getVerboseFlag(["node", "opnamt", "status", "--debug"], { includeDebug: true })).toBe(
      true,
    );
  });

  it("parses positive integer flag values", () => {
    expect(getPositiveIntFlagValue(["node", "opnamt", "status"], "--timeout")).toBeUndefined();
    expect(
      getPositiveIntFlagValue(["node", "opnamt", "status", "--timeout"], "--timeout"),
    ).toBeNull();
    expect(
      getPositiveIntFlagValue(["node", "opnamt", "status", "--timeout", "5000"], "--timeout"),
    ).toBe(5000);
    expect(
      getPositiveIntFlagValue(["node", "opnamt", "status", "--timeout", "nope"], "--timeout"),
    ).toBeUndefined();
  });

  it("builds parse argv from raw args", () => {
    const nodeArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node", "opnamt", "status"],
    });
    expect(nodeArgv).toEqual(["node", "opnamt", "status"]);

    const versionedNodeArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node-22", "opnamt", "status"],
    });
    expect(versionedNodeArgv).toEqual(["node-22", "opnamt", "status"]);

    const versionedNodeWindowsArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node-22.2.0.exe", "opnamt", "status"],
    });
    expect(versionedNodeWindowsArgv).toEqual(["node-22.2.0.exe", "opnamt", "status"]);

    const versionedNodePatchlessArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node-22.2", "opnamt", "status"],
    });
    expect(versionedNodePatchlessArgv).toEqual(["node-22.2", "opnamt", "status"]);

    const versionedNodeWindowsPatchlessArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node-22.2.exe", "opnamt", "status"],
    });
    expect(versionedNodeWindowsPatchlessArgv).toEqual(["node-22.2.exe", "opnamt", "status"]);

    const versionedNodeWithPathArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["/usr/bin/node-22.2.0", "opnamt", "status"],
    });
    expect(versionedNodeWithPathArgv).toEqual(["/usr/bin/node-22.2.0", "opnamt", "status"]);

    const nodejsArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["nodejs", "opnamt", "status"],
    });
    expect(nodejsArgv).toEqual(["nodejs", "opnamt", "status"]);

    const nonVersionedNodeArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["node-dev", "opnamt", "status"],
    });
    expect(nonVersionedNodeArgv).toEqual(["node", "opnamt", "node-dev", "opnamt", "status"]);

    const directArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["opnamt", "status"],
    });
    expect(directArgv).toEqual(["node", "opnamt", "status"]);

    const bunArgv = buildParseArgv({
      programName: "opnamt",
      rawArgs: ["bun", "src/entry.ts", "status"],
    });
    expect(bunArgv).toEqual(["bun", "src/entry.ts", "status"]);
  });

  it("builds parse argv from fallback args", () => {
    const fallbackArgv = buildParseArgv({
      programName: "opnamt",
      fallbackArgv: ["status"],
    });
    expect(fallbackArgv).toEqual(["node", "opnamt", "status"]);
  });

  it("decides when to migrate state", () => {
    expect(shouldMigrateState(["node", "opnamt", "status"])).toBe(false);
    expect(shouldMigrateState(["node", "opnamt", "health"])).toBe(false);
    expect(shouldMigrateState(["node", "opnamt", "sessions"])).toBe(false);
    expect(shouldMigrateState(["node", "opnamt", "memory", "status"])).toBe(false);
    expect(shouldMigrateState(["node", "opnamt", "agent", "--message", "hi"])).toBe(false);
    expect(shouldMigrateState(["node", "opnamt", "agents", "list"])).toBe(true);
    expect(shouldMigrateState(["node", "opnamt", "message", "send"])).toBe(true);
  });

  it("reuses command path for migrate state decisions", () => {
    expect(shouldMigrateStateFromPath(["status"])).toBe(false);
    expect(shouldMigrateStateFromPath(["agents", "list"])).toBe(true);
  });
});
