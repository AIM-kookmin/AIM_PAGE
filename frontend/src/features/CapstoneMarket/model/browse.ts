import { CapstonePost, MARKET_DEADLINE, SECTIONS } from '@/entities/capstone'

export interface Filters {
  kind: 'all' | CapstonePost['kind']
  section: number
  role: string
  search: string
  includeClosed: boolean
}

export const emptyFilters: Filters = { kind: 'all', section: 0, role: '', search: '', includeClosed: false }

/** Compare calendar dates in Seoul, not the viewer's time zone. */
export function deadlineLabel(now: number): string {
  const deadline = Date.parse(MARKET_DEADLINE)
  if (now >= deadline) return '신청 마감'
  const koreaDay = (ms: number) => Math.floor((ms + 9 * 3600000) / 86400000)
  const days = koreaDay(deadline) - koreaDay(now)
  return days ? `D-${days}` : 'D-Day'
}

export function filterPosts(posts: CapstonePost[], filters: Filters) {
  const { kind, section, role, search, includeClosed } = filters
  const words = search.toLowerCase().trim().split(/\s+/)
  return posts
    .filter(post => {
      if (post.hidden || (!includeClosed && post.status === 'closed')) return false
      if (kind !== 'all' && post.kind !== kind) return false
      if (section && !post.sections.includes(section)) return false
      if (role && !post.roles.includes(role)) return false
      const haystack = [
        post.title,
        post.name,
        post.department,
        post.description,
        ...post.roles,
        ...post.skills,
        ...post.styles,
      ]
        .join(' ')
        .toLowerCase()
      return words.every(word => haystack.includes(word))
    })
    .sort((a, b) => Number(a.status === 'closed') - Number(b.status === 'closed'))
}

/** Count listings, not unique students or official enrollment. */
export function sectionStats(posts: CapstonePost[], firstOnly: boolean) {
  return SECTIONS.map(section => {
    const matching = posts.filter(
      p =>
        !p.hidden &&
        p.status !== 'closed' &&
        (firstOnly ? p.sections[0] === section.id : p.sections.includes(section.id)),
    )
    return { ...section, count: matching.length }
  })
}

export interface Preferences {
  section: number
  role: string
  skills: string
}

/** Prioritize a shared first choice and role. A skill counts once. */
export function matchTeams(posts: CapstonePost[], { section, role, skills }: Preferences) {
  const wanted = new Set(
    skills
      .toLowerCase()
      .split(/[,\n]/)
      .map(skill => skill.trim())
      .filter(Boolean),
  )
  return posts
    .filter(post => post.kind === 'team' && !post.hidden && post.status !== 'closed')
    .map(post => {
      const rank = post.sections.indexOf(section)
      const reasons: string[] = []
      let score = 0
      if (rank >= 0) {
        reasons.push(`${section}분반 ${rank + 1}지망`)
        score += 5 - rank
      }
      if (role && post.roles.includes(role)) {
        reasons.push(`${role} 모집`)
        score += 4
      }
      const matches = Array.from(new Set(post.skills.map(skill => skill.toLowerCase()))).filter(skill =>
        wanted.has(skill),
      )
      if (matches.length) {
        reasons.push(...matches)
        score += Math.min(3, matches.length)
      }
      return { post, score, reasons }
    })
    .filter(team => team.score > 0)
    .sort((a, b) => b.score - a.score)
}
