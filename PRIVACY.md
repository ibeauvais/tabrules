# Privacy policy

_Last updated: 2026-12-14_

TabRules collects no data. It sends nothing anywhere.

## What the extension accesses

- **Tab addresses.** To decide which group a tab belongs to, TabRules reads the
  address of your tabs. Only the hostname, such as `github.com`, is used. It is
  compared with your rules in memory and is never stored, logged or sent.
- **Full tab addresses, only for some rules.** A "Full address" rule compares
  its pattern with the whole address of your tabs, including the path of local
  files (`file://`), which can contain your user name. With "Close duplicate
  tabs" enabled on a rule, the full address of a tab joining that rule's group
  is compared with the other tabs of the same group, to close the older tab
  showing the same page. In both cases, addresses are used in memory only and
  are never stored, logged or sent. TabRules never reads the content of local
  files.
- **Your rules.** The rules you create are saved with `chrome.storage.local`, on
  your device only. They are not synchronized with your Google account.
- **Groups it created.** To know which groups it manages, TabRules keeps their
  numeric identifiers in `chrome.storage.session`. That storage lives in memory
  and is erased when the browser closes.

## What the extension never does

- It makes no network requests. Its content security policy
  (`connect-src 'none'`) blocks them, even in case of a bug.
- It has no analytics, telemetry, advertising or third-party code.
- It does not read page contents. It has no content scripts and no access to
  websites.
- It does not sell, share or transfer any data, because it has none.

## Permissions

| Permission  | Why it is needed                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `tabs`      | Read tab addresses to match them against your rules, and close duplicate tabs in groups where you enabled it. |
| `tabGroups` | Create, name and color tab groups.                                                                            |
| `storage`   | Save your rules on your device.                                                                               |

## Contact

Questions about this policy can be asked in the project's GitHub issues.
