import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

const run = (...args: string[]) => spawnSync("bun", [resolve("src/runtime/cli.ts"), ...args], { encoding: "utf8" })
describe("unified CLI contracts", () => {
  it.each([
    "--no-agent",
    "--browser-tool",
    "--with-agent",
    "--auto-skills",
    "--log-file",
    "--no-portless",
    "--plugin-react-scan"
  ])("rejects retired flag %s", (flag) => {
    const result = run(flag)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("unknown option")
  })
  it.each(["fx;id", "sh", "/bin/sh", "codex --yolo"])(
    "rejects arbitrary harness selection %j before provisioning",
    (name) => {
      for (const args of [
        ["start", "--harness", name],
        ["--project", "team/project", "--harness", name]
      ]) {
        const result = run(...args)
        expect(result.status).not.toBe(0)
        expect(result.stderr).toContain("Choose a harness")
      }
    }
  )
  it("rejects local browser options in sandbox mode before provisioning", () => {
    const result = run("--project", "team/project", "--profile-dir", "/tmp/profile")
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("unknown option")
  })
  it("keeps browser arguments out of Commander option parsing", () => {
    const result = run("browser", "snapshot", "-i")
    expect(result.stderr).not.toContain("unknown option")
    expect(result.stderr).toContain("No active skill runtime")
  })
  it("rejects conflicting local startup options before launching anything", () => {
    const result = run("start", "--servers-only", "--profile-dir", "/tmp/profile")
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("cannot be combined")
  })
  it("rejects an invalid --hostname before launching anything", () => {
    const result = run("start", "--hostname", "Bad_Name!")
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("Invalid --hostname")
  })
  it("rejects an empty --hostname instead of falling back to the generated name", () => {
    const result = run("start", "--hostname", "")
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("Invalid --hostname")
  })
  it("rejects a held --hostname before launching anything", () => {
    const dir = mkdtempSync(join(tmpdir(), "d3k-hostname-"))
    const stateDir = join(dir, "portless-state")
    mkdirSync(stateDir, { recursive: true })
    writeFileSync(join(stateDir, "routes.json"), JSON.stringify([{ hostname: "myapp.localhost", port: 3000, pid: 0 }]))
    try {
      const result = spawnSync("bun", [resolve("src/runtime/cli.ts"), "start", "--hostname", "myapp"], {
        encoding: "utf8",
        cwd: dir,
        env: { ...process.env, PORTLESS_STATE_DIR: stateDir, D3K_DATA_DIR: join(dir, "data") }
      })
      expect(result.status).not.toBe(0)
      expect(result.stderr).toContain("already in use")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  it.each(["0", "NaN", "1.5"])("validates deadlines before launching anything: %s", (value) => {
    const result = run("start", "--startup-timeout", value)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("positive integer")
  })
})
