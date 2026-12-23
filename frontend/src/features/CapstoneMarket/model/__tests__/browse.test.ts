import { CapstonePost, credentialsSchema, draftSchema } from '@/entities/capstone'
import { deadlineLabel, emptyFilters, filterPosts, matchTeams, sectionStats } from '../browse'

const draft = {
  kind: 'team' as const,
  title: '교내 AI 튜터를 만들어요',
  name: '오픈랩',
  department: '',
  description: '교육 연구를 함께할 팀원을 모집해요.',
  roles: ['백엔드'],
  sections: [4, 6],
  skills: ['Python', 'RAG'],
  styles: ['저녁 활동'],
  teamSize: 2,
  openings: 1,
  portfolio: '',
  contact: 'person@example.org',
}
const post: CapstonePost = {
  ...draft,
  id: 'a',
  createdAt: '2026-12-21',
  updatedAt: '2026-12-21',
  attachment: null,
  status: 'open',
  hidden: false,
}
const person: CapstonePost = {
  ...post,
  id: 'b',
  kind: 'person',
  department: '인공지능학부',
  roles: ['연구'],
  sections: [6, 1],
}
const closed: CapstonePost = { ...post, id: 'c', status: 'closed' }
const hidden: CapstonePost = { ...post, id: 'd', hidden: true }
const posts = [closed, hidden, post, person]

it('switches at Seoul midnight and expires exactly at the school deadline', () => {
  expect(deadlineLabel(Date.parse('2027-01-07T14:59:59Z'))).toBe('D-1')
  expect(deadlineLabel(Date.parse('2027-01-07T15:00:00Z'))).toBe('D-Day')
  expect(deadlineLabel(Date.parse('2027-01-08T08:59:59Z'))).toBe('D-Day')
  expect(deadlineLabel(Date.parse('2027-01-08T09:00:00Z'))).toBe('신청 마감')
})

it('combines secondary choices, role, type and case-insensitive search without exposing hidden rows', () => {
  expect(
    filterPosts(posts, { ...emptyFilters, section: 6, role: '백엔드', kind: 'team', search: 'pyTHon 저녁' }),
  ).toEqual([post])
  expect(filterPosts(posts, { ...emptyFilters, includeClosed: true })).toEqual([post, person, closed])
  expect(filterPosts(posts, { ...emptyFilters, search: 'person@example.org' })).toHaveLength(0)
  expect(sectionStats(posts, true)[5].count).toBe(1)
  expect(sectionStats(posts, false)[5].count).toBe(2)
})

it('explains matching teams only and favors shared first choices without double-counting skills', () => {
  const second = { ...post, id: 'e', sections: [6, 4] }
  const results = matchTeams([second, ...posts], { role: '백엔드', skills: 'PYTHON, Python', section: 4 })
  expect(results.map(item => item.post.id)).toEqual(['a', 'e'])
  expect(results[0].reasons).toEqual(['4분반 1지망', '백엔드 모집', 'python'])
  expect(matchTeams(posts, { role: '', section: 0, skills: '' })).toEqual([])
})

it('keeps contact links safe and refuses to mix identity fields with public content', () => {
  expect(draftSchema.safeParse(draft).success).toBe(true)
  for (const patch of [
    { sections: [4, 4] },
    { sections: [1, 2, 3, 4] },
    { sections: [9] },
    { sections: [] },
    { openings: 0 },
    { studentId: '20231234' },
    { kind: 'person' },
    { password: 'test-pass' },
    { contact: 'javascript:alert(0)' },
    { portfolio: 'http://example.org' },
    { portfolio: 'https://user@evil.example' },
  ])
    expect(draftSchema.safeParse({ ...draft, ...patch }).success).toBe(false)
  expect(credentialsSchema.safeParse({ studentId: '20231234', password: '        ' }).success).toBe(false)
  expect(credentialsSchema.safeParse({ studentId: '123', password: 'example-only' }).success).toBe(false)
})
