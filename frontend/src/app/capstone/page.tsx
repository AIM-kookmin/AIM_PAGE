import type { Metadata } from 'next'
import { CapstoneMarket } from '@/features/CapstoneMarket'

const title = '소융대 캡스톤 장터 | 국민대학교 소프트웨어융합대학'
const description =
  '2027학년도 1학기 다학제간캡스톤디자인 팀과 팀원을 찾아보세요. 희망 분반, 역할, 기술 스택으로 모집 글을 탐색할 수 있어요.'

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'ko_KR' },
  icons: { icon: '/capstone-mark.svg', shortcut: '/capstone-mark.svg', apple: '/capstone-mark.svg' },
  robots: { index: false, follow: false },
}

/** Standalone college-wide board, outside the club navigation and smooth scroll shell. */
export default function CapstonePage() {
  return <CapstoneMarket />
}
