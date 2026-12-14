import { describe, expect, it } from "vitest";
import { compileRules } from "./registry.js";
import type { HostnameRule, Rule } from "./rule.js";

const rule = (overrides: Partial<HostnameRule> = {}): HostnameRule => ({
  id: "r1",
  type: "hostname",
  pattern: "*",
  enabled: true,
  ...overrides,
});

describe("compileRules", () => {
  it("matches http and https URLs", () => {
    const compiled = compileRules([rule()]);

    expect(compiled.match("http://example.com/")?.key).toBe(
      "hostname:example.com",
    );
    expect(compiled.match("https://example.com/")?.key).toBe(
      "hostname:example.com",
    );
  });

  it.each([
    "chrome://extensions/",
    "chrome-extension://abcdefghijklmnop/options.html",
    "about:blank",
    "file:///tmp/a.txt",
    "data:text/html,hello",
    "javascript:alert(1)",
    "ftp://example.com/",
  ])("ignores unsupported scheme %s", (url) => {
    expect(compileRules([rule()]).match(url)).toBeNull();
  });

  it.each(["", "not a url", "https://"])("ignores invalid URL %j", (url) => {
    expect(compileRules([rule()]).match(url)).toBeNull();
  });

  it("ignores disabled rules", () => {
    const compiled = compileRules([
      rule({ id: "gh", pattern: "github.com", enabled: false }),
      rule({ id: "all", enabled: false }),
    ]);

    expect(compiled.match("https://github.com/")).toBeNull();
  });

  it("falls back to an enabled catch-all when the exact rule is disabled", () => {
    const compiled = compileRules([
      rule({ id: "gh", pattern: "github.com", enabled: false }),
      rule({ id: "all" }),
    ]);

    expect(compiled.match("https://github.com/")?.key).toBe(
      "hostname:github.com",
    );
  });

  describe("priority: the first matching rule in list order wins", () => {
    const googleRegex: Rule = {
      id: "google",
      type: "regex",
      pattern: "(^|\\.)google\\.com$",
      enabled: true,
    };
    const mailExact = rule({ id: "mail", pattern: "mail.google.com" });

    it("lets an exact rule above a regex win", () => {
      const compiled = compileRules([mailExact, googleRegex, rule()]);

      expect(compiled.match("https://mail.google.com/")?.key).toBe("rule:mail");
      expect(compiled.match("https://docs.google.com/")?.key).toBe(
        "rule:google",
      );
      expect(compiled.match("https://github.com/")?.key).toBe(
        "hostname:github.com",
      );
    });

    it("lets a regex above an exact rule win", () => {
      const compiled = compileRules([googleRegex, mailExact]);

      expect(compiled.match("https://mail.google.com/")?.key).toBe(
        "rule:google",
      );
    });

    it("lets a catch-all at the top shadow every other rule", () => {
      const compiled = compileRules([rule(), mailExact, googleRegex]);

      expect(compiled.match("https://mail.google.com/")?.key).toBe(
        "hostname:mail.google.com",
      );
    });

    it("skips disabled rules when ranking", () => {
      const compiled = compileRules([
        { ...googleRegex, enabled: false },
        mailExact,
      ]);

      expect(compiled.match("https://mail.google.com/")?.key).toBe("rule:mail");
    });
  });

  describe("full address rules", () => {
    const localFiles: Rule = {
      id: "local",
      type: "url",
      pattern: "^file:///Users/me/",
      enabled: true,
    };

    it("matches local files with a full address rule", () => {
      expect(
        compileRules([localFiles]).match("file:///Users/me/notes.html")?.key,
      ).toBe("rule:local");
    });

    it("never matches local files with hostname rules", () => {
      const compiled = compileRules([
        rule(),
        { id: "any", type: "regex", pattern: ".*", enabled: true },
      ]);

      expect(compiled.match("file:///Users/me/notes.html")).toBeNull();
    });

    it("ranks full address rules with the others, by list order", () => {
      const pullRequests: Rule = {
        id: "prs",
        type: "url",
        pattern: "^https://github\\.com/[^/]+/[^/]+/pull/",
        enabled: true,
      };
      const github = rule({ id: "gh", pattern: "github.com" });

      expect(
        compileRules([pullRequests, github]).match(
          "https://github.com/org/repo/pull/1",
        )?.key,
      ).toBe("rule:prs");
      expect(
        compileRules([github, pullRequests]).match(
          "https://github.com/org/repo/pull/1",
        )?.key,
      ).toBe("rule:gh");
    });
  });

  it("ignores disabled regex rules", () => {
    const compiled = compileRules([
      { id: "google", type: "regex", pattern: "google", enabled: false },
    ]);

    expect(compiled.match("https://google.com/")).toBeNull();
  });

  it("returns null when no rule matches", () => {
    expect(
      compileRules([rule({ pattern: "github.com" })]).match(
        "https://example.com/",
      ),
    ).toBeNull();
  });
});
