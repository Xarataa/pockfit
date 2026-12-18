// disabled main buttons turn grey, not faded coral (review 2026-11-19)
// Shared Tailwind class strings for the redesign 3 (V3) look (colours live in index.css, so every palette works)

export const card = 'sk-card rounded-[16px] bg-card p-4'
export const list = 'sk-card overflow-hidden rounded-[16px] bg-card'
export const row = 'flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0'
export const label = 'mb-1.5 block text-sm font-semibold text-ink'
export const input =
  'h-[50px] w-full rounded-[12px] border-[1.5px] border-line bg-card px-3.5 font-medium text-ink placeholder:text-mut/80 focus:outline-none'
export const textarea =
  'min-h-24 w-full rounded-[12px] border-[1.5px] border-line bg-card px-3.5 py-3 font-medium text-ink placeholder:text-mut/80 focus:outline-none'
export const btn =
  'sk-btn flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-pri px-4 text-[15px] font-bold text-on-pri disabled:bg-field disabled:text-mut'
export const btnSecondary =
  'sk-btn2 flex h-11 w-full items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold text-ink disabled:opacity-50'
export const btnDark =
  'sk-btn-dark flex h-11 items-center justify-center gap-2 rounded-[12px] bg-hero px-4 text-sm font-bold text-white disabled:bg-field disabled:text-mut'
export const btnSmall =
  'sk-btn-sm inline-flex h-11 items-center justify-center rounded-[10px] bg-field px-3 text-[13px] font-bold text-ink'
export const pill = 'sk-pill inline-flex h-10 min-h-0 items-center rounded-full border-[1.5px] px-4 text-sm font-semibold'
export const pillOn = `${pill} border-ink bg-ink text-white`
export const pillOff = `${pill} border-line bg-card text-ink`
export const link = 'font-bold text-pri-ink'
export const h1 = 'big text-[32px]'
export const hint = 'text-[13px] leading-snug text-mut'
export const errorBox = 'rounded-[14px] bg-pri-soft px-4 py-3 text-sm font-semibold text-pri-ink'
export const infoBox = 'rounded-[14px] bg-sec-soft px-4 py-3 text-sm font-semibold text-sec-ink'
// dark panel inside the light sheet (summaries); hero stays dark in every palette, so white text works
export const board = 'sk-board rounded-[20px] bg-hero p-4 text-white'
export const boardMut = 'text-hero-mut'
// a form opened inside a screen
export const formBox = 'sk-card flex flex-col gap-3 rounded-[16px] bg-card p-4'
// section heading above a white list or box
export const secTitle = 'big text-[18px]'
