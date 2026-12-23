'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, Download, Eye, EyeOff, RefreshCw, Search, Trash2 } from 'lucide-react'
import { type CapstonePost, KIND_LABELS, STATUS_LABELS } from '@/entities/capstone'

const endpoint = '/api/capstone/admin'
const button =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm transition-colors hover:bg-white/10 disabled:opacity-50'
const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium' })

async function request(options: RequestInit) {
  const response = await fetch(endpoint, { ...options, cache: 'no-store' }).catch(() => {
    throw new Error('서버에 연결할 수 없습니다. 네트워크를 확인한 뒤 다시 시도하세요.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    throw new Error(data?.error || '요청을 처리하지 못했습니다. 관리자 로그인을 확인한 뒤 다시 시도하세요.')
  }
  return data
}

function PostDetails({ post }: { post: CapstonePost }) {
  return (
    <div className="space-y-4 border-t border-white/10 p-4 text-sm text-gray-200 sm:p-5">
      <p className="whitespace-pre-wrap leading-6">{post.description}</p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 [&>dt]:text-gray-400">
        <dt>희망 분반</dt>
        <dd>{post.sections.map(id => `${id}분반`).join(' → ')}</dd>
        {post.kind === 'team' && (
          <>
            <dt>모집 인원</dt>
            <dd>
              현재 {post.teamSize}명 · 추가 {post.openings}명
            </dd>
          </>
        )}
        <dt>역할</dt>
        <dd>{post.roles.join(', ')}</dd>
        <dt>기술</dt>
        <dd>{post.skills.join(', ')}</dd>
        {!!post.styles.length && (
          <>
            <dt>협업 방식</dt>
            <dd>{post.styles.join(', ')}</dd>
          </>
        )}
        <dt>연락처</dt>
        <dd>{post.contact}</dd>
        {post.portfolio && (
          <>
            <dt>포트폴리오</dt>
            <dd>{post.portfolio}</dd>
          </>
        )}
        {post.attachment && (
          <>
            <dt>첨부 자료</dt>
            <dd>
              <a
                className="text-violet-300 underline underline-offset-4"
                href={`/api/capstone/${post.id}/file`}
                download
              >
                <Download aria-hidden className="mr-1 inline" size={15} />
                {post.attachment.name} ({Math.ceil(post.attachment.size / 1024)} KB)
              </a>
            </dd>
          </>
        )}
      </dl>
    </div>
  )
}

/** 소융대 장터의 공개 글과 숨긴 글을 검토하고 관리합니다. */
export default function CapstoneManagementPage() {
  const [posts, setPosts] = useState<CapstonePost[]>([])
  const [query, setQuery] = useState('')
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setNotice('')
    request({ signal: controller.signal })
      .then(data => {
        if (!Array.isArray(data.posts)) throw new Error('게시글 목록을 확인할 수 없습니다.')
        if (!controller.signal.aborted) setPosts(data.posts)
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setPosts([])
        setError(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [refresh])

  async function moderate(post: CapstonePost, action: 'toggle' | 'delete') {
    const deleting = action === 'delete'
    if (
      deleting &&
      !window.confirm(`‘${post.title}’ 글과 첨부 자료를 영구 삭제할까요? 삭제 후 복구할 수 없습니다.`)
    )
      return
    setSaving(true)
    setNotice('')
    setError('')
    try {
      const data = await request({
        method: deleting ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deleting ? { id: post.id } : { id: post.id, hidden: !post.hidden }),
      })
      if (!data.ok) throw new Error('변경 결과를 확인하려면 목록을 새로고침하세요.')
      setPosts(current =>
        deleting
          ? current.filter(item => item.id !== post.id)
          : current.map(item => (item.id === post.id ? { ...item, hidden: !post.hidden } : item)),
      )
      setNotice(
        deleting
          ? '게시글을 삭제했습니다.'
          : post.hidden
            ? '게시글을 다시 공개했습니다.'
            : '게시글을 숨겼습니다.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : '변경을 저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const search = query.trim().toLowerCase()
  const filtered = posts.filter(
    post =>
      (!hiddenOnly || post.hidden) &&
      [post.title, post.name, post.department, post.description].some(value =>
        value.toLowerCase().includes(search),
      ),
  )
  const busy = loading || saving

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">소융대 캡스톤 장터 관리</h1>
        <Link
          href="/capstone"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-violet-300"
        >
          장터 보기 <ArrowUpRight size={16} aria-hidden />
        </Link>
      </header>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex w-full items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 focus-within:border-violet-400 sm:w-auto sm:flex-1">
          <Search size={18} className="text-gray-400" aria-hidden />
          <input
            type="search"
            aria-label="게시글 검색"
            placeholder="제목, 작성자, 학과, 내용 검색"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hiddenOnly}
            onChange={e => setHiddenOnly(e.target.checked)}
            className="size-4 accent-violet-500"
          />
          숨긴 글만 ({posts.filter(post => post.hidden).length})
        </label>
        <button disabled={busy} className={button} onClick={() => setRefresh(value => value + 1)}>
          <RefreshCw aria-hidden size={15} className={loading ? 'animate-spin' : ''} /> 새로고침
        </button>
      </div>

      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      <p role="status" className="text-sm text-gray-400">
        {loading
          ? '게시글을 불러오는 중입니다.'
          : saving
            ? '변경을 저장하는 중입니다.'
            : notice || `게시글 ${filtered.length}개`}
      </p>
      {!loading && !error && !filtered.length && (
        <p className="py-12 text-center text-gray-400">표시할 게시글이 없습니다.</p>
      )}
      <ul className="divide-y divide-white/10 overflow-hidden rounded-xl bg-white/[0.04]" aria-busy={busy}>
        {filtered.map(post => (
          <li key={post.id} className="flex flex-col [overflow-wrap:anywhere] lg:flex-row lg:items-start">
            <details className="group min-w-0 flex-1">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-white/5 sm:p-5 [&::-webkit-details-marker]:hidden">
                <ChevronDown aria-hidden size={18} className="shrink-0 text-gray-400 group-open:rotate-180" />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                    <span className={post.hidden ? 'text-amber-300' : 'text-emerald-300'}>
                      {post.hidden ? '숨김' : '공개'}
                    </span>
                    {KIND_LABELS[post.kind]} · {STATUS_LABELS[post.status]}
                  </span>
                  <strong className="my-1 block text-white">{post.title}</strong>
                  <span className="text-sm text-gray-400">
                    {[post.name, post.department, dateFormat.format(new Date(post.createdAt))]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </summary>
              <PostDetails post={post} />
            </details>
            <div className="flex shrink-0 gap-2 px-4 pb-4 lg:py-5">
              <button className={button} disabled={busy} onClick={() => moderate(post, 'toggle')}>
                {post.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
                {post.hidden ? '다시 공개' : '숨기기'}
              </button>
              <button
                className={`${button} text-red-300`}
                disabled={busy}
                onClick={() => moderate(post, 'delete')}
              >
                <Trash2 size={16} aria-hidden /> 삭제
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
