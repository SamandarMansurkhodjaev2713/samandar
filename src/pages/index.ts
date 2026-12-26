/** Все типовые страницы. Главную добавляет scripts/pages.mjs. */
import { page as about } from './about.ts';
import { page as contact } from './contact.ts';
import { page as notfound } from './notfound.ts';
import { page as privacy } from './privacy.ts';
import { page as questions } from './questions.ts';
import { page as services } from './services.ts';
import type { Ctx, Page } from './types.ts';
import { pages as work } from './work.ts';
import { page as works } from './works.ts';

export const pages: readonly ((c: Ctx) => Page)[] = [works, ...work, services, about, questions, contact, privacy, notfound];
