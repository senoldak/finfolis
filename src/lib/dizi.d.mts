import type { ZodType } from 'astro/zod';

export const DIZI_KIMLIK: RegExp;
export const diziSemasi: ZodType<{ kimlik: string; ad: string; sira: number; toplam?: number }, { kimlik: string; ad: string; sira: number; toplam?: number }>;
export function diziYazilari<T extends { id: string; data: { date: Date; dizi?: { kimlik: string; sira: number } } }>(
  post: T,
  adaylar: T[]
): T[];
