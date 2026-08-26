import type { Request } from 'express';

export const getCookie = <T = string>(cookieName: string) => {
  return (req: Request): T | null => {
    return (req?.cookies?.[cookieName] as T) ?? null;
  };
};
