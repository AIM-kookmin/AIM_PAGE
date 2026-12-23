import { FormEvent, useEffect, useState } from 'react'
import { ArrowUpRight, Download, Link2, LoaderCircle, Mail, PencilLine, Trash2 } from 'lucide-react'
import {
  CapstonePost,
  CapstoneStatus,
  credentialsSchema,
  KIND_LABELS,
  STATUS_LABELS,
} from '@/entities/capstone'
import { marketRequest } from '../model/request'
import s from './Market.module.css'

interface DetailProps {
  id: string
  expired: boolean
  edit: (post: CapstonePost) => void
  changed: (notice: string) => void
  setBusy: (busy: boolean) => void
}

function Management({
  post,
  expired,
  edit,
  changed,
  setBusy,
}: Omit<DetailProps, 'id'> & { post: CapstonePost }) {
  const [action, setAction] = useState<'delete' | 'status' | null>(null)
  const [status, setStatus] = useState<CapstoneStatus>(post.status === 'closed' ? 'open' : 'closed')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const result = credentialsSchema.safeParse({
      studentId: form.get('studentId'),
      password: form.get('password'),
    })
    if (!result.success) {
      setError(result.error.issues[0].message)
      return
    }
    setBusy(true)
    setPending(true)
    setError('')
    try {
      await marketRequest('/api/capstone/' + post.id, {
        method: action === 'delete' ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credentials: result.data,
          ...(action === 'status' ? { status: expired ? 'closed' : status } : {}),
        }),
      })
      changed(action === 'delete' ? '모집 글을 삭제했어요.' : '모집 상태를 변경했어요.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
      setBusy(false)
    }
  }
  if (!action)
    return (
      <div className={s.manage}>
        {post.status !== 'closed' && (
          <button onClick={() => edit(post)}>
            <PencilLine size={15} />글 수정
          </button>
        )}
        {(!expired || post.status !== 'closed') && (
          <button onClick={() => setAction('status')}>상태 변경</button>
        )}
        <button onClick={() => setAction('delete')}>
          <Trash2 size={15} />
          삭제
        </button>
      </div>
    )
  return (
    <form className={s.manageForm} onSubmit={submit}>
      {action === 'delete' ? (
        <strong>글과 첨부 파일을 삭제할까요? 삭제하면 되돌릴 수 없어요.</strong>
      ) : (
        <label>
          새 모집 상태
          <select
            value={expired ? 'closed' : status}
            onChange={event => setStatus(event.target.value as CapstoneStatus)}
          >
            {(Object.keys(STATUS_LABELS) as CapstoneStatus[])
              .filter(key => key !== post.status && (!expired || key === 'closed'))
              .map(key => (
                <option key={key} value={key}>
                  {STATUS_LABELS[key]}
                </option>
              ))}
          </select>
        </label>
      )}
      {action === 'status' && (
        <p>
          {status === 'closed' || expired
            ? '모집을 완료하면 연락처, 포트폴리오와 첨부 자료가 숨겨져요. 본문은 계속 공개돼요.'
            : '모집 중이거나 협의 중에는 연락처와 자료가 공개돼요.'}
        </p>
      )}
      <p>글 등록 시 입력한 학번과 게시글 전용 비밀번호를 입력하세요.</p>
      <div className={s.credentialRow}>
        <label>
          학번
          <input
            required
            autoComplete="off"
            inputMode="numeric"
            maxLength={8}
            name="studentId"
            placeholder="8자리"
          />
        </label>
        <label>
          게시글 비밀번호
          <input required type="password" autoComplete="off" name="password" maxLength={72} />
        </label>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.manage}>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setAction(null)
            setError('')
          }}
        >
          취소
        </button>
        <button disabled={pending} type="submit" className={action === 'delete' ? s.danger : s.primary}>
          {pending ? '처리 중…' : action === 'delete' ? '삭제하기' : '상태 저장'}
        </button>
      </div>
    </form>
  )
}

export function Details({ id, ...props }: DetailProps) {
  const url = '/api/capstone/' + id
  const [post, setPost] = useState<CapstonePost>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  // Never initialize the status selector or display contact details from a previous visit.
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    marketRequest<{ post: CapstonePost }>(url, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setPost(data.post)
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [url, retry])
  if (error)
    return (
      <div role="alert" className={s.blank}>
        {error}
        <button className={s.secondary} onClick={() => setRetry(n => n + 1)}>
          다시 시도
        </button>
      </div>
    )
  if (!post)
    return (
      <p className={s.blank} role="status">
        <LoaderCircle className={s.spin} />
        상세 글을 불러오고 있어요.
      </p>
    )
  const mail = !/^https:\/\//i.test(post.contact)
  const team = post.kind === 'team'
  return (
    <article className={s.detail}>
      <div className={s.meta}>
        <span className={team ? s.team : s.person}>{KIND_LABELS[post.kind]}</span>
        <span data-status={post.status}>{STATUS_LABELS[post.status]}</span>
      </div>
      <h3>{post.title}</h3>
      <p>
        {post.name} · {team ? `현재 ${post.teamSize}명 · ${post.openings}명 모집` : post.department}
      </p>
      <dl>
        <dt>희망 분반</dt>
        <dd>{post.sections.map(n => n + '분반').join(' → ')}</dd>
        <dt>{team ? '모집 역할' : '희망 역할'}</dt>
        <dd>{post.roles.join(' · ')}</dd>
        <dt>기술 스택</dt>
        <dd>{post.skills.join(' · ')}</dd>
        {post.styles.length > 0 && (
          <>
            <dt>협업 스타일</dt>
            <dd>{post.styles.join(' · ')}</dd>
          </>
        )}
      </dl>
      <p className={s.description}>{post.description}</p>
      {post.status === 'closed' && (
        <p>
          모집이 완료되어 연락처와 자료를 숨겼어요.{!props.expired && ' 글을 수정하려면 모집을 재개하세요.'}
        </p>
      )}
      {post.portfolio && (
        <a className={s.file} target="_blank" rel="noopener noreferrer" href={post.portfolio}>
          <Link2 size={18} />
          포트폴리오 보기
          <ArrowUpRight size={16} />
        </a>
      )}
      {post.attachment && (
        <a className={s.file} href={url + '/file'} download>
          <Download size={18} />
          {post.attachment.name}
        </a>
      )}
      {post.status !== 'closed' && (
        <a
          className={s.primary}
          target="_blank"
          rel="noopener noreferrer"
          href={mail ? 'mailto:' + post.contact : post.contact}
        >
          {mail ? (
            <>
              <Mail size={18} />
              {post.contact}
            </>
          ) : (
            <>
              연락하기
              <ArrowUpRight size={17} />
            </>
          )}
        </a>
      )}
      <Management post={post} {...props} />
    </article>
  )
}
