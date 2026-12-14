import {
  compileHostnameRegex,
  compileUrlRegex,
  type RegexCompileResult,
} from "./hostname-regex.js";
import {
  CATCH_ALL_PATTERN,
  isTabGroupColor,
  type Rule,
  type RuleType,
} from "./rule.js";

export const LIMITS = {
  maxRules: 500,
  maxIdLength: 64,
  maxPatternLength: 253,
  maxUrlPatternLength: 500,
  maxGroupTitleLength: 100,
} as const;

export type ParseResult =
  { ok: true; rules: Rule[] } | { ok: false; errors: string[] };

const ID_FORMAT = /^[A-Za-z0-9_-]+$/;
const DNS_LABEL = "(?!-)[a-z0-9-]{1,63}(?<!-)";
const DNS_HOSTNAME_FORMAT = new RegExp(`^${DNS_LABEL}(\\.${DNS_LABEL})*$`);
const IPV6_LITERAL_FORMAT = /^\[[0-9a-f:.]+\]$/;
const CONTROL_CHARACTERS = /\p{Cc}/u;
const RULE_KEYS = new Set([
  "id",
  "type",
  "pattern",
  "groupTitle",
  "color",
  "closeDuplicates",
  "enabled",
]);

type UnknownRecord = Record<string, unknown>;

type UnknownFieldPolicy = "reject" | "ignore";

export const isPlainObject = (value: unknown): value is UnknownRecord => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

export const isValidHostnamePattern = (pattern: string): boolean =>
  pattern === CATCH_ALL_PATTERN ||
  (pattern.length <= LIMITS.maxPatternLength &&
    (DNS_HOSTNAME_FORMAT.test(pattern) || IPV6_LITERAL_FORMAT.test(pattern)));

export const isValidGroupTitle = (title: string): boolean =>
  title.length <= LIMITS.maxGroupTitleLength && !CONTROL_CHARACTERS.test(title);

const compiledPatternError = (
  pattern: string,
  maxLength: number,
  compile: (source: string) => RegexCompileResult,
): string | null => {
  if (pattern === "") {
    return "must not be empty";
  }
  if (pattern.length > maxLength) {
    return `must be at most ${String(maxLength)} characters`;
  }
  const result = compile(pattern);
  return result.ok ? null : result.error;
};

export const regexPatternError = (pattern: string): string | null =>
  compiledPatternError(pattern, LIMITS.maxPatternLength, compileHostnameRegex);

export const urlPatternError = (pattern: string): string | null =>
  compiledPatternError(pattern, LIMITS.maxUrlPatternLength, compileUrlRegex);

const patternError = (type: RuleType, pattern: unknown): string | null => {
  if (typeof pattern !== "string") {
    return "must be a string";
  }
  if (type === "regex") {
    return regexPatternError(pattern);
  }
  if (type === "url") {
    return urlPatternError(pattern);
  }
  return isValidHostnamePattern(pattern)
    ? null
    : `must be "${CATCH_ALL_PATTERN}" or a lowercase hostname`;
};

const parseRuleRecord = (
  type: RuleType,
  record: UnknownRecord,
  path: string,
  errors: string[],
  unknownFields: UnknownFieldPolicy,
): Rule | null => {
  const errorCountBefore = errors.length;
  const { id, pattern, groupTitle, color, closeDuplicates, enabled } = record;

  if (unknownFields === "reject") {
    for (const key of Object.keys(record)) {
      if (!RULE_KEYS.has(key)) {
        errors.push(`${path}.${key}: unknown field`);
      }
    }
  }
  if (
    typeof id !== "string" ||
    id.length > LIMITS.maxIdLength ||
    !ID_FORMAT.test(id)
  ) {
    errors.push(
      `${path}.id: must be 1-${String(LIMITS.maxIdLength)} characters among A-Z a-z 0-9 _ -`,
    );
  }
  const invalidPattern = patternError(type, pattern);
  if (invalidPattern !== null) {
    errors.push(`${path}.pattern: ${invalidPattern}`);
  }
  if (groupTitle !== undefined) {
    if (type === "hostname" && pattern === CATCH_ALL_PATTERN) {
      errors.push(
        `${path}.groupTitle: not allowed on the catch-all rule (title is the hostname)`,
      );
    } else if (
      typeof groupTitle !== "string" ||
      !isValidGroupTitle(groupTitle)
    ) {
      errors.push(
        `${path}.groupTitle: must be a string of at most ${String(LIMITS.maxGroupTitleLength)} characters without control characters`,
      );
    }
  }
  if (color !== undefined && !isTabGroupColor(color)) {
    errors.push(`${path}.color: must be a Chrome tab group color`);
  }
  if (closeDuplicates !== undefined && typeof closeDuplicates !== "boolean") {
    errors.push(`${path}.closeDuplicates: must be a boolean`);
  }
  if (typeof enabled !== "boolean") {
    errors.push(`${path}.enabled: must be a boolean`);
  }

  if (
    errors.length > errorCountBefore ||
    typeof id !== "string" ||
    typeof pattern !== "string" ||
    typeof enabled !== "boolean"
  ) {
    return null;
  }
  const rule: Rule = { id, type, pattern, enabled };
  if (typeof groupTitle === "string") {
    rule.groupTitle = groupTitle;
  }
  if (isTabGroupColor(color)) {
    rule.color = color;
  }
  if (closeDuplicates === true) {
    rule.closeDuplicates = true;
  }
  return rule;
};

const parseRule = (
  value: unknown,
  path: string,
  errors: string[],
  unknownFields: UnknownFieldPolicy,
): Rule | null => {
  if (!isPlainObject(value)) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  if (
    value.type === "hostname" ||
    value.type === "regex" ||
    value.type === "url"
  ) {
    return parseRuleRecord(value.type, value, path, errors, unknownFields);
  }
  errors.push(`${path}.type: unknown rule type`);
  return null;
};

const findDuplicates = (
  rules: readonly Rule[],
  describe: (rule: Rule) => string,
): string[] => {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const rule of rules) {
    const description = describe(rule);
    if (seen.has(description)) {
      duplicates.add(description);
    }
    seen.add(description);
  }
  return [...duplicates].map(
    (description) => `rules: duplicate ${description}`,
  );
};

interface CollectedRules {
  rules: Rule[];
  errors: string[];
}

const collectRules = (
  input: unknown,
  unknownFields: UnknownFieldPolicy,
): CollectedRules => {
  if (!Array.isArray(input)) {
    return { rules: [], errors: ["rules: must be an array"] };
  }
  if (input.length > LIMITS.maxRules) {
    return {
      rules: [],
      errors: [`rules: at most ${String(LIMITS.maxRules)} rules are allowed`],
    };
  }
  const errors: string[] = [];
  const rules = input
    .map((value: unknown, index) =>
      parseRule(value, `rules[${String(index)}]`, errors, unknownFields),
    )
    .filter((rule) => rule !== null);
  return { rules, errors };
};

const ruleIdentityKeys = (rule: Rule): string[] => [
  `id "${rule.id}"`,
  `${rule.type} pattern "${rule.pattern}"`,
];

export const parseRules = (input: unknown): ParseResult => {
  const { rules, errors } = collectRules(input, "reject");
  errors.push(
    ...findDuplicates(rules, (rule) => `id "${rule.id}"`),
    ...findDuplicates(
      rules,
      (rule) => `${rule.type} pattern "${rule.pattern}"`,
    ),
  );
  return errors.length > 0 ? { ok: false, errors } : { ok: true, rules };
};

export const parseRulesLenient = (input: unknown): CollectedRules => {
  const { rules, errors } = collectRules(input, "ignore");
  const seenKeys = new Set<string>();
  const keptRules = rules.filter((rule) => {
    const keys = ruleIdentityKeys(rule);
    const duplicateKey = keys.find((key) => seenKeys.has(key));
    if (duplicateKey !== undefined) {
      errors.push(`rules: duplicate ${duplicateKey}`);
      return false;
    }
    keys.forEach((key) => seenKeys.add(key));
    return true;
  });
  return { rules: keptRules, errors };
};
