'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, LockKeyhole, Paperclip, UserRound, Users, X } from 'lucide-react'
import {
  credentialsSchema,
  draftSchema,
  ROLES,
  SECTIONS,
  STYLES,
  validateAttachment,
  type CapstoneDraft,
  type CapstonePost,
} from '@/entities/capstone'
import { marketRequest } from '../model/request'
import s from './Editor.module.css'

interface EditorProps {
  post?: CapstonePost
  onSaved: (post: CapstonePost) => void
  onCancel: () => void
  onDirtyChange: (dirty: boolean) => void
  onSavingChange?: (saving: boolean) => void
}

const steps = ['모집 정보', '미리보기', '관리 정보']
const emptyDraft: CapstoneDraft = {
  kind: 'person',
  title: '',
  name: '',
  department: '',
  description: '',
  contact: '',
  portfolio: '',
  teamSize: 1,
  openings: 0,
  sections: [],
  roles: [],
  skills: [],
  styles: [],
}

function toggle<T>(items: T[], value: T) {
  return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
}

function Preview({ draft, filename }: { draft: CapstoneDraft; filename?: string }) {
  const team = draft.kind === 'team'
  return (
    <>
      <article className={s.preview}>
        <strong>{team ? '팀원 구해요' : '팀 구해요'}</strong>
        <h3>{draft.title}</h3>
        <p>
          {draft.name} · {team ? `현재 ${draft.teamSize}명 · ${draft.openings}명 모집` : draft.department}
        </p>
        <dl>
          <dt>희망 분반</dt>
          <dd>{draft.sections.map(id => `${id}분반`).join(' → ')}</dd>
          <dt>{team ? '모집 역할' : '희망 역할'}</dt>
          <dd>{draft.roles.join(', ')}</dd>
          <dt>기술 스택</dt>
          <dd>{draft.skills.join(', ')}</dd>
          {!!draft.styles.length && (
            <>
              <dt>협업 스타일</dt>
              <dd>{draft.styles.join(' · ')}</dd>
            </>
          )}
        </dl>
        <p className={s.bio}>{draft.description}</p>
        <dl>
          <dt>연락 방법</dt>
          <dd>{draft.contact}</dd>
          {draft.portfolio && (
            <>
              <dt>포트폴리오</dt>
              <dd>{draft.portfolio}</dd>
            </>
          )}
          {filename && (
            <>
              <dt>첨부 파일</dt>
              <dd>{filename}</dd>
            </>
          )}
        </dl>
      </article>
      <p className={s.notice}>
        연락 방법과 첨부 파일까지 누구나 볼 수 있어요. 학번, 전화번호 등 개인정보가 포함되지 않았는지
        확인하세요.
      </p>
    </>
  )
}

/** Keeps drafts and files in memory until the user submits post-specific credentials. */
export function Editor({ post, onSaved, onCancel, onDirtyChange, onSavingChange }: EditorProps) {
  const [draft, setDraft] = useState<CapstoneDraft>(() => {
    if (!post) return emptyDraft
    // Copy only editable fields, never server-owned metadata.
    return Object.fromEntries(
      Object.keys(emptyDraft).map(key => [key, post[key as keyof CapstoneDraft]]),
    ) as CapstoneDraft
  })
  const [skills, setSkills] = useState(draft.skills.join(', '))
  const [step, setStep] = useState(0)
  const [credentials, setCredentials] = useState({ studentId: '', password: '' })
  const [confirm, setConfirm] = useState('')
  const [file, setFile] = useState<File>()
  const [removed, setRemoved] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)
  const focusInvalid = useRef(false)
  const team = draft.kind === 'team'
  const attachment = file ?? (!removed ? post?.attachment : null)

  useEffect(() => {
    if (form.current?.contains(document.activeElement) || step !== 0) {
      form.current?.focus({ preventScroll: true })
      form.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [step])

  useEffect(() => {
    if (error) alert.current?.focus()
  }, [error])

  useEffect(() => {
    if (!focusInvalid.current) return
    focusInvalid.current = false
    const invalid = form.current?.querySelector('[data-invalid]')
    invalid?.closest('label, fieldset')?.querySelector<HTMLElement>('input,textarea,button')?.focus()
  }, [fieldErrors])

  function hint(name: keyof CapstoneDraft) {
    if (!fieldErrors[name]) return null
    return (
      <span className={s.hint} role="alert" data-invalid>
        {fieldErrors[name]}
      </span>
    )
  }

  function changed(...fields: string[]) {
    setError('')
    if (fields.some(field => fieldErrors[field])) {
      const next = { ...fieldErrors }
      fields.forEach(field => delete next[field])
      setFieldErrors(next)
    }
    onDirtyChange(true)
  }

  function update(patch: Partial<CapstoneDraft>) {
    setDraft({ ...draft, ...patch })
    changed(...Object.keys(patch))
  }

  function tags(key: 'roles' | 'styles', options: readonly string[], max: number) {
    return (
      <div className={s.tags}>
        {options.map(tag => {
          const selected = draft[key].includes(tag)
          return (
            <button
              type="button"
              key={tag}
              aria-pressed={selected}
              disabled={!selected && draft[key].length >= max}
              onClick={() => update({ [key]: toggle(draft[key], tag) })}
            >
              {tag}
            </button>
          )
        })}
      </div>
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (step === 0) {
      const result = draftSchema.safeParse({
        ...draft,
        skills: skills
          .split(/[,，]/)
          .map(value => value.trim())
          .filter(Boolean),
        ...(team ? { department: '' } : { teamSize: 1, openings: 0 }),
      })
      if (!result.success) {
        const fields: Record<string, string> = {}
        for (const { path, message } of result.error.issues) {
          const key = String(path[0])
          fields[key] ??= key === 'skills' ? '20자 이내의 기술을 중복 없이 1~10개 입력해 주세요.' : message
        }
        focusInvalid.current = true
        setFieldErrors(fields)
        return
      }
      setDraft(result.data)
      setFieldErrors({})
      setError('')
      setStep(1)
      return
    }
    if (step === 1) {
      setStep(2)
      return
    }
    const parsed = credentialsSchema.safeParse(credentials)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    if (!post && credentials.password !== confirm) {
      setError('두 비밀번호가 일치하지 않아요.')
      return
    }
    const body = new FormData()
    body.set('payload', JSON.stringify({ draft, credentials: parsed.data, removeAttachment: removed }))
    if (file) body.set('file', file)
    setSaving(true)
    onSavingChange?.(true)
    setError('')
    try {
      const data = await marketRequest<{ post: CapstonePost }>(
        post ? `/api/capstone/${post.id}` : '/api/capstone',
        {
          method: post ? 'PATCH' : 'POST',
          body,
        },
      )
      onDirtyChange(false)
      onSaved(data.post)
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setSaving(false)
      onSavingChange?.(false)
    }
  }

  return (
    <form ref={form} className={s.editor} tabIndex={-1} aria-label={steps[step]} onSubmit={submit} noValidate>
      <ol className={s.steps} aria-label="작성 단계">
        {steps.map((label, index) => (
          <li key={label} aria-current={step === index ? 'step' : undefined}>
            <span>{step > index ? <Check size={14} aria-hidden /> : index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <div className={s.mode} role="group" aria-label="모집 유형">
            <button
              type="button"
              aria-pressed={!team}
              onClick={() => {
                if (team) update({ kind: 'person' })
              }}
            >
              <UserRound size={17} aria-hidden />팀 구해요
            </button>
            <button
              type="button"
              aria-pressed={team}
              onClick={() => {
                if (!team) update({ kind: 'team', openings: draft.openings || 1 })
              }}
            >
              <Users size={18} aria-hidden />
              팀원 구해요
            </button>
          </div>
          <label>
            제목
            <input
              value={draft.title}
              maxLength={70}
              required
              onChange={e => update({ title: e.target.value })}
              placeholder={team ? '의료 영상 분석을 함께할 팀원을 찾아요' : '멀티모달 연구에 참여하고 싶어요'}
            />
            {hint('title')}
          </label>
          <div className={s.row}>
            <label>
              {team ? '팀 이름' : '이름 또는 닉네임'}
              <input
                value={draft.name}
                maxLength={24}
                required
                placeholder={team ? '팀 이름' : '공개할 이름'}
                onChange={e => update({ name: e.target.value })}
              />
              {hint('name')}
            </label>
            {team ? (
              <div className={s.counts}>
                {(['teamSize', 'openings'] as const).map(key => (
                  <label key={key}>
                    {key === 'teamSize' ? '현재 인원' : '모집 인원'}
                    <select value={draft[key]} onChange={e => update({ [key]: Number(e.target.value) })}>
                      {Array.from({ length: 20 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1}명
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : (
              <label>
                학과
                <input
                  value={draft.department}
                  maxLength={32}
                  required
                  placeholder="소프트웨어학부"
                  onChange={e => update({ department: e.target.value })}
                />
                {hint('department')}
              </label>
            )}
          </div>
          <fieldset>
            <legend>
              희망 분반 <small>누른 순서대로 최대 3개 · 다시 누르면 해제</small>
            </legend>
            <div className={s.sections}>
              {SECTIONS.map(({ id, topics }) => {
                const rank = draft.sections.indexOf(id)
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={rank >= 0}
                    disabled={rank < 0 && draft.sections.length === 3}
                    onClick={() => update({ sections: toggle(draft.sections, id) })}
                  >
                    <b>{id}분반</b>
                    <span>{topics}</span>
                    {rank >= 0 && <em>{rank + 1}지망</em>}
                  </button>
                )
              })}
            </div>
            {hint('sections')}
          </fieldset>
          <fieldset>
            <legend>
              {team ? '모집 역할' : '희망 역할'} <small>최대 4개</small>
            </legend>
            {tags('roles', ROLES, 4)}
            {hint('roles')}
          </fieldset>
          <label>
            기술 스택 <small>쉼표로 구분 · 최대 10개</small>
            <input
              value={skills}
              placeholder="Python, PyTorch, React"
              maxLength={220}
              required
              onChange={e => {
                setSkills(e.target.value)
                changed('skills')
              }}
            />
            {hint('skills')}
          </label>
          <fieldset>
            <legend>
              협업 스타일 <small>선택 · 최대 5개</small>
            </legend>
            {tags('styles', STYLES, 5)}
          </fieldset>
          <label>
            {team ? '팀과 연구 주제 소개' : '자기소개와 관심 주제'} <small>10~2,000자</small>
            <textarea
              value={draft.description}
              required
              rows={5}
              maxLength={2000}
              placeholder={
                team
                  ? '연구 목표, 현재 구성원, 함께할 역할을 알려주세요.'
                  : '관심 있는 연구, 프로젝트 경험, 함께하고 싶은 팀을 알려주세요.'
              }
              onChange={e => update({ description: e.target.value })}
            />
            {hint('description')}
          </label>
          <label>
            연락 방법
            <input
              value={draft.contact}
              maxLength={300}
              required
              placeholder="오픈채팅 등 https:// 링크 또는 이메일"
              onChange={e => update({ contact: e.target.value })}
            />
            {hint('contact')}
          </label>
          <label>
            포트폴리오 링크 <small>선택</small>
            <input
              type="url"
              value={draft.portfolio}
              maxLength={300}
              placeholder="https://github.com/..."
              onChange={e => update({ portfolio: e.target.value })}
            />
            {hint('portfolio')}
          </label>
          <div>
            <label className={s.upload}>
              <Paperclip size={17} aria-hidden />
              {attachment ? '파일 교체' : '자료 첨부'}
              <small>선택 · PDF, JPG, PNG, WebP 1개 · 최대 3MB</small>
              <input
                type="file"
                aria-label="자료 첨부"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={e => {
                  const selected = e.target.files?.[0]
                  e.target.value = ''
                  if (!selected) return
                  const problem = validateAttachment(selected)
                  if (problem) return setError(problem)
                  setFile(selected)
                  setRemoved(false)
                  changed()
                }}
              />
            </label>
            {attachment && (
              <div className={s.file}>
                {attachment.name}
                <button
                  type="button"
                  aria-label="첨부 파일 삭제"
                  onClick={() => {
                    setFile(undefined)
                    setRemoved(Boolean(post?.attachment))
                    changed()
                  }}
                >
                  <X size={16} aria-hidden />
                </button>
              </div>
            )}
          </div>
        </>
      )}
      {step === 1 && <Preview draft={draft} filename={attachment?.name} />}
      {step === 2 && (
        <>
          <div className={s.notice}>
            <strong>
              <LockKeyhole size={16} aria-hidden />
              {post ? '작성자 확인' : '이 글만의 관리 정보'}
            </strong>
            학번은 공개되지 않아요.{' '}
            {post
              ? '등록할 때 입력한 학번과 비밀번호를 입력하세요.'
              : '글을 수정하거나 삭제할 때 두 정보가 모두 필요해요. 학교 계정 비밀번호는 사용하지 마세요.'}
          </div>
          <label>
            학번
            <input
              value={credentials.studentId}
              autoComplete="off"
              inputMode="numeric"
              required
              maxLength={8}
              placeholder="숫자 8자리"
              disabled={saving}
              onChange={e => {
                setCredentials({ ...credentials, studentId: e.target.value })
                changed()
              }}
            />
          </label>
          <label>
            게시글 관리 비밀번호
            <input
              type="password"
              value={credentials.password}
              autoComplete={post ? 'current-password' : 'new-password'}
              required
              placeholder="8~72자"
              maxLength={72}
              disabled={saving}
              onChange={e => {
                setCredentials({ ...credentials, password: e.target.value })
                changed()
              }}
            />
          </label>
          {!post && (
            <label>
              비밀번호 확인
              <input
                type="password"
                value={confirm}
                required
                autoComplete="new-password"
                maxLength={72}
                disabled={saving}
                onChange={e => {
                  setConfirm(e.target.value)
                  changed()
                }}
              />
            </label>
          )}
        </>
      )}
      {error && (
        <p role="alert" ref={alert} tabIndex={-1} className={s.error}>
          {error}
        </p>
      )}
      <div className={s.footer}>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            if (!step) return onCancel()
            setError('')
            setStep(step - 1)
          }}
        >
          {step ? '이전' : '취소'}
        </button>
        <button type="submit" disabled={saving}>
          {step === 0
            ? '미리보기'
            : step === 1
              ? '관리 정보 입력'
              : saving
                ? '저장 중…'
                : post
                  ? '수정 저장'
                  : '등록하기'}
          {step < 2 && <ArrowRight size={16} aria-hidden />}
        </button>
      </div>
    </form>
  )
}
