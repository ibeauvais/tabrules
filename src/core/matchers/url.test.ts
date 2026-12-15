import { describe, expect, it } from "vitest";
import type { UrlRule } from "../rule.js";
import { MAX_MATCHED_URL_LENGTH, urlMatcher } from "./url.js";

const rule = (overrides: Partial<UrlRule> = {}): UrlRule => ({
  id: "r1",
  type: "url",
  pattern: "^file:///Users/me/",
  enabled: true,
  ...overrides,
});

const match = (rules: UrlRule[], url: string) =>
  urlMatcher
    .compile(rules.map((rule, priority) => ({ rule, priority })))
    .match(new URL(url))?.target ?? null;

describe("urlMatcher", () => {
  it("puts every matching address in one group keyed by rule id", () => {
    const rules = [rule({ groupTitle: "Local", color: "grey" })];

    for (const url of [
      "file:///Users/me/notes.html",
      "file:///Users/me/docs/My%20Doc.pdf",
    ]) {
      expect(match(rules, url)).toEqual({
        key: "rule:r1",
        title: "Local",
        color: "grey",
      });
    }
  });

  it("tests the path, query and fragment, not only the hostname", () => {
    const rules = [rule({ pattern: "^https://github\\.com/org/[^/]+/pulls" })];

    expect(match(rules, "https://github.com/org/repo/pulls?q=1#x")).not.toBe(
      null,
    );
    expect(match(rules, "https://github.com/org/repo/issues")).toBeNull();
  });

  it("is case-sensitive", () => {
    expect(match([rule()], "file:///Users/me/a.txt")).not.toBeNull();
    expect(match([rule()], "file:///users/me/a.txt")).toBeNull();
  });

  it("matches the encoded address, as Chrome reports it", () => {
    const rules = [rule({ pattern: "^file:///Users/me/My%20Docs/" })];

    expect(match(rules, "file:///Users/me/My Docs/a.txt")).not.toBeNull();
  });

  it("defaults the title to the pattern", () => {
    expect(match([rule()], "file:///Users/me/a.txt")?.title).toBe(
      "^file:///Users/me/",
    );
  });

  it("passes the close duplicates option to the group", () => {
    expect(
      match([rule({ closeDuplicates: true })], "file:///Users/me/a.txt"),
    ).toEqual({
      key: "rule:r1",
      title: "^file:///Users/me/",
      closeDuplicates: true,
    });
  });

  it("keeps the highest-priority matching rule", () => {
    const rules = [
      rule({ id: "docs", pattern: "^file:///Users/me/docs/" }),
      rule({ id: "home" }),
    ];

    expect(match(rules, "file:///Users/me/docs/a.txt")?.key).toBe("rule:docs");
    expect(match(rules, "file:///Users/me/b.txt")?.key).toBe("rule:home");
  });

  it("skips rules with an invalid pattern", () => {
    expect(
      match([rule({ pattern: "(" }), rule({ id: "ok" })], "file:///Users/me/"),
    ).toEqual({ key: "rule:ok", title: "^file:///Users/me/" });
  });

  it("does not test addresses longer than the limit", () => {
    const longPath = "a".repeat(MAX_MATCHED_URL_LENGTH);

    expect(match([rule()], `file:///Users/me/${longPath}`)).toBeNull();
  });
});
