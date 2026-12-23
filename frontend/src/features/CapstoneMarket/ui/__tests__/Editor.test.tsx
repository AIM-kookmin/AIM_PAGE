import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { type CapstonePost } from '@/entities/capstone'
import { Editor } from '../Editor'

const existing: CapstonePost = {
  id: '123',
  kind: 'team',
  name: '드론',
  title: '드론 연구팀',
  description: '자율 비행 경로 탐색을 연구합니다.',
  department: '',
  sections: [5, 3],
  roles: ['연구'],
  skills: ['Python'],
  styles: [],
  contact: 'https://example.com/team',
  portfolio: '',
  teamSize: 2,
  openings: 1,
  attachment: { name: '기획서.pdf', size: 220 },
  hidden: false,
  status: 'open',
  createdAt: '2026-12-23',
  updatedAt: '2026-12-23',
}
const originalFetch = global.fetch
const fetcher = jest.fn()
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

function mount(post?: CapstonePost) {
  const handlers = {
    onSaved: jest.fn(),
    onCancel: jest.fn(),
    onDirtyChange: jest.fn(),
    onSavingChange: jest.fn(),
  }
  render(<Editor post={post} {...handlers} />)
  return handlers
}

beforeEach(() => {
  global.fetch = fetcher.mockReset()
})
afterEach(() => {
  global.fetch = originalFetch
})

it('previews an individual listing and sends its file and credentials only on final confirmation', async () => {
  const { onSaved, onDirtyChange } = mount()
  fill('제목', '컴퓨터 비전 연구하고 싶어요')
  fill('이름 또는 닉네임', '소융인')
  fill('학과', '인공지능학부')
  click(/^4분반/)
  click(/^6분반/)
  click(/^2분반/)
  expect(screen.getByRole('button', { name: /^1분반/ })).toBeDisabled()
  click(/^6분반/)
  expect(screen.getByRole('button', { name: /^2분반/ })).toHaveTextContent('2지망')
  click('AI·ML')
  click('연구 중심')
  fill(/^기술 스택/, 'PyTorch, Python')
  fill(/^자기소개/, '영상 분석 모델 연구에 관심이 있습니다.')
  fill('연락 방법', 'vision@example.org')
  const file = new File(['%PDF-1.7'], '프로젝트.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByLabelText('자료 첨부'), { target: { files: [file] } })
  expect(onDirtyChange).toHaveBeenCalledWith(true)
  expect(screen.queryByLabelText('학번')).not.toBeInTheDocument()
  click('미리보기')
  expect(screen.getByText(file.name)).toBeInTheDocument()
  expect(screen.getByText('4분반 → 2분반')).toBeInTheDocument()
  expect(screen.queryByLabelText('학번')).not.toBeInTheDocument()
  click('관리 정보 입력')
  fill('학번', '20231234')
  fill('게시글 관리 비밀번호', 'sample-pass')
  fill('비밀번호 확인', 'different')
  click('등록하기')
  expect(screen.getByRole('alert')).toHaveTextContent('일치하지')
  expect(fetcher).not.toHaveBeenCalled()
  fill('비밀번호 확인', 'sample-pass')
  fetcher.mockResolvedValue({ ok: true, json: async () => ({ post: existing }) })
  click('등록하기')
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(existing))
  const [url, { method, body }] = fetcher.mock.calls[0]
  expect([url, method]).toEqual(['/api/capstone', 'POST'])
  expect(body.get('file').name).toEqual(file.name)
  const payload = JSON.parse(body.get('payload'))
  expect(payload.draft).toMatchObject({
    kind: 'person',
    sections: [4, 2],
    roles: ['AI·ML'],
    styles: ['연구 중심'],
    skills: ['PyTorch', 'Python'],
  })
  expect(payload.credentials).toEqual({ studentId: '20231234', password: 'sample-pass' })
  expect(onDirtyChange).toHaveBeenLastCalledWith(false)
})

it('edits a team, removes its file and allows correction of credentials without losing changes', async () => {
  const { onSaved } = mount(existing)
  fill('팀 이름', '새 팀')
  click('첨부 파일 삭제')
  click('미리보기')
  expect(screen.queryByText('기획서.pdf')).not.toBeInTheDocument()
  click('관리 정보 입력')
  expect(screen.queryByLabelText('비밀번호 확인')).not.toBeInTheDocument()
  fill('학번', '20231234')
  fill('게시글 관리 비밀번호', 'incorrect')
  fetcher.mockResolvedValueOnce({ ok: false, json: async () => ({ error: '관리 정보를 확인하세요.' }) })
  click('수정 저장')
  expect(await screen.findByRole('alert')).toHaveTextContent('관리 정보를 확인하세요.')
  expect(onSaved).not.toHaveBeenCalled()
  click('이전')
  expect(screen.getByText(/새 팀/)).toBeInTheDocument()
  click('관리 정보 입력')
  fill('게시글 관리 비밀번호', 'corrected')
  fetcher.mockResolvedValue({ ok: true, json: async () => ({ post: existing }) })
  click('수정 저장')
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  const [url, { method, body }] = fetcher.mock.calls[1]
  expect([url, method]).toEqual(['/api/capstone/123', 'PATCH'])
  const payload = JSON.parse(body.get('payload'))
  expect(payload.removeAttachment).toBe(true)
  expect(payload.draft.name).toBe('새 팀')
  expect(payload.draft).not.toHaveProperty('id')
  expect(payload.draft).not.toHaveProperty('hidden')
})

it('focuses the first required field and rejects invalid uploads', () => {
  mount()
  click('미리보기')
  expect(screen.getByPlaceholderText('멀티모달 연구에 참여하고 싶어요')).toHaveFocus()
  const file = new File(['<svg/>'], 'drawing.svg', { type: 'image/svg+xml' })
  fireEvent.change(screen.getByLabelText('자료 첨부'), { target: { files: [file] } })
  expect(screen.getByText(/파일만 첨부할 수 있어요/)).toBeInTheDocument()
  expect(fetcher).not.toHaveBeenCalled()
})

it('keeps the replacement file and team changes after a network error', async () => {
  const { onSavingChange, onSaved } = mount(existing)
  const file = new File(['%PDF-1.7'], 'new.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByLabelText('자료 첨부'), { target: { files: [file] } })
  fill(/^모집 인원/, '3')
  click('미리보기')
  click('관리 정보 입력')
  fill('학번', '20231234')
  fill('게시글 관리 비밀번호', 'sample-pass')
  fetcher.mockRejectedValueOnce(new Error('offline'))
  click('수정 저장')
  expect(await screen.findByRole('alert')).toHaveTextContent('연결')
  expect(onSavingChange).toHaveBeenLastCalledWith(false)
  fetcher.mockResolvedValueOnce({ ok: true, json: async () => ({ post: existing }) })
  click('수정 저장')
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  const body = fetcher.mock.calls[1][1].body
  expect(body.get('file').name).toBe('new.pdf')
  expect(JSON.parse(body.get('payload'))).toMatchObject({
    draft: { openings: 3 },
    removeAttachment: false,
  })
})
