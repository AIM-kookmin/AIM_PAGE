'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import useSWR from 'swr'
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Compass,
  GraduationCap,
  LoaderCircle,
  Paperclip,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import {
  APPLICATION_URL,
  CapstonePost,
  KIND_LABELS,
  NOTICE_URL,
  ROLES,
  SECTIONS,
  STATUS_LABELS,
} from '@/entities/capstone'
import { deadlineLabel, emptyFilters, filterPosts, Filters } from '../model/browse'
import { marketRequest } from '../model/request'
import { Editor } from './Editor'
import { Details } from './Details'
import { Recommendations, SectionGuide } from './Discovery'
import s from './Market.module.css'

type Overlay =
  | { page: 'editor'; post?: CapstonePost }
  | { page: 'details'; id: string }
  | { page: 'guide' | 'match' }

function Dialog({
  title,
  children,
  close,
  busy,
}: {
  title: string
  children: ReactNode
  close: () => void
  busy: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      onCancel={e => {
        e.preventDefault()
        close()
      }}
      onClick={e => {
        if (e.target === dialog.current) close()
      }}
      aria-labelledby="market-title"
    >
      <div className={s.dialogShell}>
        <div className={s.dialogHead}>
          <h2 id="market-title">{title}</h2>
          <button aria-label="닫기" disabled={busy} onClick={close}>
            <X size={21} />
          </button>
        </div>
        <div className={s.dialogContent}>{children}</div>
      </div>
    </dialog>
  )
}

function PostCard({ post, open }: { post: CapstonePost; open: () => void }) {
  const team = post.kind === 'team'
  const Icon = team ? UsersRound : UserRound
  return (
    <button className={s.card} onClick={open}>
      <span className={s.meta}>
        <span className={team ? s.team : s.person}>
          <Icon size={15} />
          {KIND_LABELS[post.kind]}
        </span>
        <span data-status={post.status}>{STATUS_LABELS[post.status]}</span>
      </span>
      <strong>{post.title}</strong>
      <span className={s.byline}>
        {post.name} · {team ? `현재 ${post.teamSize}명 · ${post.openings}명 모집` : post.department}
      </span>
      <span className={s.cardRoles}>{post.roles.join(' · ')}</span>
      <span className={s.tags}>
        {post.skills.slice(0, 3).map(skill => (
          <span key={skill}>{skill}</span>
        ))}
        {post.skills.length > 3 && <span>+{post.skills.length - 3}</span>}
      </span>
      <span className={s.cardFoot}>
        <span>{post.sections.map(id => id + '분반').join(' → ')}</span>
        {post.attachment && <Paperclip size={15} aria-label="첨부 파일 있음" />}
        <ChevronRight size={17} />
      </span>
    </button>
  )
}

function SearchBar({ filters, update }: { filters: Filters; update: (values: Partial<Filters>) => void }) {
  return (
    <div className={s.filters}>
      <label className={s.search}>
        <Search size={18} />
        <input
          type="search"
          value={filters.search}
          aria-label="모집 글 검색"
          placeholder="이름, 주제, 기술 스택 검색"
          onChange={e => update({ search: e.target.value })}
        />
      </label>
      <select
        aria-label="희망 분반"
        value={filters.section}
        onChange={e => update({ section: Number(e.target.value) })}
      >
        <option value={0}>모든 분반</option>
        {SECTIONS.map(({ id }) => (
          <option key={id} value={id}>
            {id}분반
          </option>
        ))}
      </select>
      <select aria-label="역할" value={filters.role} onChange={e => update({ role: e.target.value })}>
        <option value="">모든 역할</option>
        {ROLES.map(role => (
          <option key={role}>{role}</option>
        ))}
      </select>
      <label className={s.check}>
        <input
          type="checkbox"
          checked={filters.includeClosed}
          onChange={e => update({ includeClosed: e.target.checked })}
        />
        모집 완료 포함
      </label>
    </div>
  )
}

const tabs = { all: '전체', ...KIND_LABELS }

/** College-wide board. No club session or registration is required. */
export function CapstoneMarket() {
  const { data, error, isLoading, mutate } = useSWR<{ posts: CapstonePost[] }>(
    '/api/capstone',
    marketRequest,
    {
      refreshInterval: 60000,
      shouldRetryOnError: false,
    },
  )
  const [deadline, setDeadline] = useState('')
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [filters, setFilters] = useState(emptyFilters)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [notice, setNotice] = useState('')
  const expired = deadline === '신청 마감'
  const posts = data?.posts ?? []
  const visible = filterPosts(posts, filters)

  useEffect(() => {
    const update = () => setDeadline(deadlineLabel(Date.now()))
    update()
    const timer = window.setInterval(update, 15000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!dirty) return
    function preventLoss(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', preventLoss)
    return () => window.removeEventListener('beforeunload', preventLoss)
  }, [dirty])

  function close() {
    if (busy || (dirty && !window.confirm('작성 중인 내용을 지우고 닫을까요?'))) return
    setDirty(false)
    setOverlay(null)
  }
  function saved(message: string) {
    setOverlay(null)
    setDirty(false)
    setNotice(message)
    void mutate()
  }
  function create() {
    setOverlay({ page: 'editor' })
  }
  function guide() {
    setOverlay({ page: 'guide' })
  }
  const title =
    overlay?.page === 'editor'
      ? overlay.post
        ? '모집 글 수정'
        : '모집 글 등록'
      : overlay?.page === 'guide'
        ? '분반 안내와 관심도'
        : overlay?.page === 'details'
          ? '모집 글 상세'
          : '맞춤 팀 찾기'
  const hasFilters = !!(filters.search || filters.section || filters.role || filters.kind !== 'all')
  return (
    <div className={s.market}>
      <header className={s.header}>
        <nav className={s.inner} aria-label="장터 메뉴">
          <a className={s.logo} href="/capstone">
            <img src="/capstone-mark.svg" alt="" width={36} height={36} />
            소융대<span>국민대학교 소프트웨어융합대학</span>
          </a>
          <button onClick={guide}>
            <GraduationCap size={18} />
            분반 안내
          </button>
          <a className={s.noticeLink} href={NOTICE_URL} target="_blank" rel="noreferrer">
            학교 공지
            <ArrowUpRight size={16} />
          </a>
          <button className={s.primary} onClick={create} disabled={expired || isLoading || !!error}>
            <Plus size={18} />
            {expired ? '등록 마감' : '글 등록하기'}
          </button>
        </nav>
      </header>
      <main className={s.inner}>
        <section className={s.hero}>
          <div className={s.intro}>
            <p>
              2027학년도 1학기 <span /> 다학제간캡스톤디자인
            </p>
            <h1>캡스톤 장터</h1>
            <p>관심 분야와 목표가 맞는 팀과 팀원을 찾아보세요.</p>
            <div className={s.deadline}>
              <strong>{deadline}</strong>
              <span>
                <CalendarDays size={16} />
                분반 신청 1. 8.(금) 18:00까지
              </span>
              <a href={expired ? NOTICE_URL : APPLICATION_URL} target="_blank" rel="noreferrer">
                {expired ? '학교 공지' : '신청서 열기'}
                <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
          <img className={s.art} src="/capstone-team.svg" alt="" width={546} height={306} />
        </section>

        <section className={s.board} aria-label="모집 게시판">
          <div className={s.tabs}>
            {(Object.keys(tabs) as Filters['kind'][]).map(kind => (
              <button
                key={kind}
                aria-pressed={filters.kind === kind}
                onClick={() => setFilters({ ...filters, kind })}
              >
                {tabs[kind]}
                {data && <span>{filterPosts(posts, { ...filters, kind }).length}</span>}
              </button>
            ))}
            <button
              className={s.match}
              onClick={() => setOverlay({ page: 'match' })}
              disabled={!!error || isLoading}
            >
              <Sparkles size={17} />
              맞춤 팀 찾기
            </button>
          </div>
          <SearchBar filters={filters} update={values => setFilters({ ...filters, ...values })} />
          {error ? (
            <div role="alert" className={s.blank}>
              <strong>{error.message}</strong>
              <button className={s.secondary} onClick={() => mutate()}>
                <RotateCw size={15} />
                다시 시도
              </button>
            </div>
          ) : isLoading ? (
            <div role="status" className={s.blank}>
              <LoaderCircle className={s.spin} />
              모집 글을 불러오고 있어요.
            </div>
          ) : visible.length ? (
            <div className={s.grid}>
              {visible.map(post => (
                <PostCard
                  key={post.id}
                  post={post}
                  open={() => setOverlay({ page: 'details', id: post.id })}
                />
              ))}
            </div>
          ) : (
            <div className={s.blank} role="status">
              <Compass size={32} />
              <strong>
                {hasFilters
                  ? '조건에 맞는 글이 없어요.'
                  : expired
                    ? '분반 신청이 마감됐어요.'
                    : '첫 번째 팀을 찾고 계신가요?'}
              </strong>
              {hasFilters ? (
                <button className={s.secondary} onClick={() => setFilters(emptyFilters)}>
                  필터 초기화
                </button>
              ) : (
                !expired && (
                  <>
                    <p>아직 모집 중인 글이 없어요. 관심 있는 주제부터 소개해 보세요.</p>
                    <button className={s.primary} onClick={create}>
                      첫 글 등록하기 <Plus size={17} />
                    </button>
                  </>
                )
              )}
            </div>
          )}
        </section>
        <footer className={s.footer}>
          <span>장터에 글을 올린 뒤에도 학교 분반 신청은 별도로 해야 해요.</span>
          <a href={NOTICE_URL} rel="noreferrer" target="_blank">
            학교 공지 보기 <ArrowUpRight size={15} />
          </a>
        </footer>
      </main>

      {notice && (
        <p className={s.toast} role="status">
          <CheckCircle2 size={18} />
          {notice}
        </p>
      )}
      {overlay && (
        <Dialog key={overlay.page} title={title} close={close} busy={busy}>
          {overlay.page === 'guide' && (
            <SectionGuide
              posts={posts}
              unavailable={!!error || isLoading}
              select={section => {
                setFilters({ ...emptyFilters, section })
                close()
              }}
            />
          )}
          {overlay.page === 'match' && (
            <Recommendations posts={posts} select={id => setOverlay({ page: 'details', id })} />
          )}
          {overlay.page === 'details' && (
            <Details
              id={overlay.id}
              expired={expired}
              setBusy={setBusy}
              edit={post => setOverlay({ page: 'editor', post })}
              changed={saved}
            />
          )}
          {overlay.page === 'editor' && (
            <Editor
              post={overlay.post}
              onCancel={close}
              onDirtyChange={setDirty}
              onSavingChange={setBusy}
              onSaved={post => {
                setFilters({ ...emptyFilters, includeClosed: post.status === 'closed' })
                saved(overlay.post ? '모집 글을 수정했어요.' : '모집 글을 등록했어요.')
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  )
}
