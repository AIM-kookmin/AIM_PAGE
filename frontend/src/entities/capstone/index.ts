import { z } from 'zod'

/** 2027학년도 1학기 소프트웨어융합대학 분반 배정 공지 */
export const NOTICE_URL = 'https://cs.kookmin.ac.kr/news/notice/2894?sc=326'
export const APPLICATION_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdnfwO2nJ-yc1f2ikLBHndoPkelqCvgHbFyyEkjCq-0mmYdtw/viewform'
export const MARKET_DEADLINE = '2027-01-08T18:00:00+09:00'
export const SECTIONS = [
  { id: 1, topics: '엣지 AI, 헬스케어 데이터 분석' },
  { id: 2, topics: 'AIOps, 블록체인, IT 서비스, 핀테크, 에듀테크, 디지털 헬스케어' },
  { id: 3, topics: '컴퓨터 네트워크, 자율주행, 드론' },
  { id: 4, topics: 'LLM, RAG, 멀티모달, AI 에이전트' },
  { id: 5, topics: '드론 탐지·추적, LiDAR·RADAR·카메라 다중센서 융합' },
  { id: 6, topics: 'AI 보안, AI 가속기, 모델 양자화, 벡터 검색, AI 에이전트' },
  { id: 7, topics: 'Physical AI, 시스템 SW·HW, 비주얼 컴퓨팅, 생성형 AI 활용' },
  { id: 8, topics: '소프트웨어 아키텍처, 서비스, 바이오 데이터 분석, ERP 데이터베이스' },
]
export const ROLES = [
  'AI·ML',
  '데이터 분석',
  '프론트엔드',
  '백엔드',
  '앱 개발',
  '인프라',
  '보안',
  '임베디드',
  '기획',
  '디자인',
  '연구',
  '기타',
]
export const STYLES = [
  '논문 작성',
  '수상 목표',
  '연구 중심',
  '서비스 개발',
  '포트폴리오',
  '학점 중심',
  '대면 선호',
  '비대면 선호',
  '저녁 활동',
  '주말 활동',
]
export const STATUS_LABELS = { open: '모집 중', talking: '협의 중', closed: '모집 완료' }
export const KIND_LABELS = { person: '팀 구해요', team: '팀원 구해요' }
export const statusSchema = z.enum(['open', 'talking', 'closed'])
export const MAX_FILE_BYTES = 3 * 1024 * 1024

/** Both browser and API validate file metadata. The server also checks the bytes. */
export function validateAttachment(file: File): string | null {
  if (!file.size || file.size > MAX_FILE_BYTES) return '빈 파일이 아닌 3MB 이하의 파일을 선택해 주세요.'
  const formats: Record<string, RegExp> = {
    'application/pdf': /\.pdf$/i,
    'image/jpeg': /\.jpe?g$/i,
    'image/png': /\.png$/i,
    'image/webp': /\.webp$/i,
  }
  if (!Object.prototype.hasOwnProperty.call(formats, file.type) || !formats[file.type].test(file.name)) {
    return 'PDF, JPG, PNG, WebP 파일만 첨부할 수 있어요.'
  }
  if (file.name.length > 120 || /[\\/\r\n]/.test(file.name)) return '파일 이름을 120자 이내로 바꿔 주세요.'
  return null
}

function unique(items: (string | number)[]) {
  return new Set(items).size === items.length
}

function isHttps(input: string): boolean {
  try {
    const url = new URL(input)
    return /^https:\/\//i.test(input) && !url.username && !url.password && !/\s/.test(input)
  } catch {
    return false
  }
}

const field = (min: number, max: number) =>
  z.string().trim().min(min, `${min}자 이상 입력해 주세요.`).max(max, `${max}자 이내로 입력해 주세요.`)

/** Only fields intended for a public listing may appear in the draft. */
export const draftSchema = z
  .object({
    kind: z.enum(['person', 'team']),
    title: field(2, 70),
    name: field(1, 24),
    department: field(0, 32),
    sections: z
      .array(z.number().int().min(1).max(8))
      .min(1, '희망 분반을 선택해 주세요.')
      .max(3)
      .refine(unique, '같은 분반은 한 번만 선택해 주세요.'),
    roles: z
      .array(z.string().refine(role => ROLES.includes(role)))
      .min(1, '역할을 선택해 주세요.')
      .max(4)
      .refine(unique),
    skills: z.array(field(1, 20)).min(1, '기술 스택을 하나 이상 추가해 주세요.').max(10).refine(unique),
    styles: z
      .array(z.string().refine(style => STYLES.includes(style)))
      .max(5)
      .refine(unique),
    description: field(10, 2000),
    contact: field(1, 300).refine(
      value => isHttps(value) || z.string().email().safeParse(value).success,
      'https://로 시작하는 연락 링크나 이메일을 입력해 주세요.',
    ),
    portfolio: field(0, 300).refine(
      value => !value || isHttps(value),
      'https://로 시작하는 링크를 입력해 주세요.',
    ),
    teamSize: z.number().int().min(1).max(20),
    openings: z.number().int().min(0).max(20),
  })
  .strict()
  .superRefine((draft, ctx) => {
    if (draft.kind === 'person' && !draft.department) {
      ctx.addIssue({ code: 'custom', path: ['department'], message: '학과를 입력해 주세요.' })
    }
    if (draft.kind === 'team' && !draft.openings) {
      ctx.addIssue({ code: 'custom', path: ['openings'], message: '모집 인원을 입력해 주세요.' })
    }
  })

export const credentialsSchema = z
  .object({
    studentId: z.string().regex(/^\d{8}$/, '학번 8자리를 입력해 주세요.'),
    password: z
      .string()
      .min(8, '비밀번호는 8자 이상으로 설정해 주세요.')
      .max(72, '비밀번호는 72자 이내로 입력해 주세요.')
      .refine(value => !!value.trim(), '공백만 사용할 수 없어요.'),
  })
  .strict()

export type CapstoneDraft = z.infer<typeof draftSchema>
export type CapstoneCredentials = z.infer<typeof credentialsSchema>
export type CapstoneStatus = z.infer<typeof statusSchema>

export interface CapstonePost extends CapstoneDraft {
  id: string
  createdAt: string
  updatedAt: string
  status: CapstoneStatus
  attachment: { name: string; size: number } | null
  hidden: boolean
}
