/** Что гость сделал за это посещение: попадает в титры. Хранится до закрытия вкладки. */
export type Deed = 'push' | 'button' | 'name' | 'box';

const KEY = 'samandar:deeds',
  TAKE = 'samandar:take';

export const deeds = {
  list: () => new Set((sessionStorage.getItem(KEY) ?? '').split(' ').filter(Boolean) as Deed[]),
  add(d: Deed) {
    const all = deeds.list();
    if (all.has(d)) return;
    sessionStorage.setItem(KEY, [...all.add(d)].join(' '));
    document.dispatchEvent(new CustomEvent('deed', { detail: d }));
  },
  /** номер дубля: первый проход по сайту это 1 */
  take: () => Number(sessionStorage.getItem(TAKE) ?? 1),
  next() {
    sessionStorage.setItem(TAKE, String(deeds.take() + 1));
  },
};
