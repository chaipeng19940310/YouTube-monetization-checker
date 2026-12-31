export const starts = '2027-02-01'
export const day = () => new Date().toISOString().slice(0, 10)
export function thresholds(date: string = day()) {
  const updated = date >= starts
  return { hours: updated ? 8000 : 4000, shorts: updated ? 20_000_000 : 10_000_000, subs: 1000, updated }
}
export function eligibility(subs: number, uploads: number, hours: number, shorts: number, date: string) {
  const t = thresholds(date)
  return {
    early: subs >= 500 && uploads >= 3 && (hours >= 3000 || shorts >= 3_000_000),
    ads: subs >= t.subs && (hours >= t.hours || shorts >= t.shorts),
    t,
  }
}
export function watch(views: number, minutes: number, hours: number, goal: number) {
  const added = (views * minutes) / 60
  return {
    added,
    remaining: Math.max(0, goal - hours - added),
    needed: Math.ceil((Math.max(0, goal - hours - added) * 60) / minutes),
  }
}
export const rpm = (revenue: number, views: number) => (revenue * 1000) / views
