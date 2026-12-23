import { fireEvent, render, screen, within } from '@testing-library/react'
import type { CapstonePost } from '@/entities/capstone'
import PublicNavigation from '@/widgets/PublicNavigation'
import AdminLayoutClient from '../../AdminLayoutClient'
import CapstoneManagementPage from '../page'

jest.mock('@/shared/providers/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, isAdmin: false }),
}))

const post: CapstonePost = {
  id: 'sample',
  name: '테스트팀',
  title: '연구팀 모집',
  kind: 'team',
  status: 'open',
  sections: [4, 6],
  roles: ['연구'],
  skills: ['Python'],
  styles: ['수상 목표'],
  description: 'LLM 연구에 관심 있는 팀원을 찾습니다.',
  department: '',
  teamSize: 2,
  openings: 1,
  contact: 'test@example.com',
  portfolio: '',
  attachment: { name: '연구계획.pdf', size: 1024 },
  hidden: false,
  createdAt: '2026-12-21T18:00:00Z',
  updatedAt: '2026-12-22T09:00:00Z',
}
const originalFetch = global.fetch
const request = jest.fn()
const reply = (body: object, ok = true) => request.mockResolvedValueOnce({ ok, json: async () => body })

beforeEach(() => {
  request.mockReset()
  global.fetch = request
})

afterEach(() => {
  global.fetch = originalFetch
  jest.restoreAllMocks()
})

it('keeps the public market and admin controls in separate navigation menus', () => {
  const { unmount } = render(<PublicNavigation />)
  expect(screen.getByRole('link', { name: '캡스톤 장터' })).toHaveAttribute('href', '/capstone')
  fireEvent.click(screen.getByRole('button', { name: '메뉴 열기' }))
  const links = screen.getAllByRole('link', { name: '캡스톤 장터' })
  expect(links).toHaveLength(2)
  expect(links[1]).toHaveAttribute('href', '/capstone')
  expect(screen.queryByRole('link', { name: /장터 관리/ })).not.toBeInTheDocument()
  unmount()
  render(<AdminLayoutClient user={{ name: null }}>관리</AdminLayoutClient>)
  expect(screen.getByRole('link', { name: /캡스톤 장터 관리/ })).toHaveAttribute(
    'href',
    '/admin/capstone-management',
  )
})

it('reviews post text and files, searches, and toggles visibility only after successful responses', async () => {
  reply({ posts: [post] })
  render(<CapstoneManagementPage />)
  fireEvent.click(await screen.findByText(post.title))
  expect(screen.getByText(post.description)).toBeVisible()
  expect(screen.getByRole('link', { name: /연구계획/ })).toHaveAttribute('href', '/api/capstone/sample/file')
  const input = screen.getByRole('searchbox')
  fireEvent.change(input, { target: { value: '웹 개발' } })
  expect(screen.queryByText(post.title)).not.toBeInTheDocument()
  fireEvent.change(input, { target: { value: 'llm' } })
  reply({ error: '권한이 없습니다.' }, false)
  fireEvent.click(screen.getByRole('button', { name: '숨기기' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('권한이 없습니다.')
  expect(screen.getByText('공개')).toBeVisible()
  reply({ ok: true })
  fireEvent.click(screen.getByRole('button', { name: '숨기기' }))
  expect(await screen.findByText('숨김')).toBeVisible()
  expect(request).toHaveBeenLastCalledWith(
    '/api/capstone/admin',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ id: post.id, hidden: true }),
    }),
  )
  fireEvent.click(screen.getByRole('checkbox'))
  reply({ ok: true })
  fireEvent.click(screen.getByRole('button', { name: '다시 공개' }))
  expect(await screen.findByText('게시글을 다시 공개했습니다.')).toBeVisible()
  expect(screen.queryByText(post.title)).not.toBeInTheDocument()
})

it('can retry a failed load and requires confirmation before permanently deleting a post', async () => {
  reply({ error: '관리자 로그인이 필요합니다.' }, false)
  render(<CapstoneManagementPage />)
  expect(await screen.findByRole('alert')).toHaveTextContent('관리자 로그인이 필요합니다.')
  reply({ posts: [post] })
  fireEvent.click(screen.getByRole('button', { name: '새로고침' }))
  const item = await screen.findByRole('listitem')
  const remove = within(item).getByRole('button', { name: '삭제' })
  jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  fireEvent.click(remove)
  expect(request).toHaveBeenCalledTimes(2)
  reply({ ok: true })
  fireEvent.click(remove)
  expect(await screen.findByText('게시글을 삭제했습니다.')).toBeVisible()
  expect(request).toHaveBeenLastCalledWith(
    '/api/capstone/admin',
    expect.objectContaining({
      method: 'DELETE',
      body: JSON.stringify({ id: post.id }),
    }),
  )
  expect(item).not.toBeInTheDocument()
})
