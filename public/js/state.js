/** state.js — single shared state object + hooks wired up by app.js */
export const S = {
  config: null, filters: null,
  salesperson: localStorage.getItem('sp') || null,
  materialGroup: localStorage.getItem('mg') || 'all',
  ownership: 'all',
  dash: null,
  route: 'pipeline',
  hooks: { refresh: async () => {}, rerender: () => {}, openCustomer: () => {}, renderChrome: () => {} },
};
export const spLabel = () => (S.salesperson === 'all' ? 'All Salespersons' : S.salesperson);
export const mgLabel = () => (S.materialGroup === 'all' ? '' : S.materialGroup);
