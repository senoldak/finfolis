import type { ZodObject } from 'astro/zod';

export const DIZI_KIMLIK: RegExp;
export const diziSemasi: ZodObject<any>;
export function diziYazilari<T extends { id: string; data: { date: Date; dizi?: { kimlik: string; sira: number } } }>(
  post: T,
  adaylar: T[]
): T[];
