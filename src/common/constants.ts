export const USER_COLORS = [
  '#F94144',
  '#F3722C',
  '#F8961E',
  '#F9C74F',
  '#90BE6D',
  '#43AA8B',
  '#4D908E',
  '#577590',
  '#277DA1',
  '#9B5DE5',
  '#F15BB5',
  '#00BBF9',
] as const;

export type UserColor = (typeof USER_COLORS)[number];

export function pickRandomUserColor(): string {
  return USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
}
