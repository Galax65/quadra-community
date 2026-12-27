/** I numeri e i pezzi di HTML comuni alle pagine dei corrispettivi. PURO: niente DOM. */
export const fmt = (n: number, dec = 2): string => (Number.isFinite(n) ? n : 0).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions)
export const eur = (n: number): string => '€ ' + fmt(n)
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/** Solo la codifica JS: l'attributo intero passa poi da esc() una volta sola. */
export const q = (s: string): string => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
export const num = (n: number | null | undefined): string => (n == null ? '' : String(n).replace('.', ','))
export const pct = (n: number): string => `${fmt(n, n % 1 ? 2 : 0)}%`
export const campo = (etichetta: string, controllo: string, stretto?: string): string =>
  `<label class="dg-f"${stretto ? ` style="flex:0 0 ${stretto}"` : ''}><span>${esc(etichetta)}</span>${controllo}</label>`
