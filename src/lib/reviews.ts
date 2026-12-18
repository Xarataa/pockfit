// Client reviews of coaches (69_reviews.sql); the screens are in pages/Reviews.tsx
export type Review = { id: string; name: string | null; stars: number; comment: string | null; reply: string | null; replied_at: string | null; updated_at: string }

// the average, one decimal (4.8)
export function average(rows: Review[]) {
  return rows.length ? Math.round((rows.reduce((s, r) => s + r.stars, 0) / rows.length) * 10) / 10 : 0
}
