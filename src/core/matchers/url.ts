import { compileUrlRegex, type HostnameRegex } from "../hostname-regex.js";
import { candidate, type RankedRule, type RuleMatcher } from "../matcher.js";
import type { UrlRule } from "../rule.js";

export const MAX_MATCHED_URL_LENGTH = 8_192;

export const urlMatcher: RuleMatcher<UrlRule> = {
  compile(rankedRules) {
    const compiledRules = [...rankedRules]
      .sort((left, right) => left.priority - right.priority)
      .flatMap(
        (ranked): { ranked: RankedRule<UrlRule>; regex: HostnameRegex }[] => {
          const result = compileUrlRegex(ranked.rule.pattern);
          return result.ok ? [{ ranked, regex: result.regex }] : [];
        },
      );
    return {
      match(url) {
        if (url.href.length > MAX_MATCHED_URL_LENGTH) {
          return null;
        }
        const matching = compiledRules.find(({ regex }) =>
          regex.test(url.href),
        );
        return matching
          ? candidate(
              matching.ranked,
              `rule:${matching.ranked.rule.id}`,
              matching.ranked.rule.groupTitle ?? matching.ranked.rule.pattern,
            )
          : null;
      },
    };
  },
};
