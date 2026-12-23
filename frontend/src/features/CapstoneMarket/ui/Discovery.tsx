import { useState } from 'react'
import { ArrowUpRight, ChevronRight, Sparkles } from 'lucide-react'
import { CapstonePost, NOTICE_URL, ROLES, SECTIONS } from '@/entities/capstone'
import { matchTeams, sectionStats } from '../model/browse'
import s from './Market.module.css'

export function SectionGuide({
  posts,
  select,
  unavailable,
}: {
  posts: CapstonePost[]
  select: (section: number) => void
  unavailable: boolean
}) {
  const [first, setFirst] = useState(true)
  const stats = sectionStats(posts, first)
  const max = Math.max(1, ...stats.map(v => v.count))
  return (
    <div className={s.guide}>
      <p>분반을 선택하면 해당 분반을 지망하는 개인과 팀의 글을 모두 볼 수 있어요.</p>
      <div className={s.guideTools}>
        <span>장터 모집 글 기준 · 학교 신청 인원과 달라요</span>
        <select
          aria-label="집계 기준"
          value={first ? 'first' : 'any'}
          onChange={event => setFirst(event.target.value === 'first')}
        >
          <option value="first">1지망 기준</option>
          <option value="any">전체 지망 기준</option>
        </select>
      </div>
      {stats.map(({ id, topics, count }) => (
        <button key={id} onClick={() => select(id)} className={s.sectionRow}>
          <b>{id}분반</b>
          <span>
            {topics}
            {!unavailable && <i style={{ width: (100 * count) / max + '%' }} />}
          </span>
          <span>
            {unavailable ? '—' : count + '건'} <ChevronRight size={16} />
          </span>
        </button>
      ))}
      <a className={s.file} href={NOTICE_URL} rel="noreferrer" target="_blank">
        분반별 상세 안내 보기 <ArrowUpRight size={16} />
      </a>
    </div>
  )
}

export function Recommendations({ posts, select }: { posts: CapstonePost[]; select: (id: string) => void }) {
  const [section, setSection] = useState(0)
  const [role, setRole] = useState('')
  const [skills, setSkills] = useState('')
  const results = matchTeams(posts, { section, role, skills })
  return (
    <div className={s.rec}>
      <p>원하는 조건을 하나 이상 고르세요. 지망 순위와 모집 역할, 일치하는 기술을 반영해 팀을 정렬해요.</p>
      <div className={s.credentialRow}>
        <label>
          희망 분반
          <select value={section} onChange={e => setSection(Number(e.target.value))}>
            <option value={0}>상관없음</option>
            {SECTIONS.map(({ id }) => (
              <option value={id} key={id}>
                {id}분반
              </option>
            ))}
          </select>
        </label>
        <label>
          희망 역할
          <select value={role} onChange={e => setRole(e.target.value)}>
            <option value="">상관없음</option>
            {ROLES.map(r => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        기술 스택
        <input
          value={skills}
          onChange={e => setSkills(e.target.value)}
          maxLength={180}
          placeholder="Python, React처럼 쉼표로 구분하세요"
        />
      </label>
      {(!!section || !!role || !!skills.trim()) && (
        <div aria-live="polite">
          <strong>
            <Sparkles size={18} />
            조건과 맞는 팀 {results.length}개
          </strong>
          {results.map(({ post, reasons }) => (
            <button key={post.id} onClick={() => select(post.id)}>
              <span>
                {post.title}
                <small>{reasons.join(' · ')}</small>
              </span>
              <ChevronRight size={19} />
            </button>
          ))}
          {!results.length && <p>다른 조건을 고르거나 팀을 찾는 글을 직접 등록해 보세요.</p>}
        </div>
      )}
    </div>
  )
}
