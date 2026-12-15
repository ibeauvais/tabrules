import type { Rule } from "../../core/rule.js";
import { errorMessage } from "../../engine/log.js";
import {
  REGROUP_MESSAGE,
  type RegroupResponse,
} from "../../shared/messages.js";
import { requireElement, showMessage } from "../dom.js";
import {
  loadEnabled,
  loadRules,
  onSettingsChanged,
  saveEnabled,
} from "../settings-store.js";

const enabledToggle = requireElement("enabled", HTMLInputElement);
const summary = requireElement("summary", HTMLParagraphElement);
const popupError = requireElement("popup-error", HTMLParagraphElement);
const optionsButton = requireElement("open-options", HTMLButtonElement);
const regroupButton = requireElement("regroup", HTMLButtonElement);

const REGROUP_LABEL = "Regroup tabs now";
const REGROUP_FEEDBACK_MS = 1_500;

const describeRules = (rules: readonly Rule[]): string => {
  if (rules.length === 0) {
    return "No rules yet.";
  }
  const activeCount = rules.filter((rule) => rule.enabled).length;
  return `${String(activeCount)} of ${String(rules.length)} rules active.`;
};

const refresh = async (): Promise<void> => {
  const [stored, enabled] = await Promise.all([loadRules(), loadEnabled()]);
  enabledToggle.checked = enabled;
  regroupButton.disabled = !enabled;
  summary.textContent =
    stored.invalidCount > 0
      ? `${describeRules(stored.rules)} Some saved rules are invalid, see the settings.`
      : describeRules(stored.rules);
};

const reportError = (error: unknown): void => {
  showMessage(popupError, errorMessage(error));
};

enabledToggle.addEventListener("change", () => {
  saveEnabled(enabledToggle.checked).catch((error: unknown) => {
    enabledToggle.checked = !enabledToggle.checked;
    reportError(error);
  });
});

const regroup = async (): Promise<void> => {
  regroupButton.disabled = true;
  regroupButton.textContent = "Regrouping…";
  try {
    const response: RegroupResponse =
      await chrome.runtime.sendMessage(REGROUP_MESSAGE);
    regroupButton.textContent = response.regrouped
      ? "Done"
      : "Grouping is paused";
  } finally {
    setTimeout(() => {
      regroupButton.textContent = REGROUP_LABEL;
      regroupButton.disabled = !enabledToggle.checked;
    }, REGROUP_FEEDBACK_MS);
  }
};

regroupButton.addEventListener("click", () => {
  regroup().catch(reportError);
});

optionsButton.addEventListener("click", () => {
  chrome.runtime
    .openOptionsPage()
    .then(() => {
      window.close();
    })
    .catch(reportError);
});

onSettingsChanged(() => {
  refresh().catch(reportError);
});

await refresh().catch(reportError);
