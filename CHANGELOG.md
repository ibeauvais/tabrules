# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-21

### Added

- "Close duplicate tabs" option per rule: when a page opens in a group where
  it is already open, the older tab is closed. Off by default, and no new
  permission is required.
- "Full address" rules: regular expressions tested against the whole address,
  path included, case-sensitive. They also group local files (`file://`), with
  no new permission and no access to the files themselves.
- "Regroup tabs now" button in the popup, to apply the rules to every open tab
  on demand.

### Fixed

- Open tabs are grouped according to the rules when the extension is
  installed, updated or reloaded, instead of waiting for each tab to navigate.
- A saved rule with a field this version does not know, written by a newer
  version, is applied without that field instead of being ignored.

## [1.0.0] - 2026-11-09

### Added

- Automatic tab grouping driven by user-defined rules:
  - exact hostname rules, such as `github.com`;
  - regular expression rules tested against the hostname, such as
    `(^|\.)google\.com$`;
  - a `*` rule that creates one group per hostname.
- Rule priority: rules are checked from top to bottom and the first match
  wins. Rules can be reordered from the options page.
- Group title and color per rule.
- Options page to add, edit, enable, disable, reorder, import and export rules.
- Popup with a global on/off switch.
- Groups created by hand are never modified.
- Linear-time regular expression engine, so no pattern can freeze the
  extension.
- Reproducible release package with a SHA-256 checksum and build provenance
  attestation.

### Security

- Permissions limited to `tabs`, `tabGroups` and `storage`.
- No network access, enforced by the content security policy, and no data
  collection.
- No runtime dependencies.
