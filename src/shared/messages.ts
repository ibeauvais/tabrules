export const REGROUP_MESSAGE = { type: "regroup" } as const;

export interface RegroupResponse {
  regrouped: boolean;
}

export const isRegroupMessage = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  (value as { type?: unknown }).type === REGROUP_MESSAGE.type;
