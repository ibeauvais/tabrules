import {
  insertRule,
  isCatchAllRule,
  moveRule,
  ruleFromDraft,
  shadowedRuleIds,
} from "../../core/rule-editing.js";
import {
  CATCH_ALL_PATTERN,
  isTabGroupColor,
  TAB_GROUP_COLOR_NAMES,
  type Rule,
  type RuleType,
} from "../../core/rule.js";
import {
  MAX_RULES_FILE_BYTES,
  parseRulesFile,
  serializeRulesFile,
} from "../../core/rules-file.js";
import { errorMessage } from "../../engine/log.js";
import { createElement, requireElement, showMessage } from "../dom.js";
import { loadRules, onSettingsChanged, saveRules } from "../settings-store.js";

const form = requireElement("rule-form", HTMLFormElement);
const formTitle = requireElement("form-title", HTMLHeadingElement);
const matchTypeSelect = requireElement("match-type", HTMLSelectElement);
const patternLabel = requireElement("pattern-label", HTMLSpanElement);
const regexHelp = requireElement("regex-help", HTMLParagraphElement);
const urlHelp = requireElement("url-help", HTMLParagraphElement);
const patternInput = requireElement("pattern", HTMLInputElement);
const groupTitleInput = requireElement("group-title", HTMLInputElement);
const colorSelect = requireElement("color", HTMLSelectElement);
const closeDuplicatesInput = requireElement(
  "close-duplicates",
  HTMLInputElement,
);
const submitButton = requireElement("submit", HTMLButtonElement);
const cancelButton = requireElement("cancel-edit", HTMLButtonElement);
const formError = requireElement("form-error", HTMLParagraphElement);
const storageError = requireElement("storage-error", HTMLParagraphElement);
const listError = requireElement("list-error", HTMLParagraphElement);
const rulesTable = requireElement("rules-table", HTMLTableElement);
const rulesBody = requireElement("rules-body", HTMLTableSectionElement);
const emptyState = requireElement("empty-state", HTMLDivElement);
const addCatchAllButton = requireElement("add-catch-all", HTMLButtonElement);
const exportButton = requireElement("export", HTMLButtonElement);
const importInput = requireElement("import", HTMLInputElement);

const EXPORT_FILE_NAME = "tabrules-rules.json";
const MAX_REPORTED_IMPORT_ERRORS = 3;

let rules: Rule[] = [];
let editingRuleId: string | null = null;

const MATCH_TYPE_LABELS: Record<RuleType, string> = {
  hostname: "Exact",
  regex: "Regex",
  url: "Address",
};

const isRuleType = (value: string): value is RuleType =>
  Object.hasOwn(MATCH_TYPE_LABELS, value);

const selectedMatchType = (): RuleType =>
  isRuleType(matchTypeSelect.value) ? matchTypeSelect.value : "hostname";

const persist = async (nextRules: Rule[]): Promise<void> => {
  await saveRules(nextRules);
  rules = nextRules;
  render();
};

const runListAction = (action: () => Promise<void>): void => {
  showMessage(listError, "");
  action().catch((error: unknown) => {
    showMessage(listError, `Could not save: ${errorMessage(error)}`);
  });
};

const PATTERN_PLACEHOLDERS: Record<RuleType, string> = {
  hostname: `github.com, or ${CATCH_ALL_PATTERN} for every site`,
  regex: "(^|\\.)google\\.com$",
  url: "^file:///Users/me/",
};

const updateFormForMatchType = (): void => {
  const matchType = selectedMatchType();
  const isHostname = matchType === "hostname";
  patternLabel.textContent = isHostname ? "Hostname" : "Regular expression";
  patternInput.placeholder = PATTERN_PLACEHOLDERS[matchType];
  groupTitleInput.placeholder = isHostname
    ? "Defaults to the hostname"
    : "Defaults to the pattern";
  regexHelp.hidden = matchType !== "regex";
  urlHelp.hidden = matchType !== "url";

  const isCatchAllInput =
    isHostname && patternInput.value.trim() === CATCH_ALL_PATTERN;
  groupTitleInput.disabled = isCatchAllInput;
  if (isCatchAllInput) {
    groupTitleInput.value = "";
  }
};

const resetForm = (): void => {
  editingRuleId = null;
  form.reset();
  formTitle.textContent = "Add a rule";
  submitButton.textContent = "Add rule";
  cancelButton.hidden = true;
  showMessage(formError, "");
  updateFormForMatchType();
};

const startEditing = (rule: Rule): void => {
  editingRuleId = rule.id;
  matchTypeSelect.value = rule.type;
  patternInput.value = rule.pattern;
  groupTitleInput.value = rule.groupTitle ?? "";
  colorSelect.value = rule.color ?? "";
  closeDuplicatesInput.checked = rule.closeDuplicates ?? false;
  formTitle.textContent = "Edit rule";
  submitButton.textContent = "Save rule";
  cancelButton.hidden = false;
  showMessage(formError, "");
  updateFormForMatchType();
  patternInput.focus();
};

const moveButton = (
  rule: Rule,
  label: string,
  offset: -1 | 1,
  disabled: boolean,
): HTMLButtonElement => {
  const button = createElement("button", {
    className: "link",
    text: offset === -1 ? "↑" : "↓",
    attributes: {
      type: "button",
      "aria-label": `Move rule for ${label} ${offset === -1 ? "up" : "down"}`,
    },
  });
  button.disabled = disabled;
  button.addEventListener("click", () => {
    runListAction(() => persist(moveRule(rules, rule.id, offset)));
  });
  return button;
};

const renderRow = (
  rule: Rule,
  index: number,
  shadowedIds: ReadonlySet<string>,
): HTMLTableRowElement => {
  const label = isCatchAllRule(rule) ? "every site" : rule.pattern;
  const isShadowed = shadowedIds.has(rule.id);

  const enabledToggle = createElement("input", {
    attributes: { type: "checkbox", "aria-label": `Enable rule for ${label}` },
  });
  enabledToggle.checked = rule.enabled;
  enabledToggle.addEventListener("change", () => {
    runListAction(() =>
      persist(
        rules.map((existing) =>
          existing.id === rule.id
            ? { ...existing, enabled: enabledToggle.checked }
            : existing,
        ),
      ),
    );
  });

  const patternCell = createElement("td", {}, [
    createElement("code", { text: rule.pattern }),
  ]);
  if (isCatchAllRule(rule)) {
    patternCell.append(
      createElement("span", { className: "muted", text: " every site" }),
    );
  }
  if (isShadowed) {
    patternCell.append(
      createElement("span", {
        className: "warning",
        text: `Never applied: the ${CATCH_ALL_PATTERN} rule above matches every site.`,
      }),
    );
  }

  const titleCell =
    rule.groupTitle === undefined
      ? createElement("td", {
          className: "muted",
          text: isCatchAllRule(rule) ? "Its hostname" : rule.pattern,
        })
      : createElement("td", { text: rule.groupTitle });

  const colorCell = createElement("td", {}, [
    createElement("span", {
      className: `swatch swatch-${rule.color ?? "auto"}`,
      attributes: { "aria-hidden": "true" },
    }),
    rule.color ?? "Automatic",
  ]);

  const duplicatesCell = rule.closeDuplicates
    ? createElement("td", { text: "Closed" })
    : createElement("td", { className: "muted", text: "Kept" });

  const editButton = createElement("button", {
    className: "link",
    text: "Edit",
    attributes: { type: "button", "aria-label": `Edit rule for ${label}` },
  });
  editButton.addEventListener("click", () => {
    startEditing(rule);
  });

  const deleteButton = createElement("button", {
    className: "link danger",
    text: "Delete",
    attributes: { type: "button", "aria-label": `Delete rule for ${label}` },
  });
  deleteButton.addEventListener("click", () => {
    if (editingRuleId === rule.id) {
      resetForm();
    }
    runListAction(() =>
      persist(rules.filter((existing) => existing.id !== rule.id)),
    );
  });

  return createElement("tr", { className: isShadowed ? "shadowed" : "" }, [
    createElement("td", { className: "priority", text: String(index + 1) }),
    createElement("td", {}, [enabledToggle]),
    createElement("td", { text: MATCH_TYPE_LABELS[rule.type] }),
    patternCell,
    titleCell,
    colorCell,
    duplicatesCell,
    createElement("td", { className: "row-actions" }, [
      moveButton(rule, label, -1, index === 0),
      moveButton(rule, label, 1, index === rules.length - 1),
      editButton,
      deleteButton,
    ]),
  ]);
};

function render(): void {
  const shadowedIds = shadowedRuleIds(rules);
  rulesBody.replaceChildren(
    ...rules.map((rule, index) => renderRow(rule, index, shadowedIds)),
  );
  rulesTable.hidden = rules.length === 0;
  emptyState.hidden = rules.length > 0;
  exportButton.disabled = rules.length === 0;
}

const refresh = async (): Promise<void> => {
  const stored = await loadRules();
  rules = stored.rules;
  showMessage(
    storageError,
    stored.invalidCount > 0
      ? `${String(stored.invalidCount)} problem(s) found in your saved rules: the affected rules are ignored and will be removed at the next change.`
      : "",
  );
  render();
};

const exportRules = (): void => {
  const blob = new Blob([serializeRulesFile(rules)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = createElement("a", {
    attributes: { href: url, download: EXPORT_FILE_NAME },
  });
  link.click();
  URL.revokeObjectURL(url);
};

const importRules = async (file: File): Promise<void> => {
  if (file.size > MAX_RULES_FILE_BYTES) {
    showMessage(listError, "Import failed: the file is too large.");
    return;
  }
  const result = parseRulesFile(await file.text());
  if (!result.ok) {
    const remaining = result.errors.length - MAX_REPORTED_IMPORT_ERRORS;
    const details = result.errors
      .slice(0, MAX_REPORTED_IMPORT_ERRORS)
      .join(" ");
    showMessage(
      listError,
      `Import failed: ${details}${remaining > 0 ? ` (and ${String(remaining)} more)` : ""}`,
    );
    return;
  }
  const confirmed =
    rules.length === 0 ||
    window.confirm(
      `Replace your ${String(rules.length)} rules with the ${String(result.rules.length)} imported rules?`,
    );
  if (confirmed) {
    resetForm();
    await persist(result.rules);
  }
};

for (const color of TAB_GROUP_COLOR_NAMES) {
  colorSelect.append(
    createElement("option", { text: color, attributes: { value: color } }),
  );
}

matchTypeSelect.addEventListener("change", updateFormForMatchType);
patternInput.addEventListener("input", updateFormForMatchType);
updateFormForMatchType();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const editedRule = rules.find((rule) => rule.id === editingRuleId);
  const result = ruleFromDraft(
    {
      matchType: selectedMatchType(),
      patternInput: patternInput.value,
      groupTitle: groupTitleInput.value,
      color: isTabGroupColor(colorSelect.value) ? colorSelect.value : "",
      closeDuplicates: closeDuplicatesInput.checked,
    },
    {
      id: editedRule?.id ?? crypto.randomUUID(),
      enabled: editedRule?.enabled ?? true,
    },
    rules,
  );
  if (!result.ok) {
    showMessage(formError, result.error);
    patternInput.focus();
    return;
  }
  const nextRules = editedRule
    ? rules.map((rule) => (rule.id === editedRule.id ? result.rule : rule))
    : insertRule(rules, result.rule);
  persist(nextRules)
    .then(resetForm)
    .catch((error: unknown) => {
      showMessage(formError, `Could not save: ${errorMessage(error)}`);
    });
});

cancelButton.addEventListener("click", resetForm);

addCatchAllButton.addEventListener("click", () => {
  runListAction(() =>
    persist(
      insertRule(rules, {
        id: crypto.randomUUID(),
        type: "hostname",
        pattern: CATCH_ALL_PATTERN,
        enabled: true,
      }),
    ),
  );
});

exportButton.addEventListener("click", exportRules);

importInput.addEventListener("change", () => {
  const file = importInput.files?.[0];
  importInput.value = "";
  if (file) {
    runListAction(() => importRules(file));
  }
});

onSettingsChanged(() => {
  refresh().catch((error: unknown) => {
    showMessage(storageError, `Could not load rules: ${errorMessage(error)}`);
  });
});

try {
  await refresh();
} catch (error) {
  showMessage(storageError, `Could not load rules: ${errorMessage(error)}`);
}
