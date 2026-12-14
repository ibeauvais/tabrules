import type {
  Candidate,
  CompiledMatcher,
  GroupTarget,
  RankedRule,
} from "./matcher.js";
import { catchAllMatcher, exactHostnameMatcher } from "./matchers/hostname.js";
import { regexMatcher } from "./matchers/regex.js";
import { urlMatcher } from "./matchers/url.js";
import type { HostnameRule, RegexRule, Rule, UrlRule } from "./rule.js";

export interface CompiledRules {
  match(url: string): GroupTarget | null;
}

const isRankedOfType =
  <R extends Rule>(type: R["type"]) =>
  (ranked: RankedRule<Rule>): ranked is RankedRule<R> =>
    ranked.rule.type === type;

export const compileRules = (rules: readonly Rule[]): CompiledRules => {
  const rankedRules = rules
    .map((rule, priority) => ({ rule, priority }))
    .filter(({ rule }) => rule.enabled);
  const hostnameRules = rankedRules.filter(
    isRankedOfType<HostnameRule>("hostname"),
  );
  const compiledUrlMatcher = urlMatcher.compile(
    rankedRules.filter(isRankedOfType<UrlRule>("url")),
  );
  const webMatchers: readonly CompiledMatcher[] = [
    exactHostnameMatcher.compile(hostnameRules),
    regexMatcher.compile(
      rankedRules.filter(isRankedOfType<RegexRule>("regex")),
    ),
    compiledUrlMatcher,
    catchAllMatcher.compile(hostnameRules),
  ];
  const matchersByProtocol = new Map<string, readonly CompiledMatcher[]>([
    ["http:", webMatchers],
    ["https:", webMatchers],
    ["file:", [compiledUrlMatcher]],
  ]);

  return {
    match(url) {
      if (!URL.canParse(url)) {
        return null;
      }
      const parsedUrl = new URL(url);
      const matchers = matchersByProtocol.get(parsedUrl.protocol);
      if (matchers === undefined) {
        return null;
      }
      let best: Candidate | null = null;
      for (const matcher of matchers) {
        const found = matcher.match(parsedUrl);
        if (found && (best === null || found.priority < best.priority)) {
          best = found;
        }
      }
      return best?.target ?? null;
    },
  };
};
