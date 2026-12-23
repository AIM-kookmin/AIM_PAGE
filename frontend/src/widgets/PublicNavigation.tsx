'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Menu, X } from 'lucide-react'
import { useAuth } from '@/shared/providers/AuthContext'

export default function PublicNavigation() {
  const { logout, isAuthenticated, isAdmin } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleLogout = async () => {
    if (confirm('로그아웃하시겠습니까?')) {
      await logout()
    }
  }

  const closeMobileMenu = () => setMobileMenuOpen(false)

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobileMenu()
    }
    if (mobileMenuOpen) {
      document.addEventListener('keydown', handleEsc)
      return () => document.removeEventListener('keydown', handleEsc)
    }
  }, [mobileMenuOpen])

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-black/90 border-b border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex shrink-0 items-center">
            <Link href="/" className="flex items-center space-x-3 whitespace-nowrap">
              <img 
                src="/images/aim_logo.png" 
                alt="AIM 로고" 
                className="h-8 w-auto object-contain"
              />
              <span className="text-xl font-bold text-white">AIM</span>
              <span className="hidden text-sm text-gray-400 ml-1 sm:inline">AI Monsters</span>
            </Link>
          </div>
          <div className="flex shrink-0 items-center space-x-2 sm:space-x-4">
            {/* Desktop Navigation Links */}
            <div className="hidden items-center space-x-3 whitespace-nowrap lg:flex xl:space-x-4">
              <Link href="/about" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                소개
              </Link>
              <Link href="/members" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                부원
              </Link>
              <Link href="/activities" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                활동
              </Link>
              <Link href="/studies" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                스터디
              </Link>
              <Link href="/news" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                뉴스
              </Link>
              <Link href="/recruit" className="text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                모집
              </Link>
              <Link href="/capstone" className="text-blue-300 transition-colors hover:text-blue-200">
                캡스톤 장터
              </Link>
              <Link href="/pinball" className="text-violet-300 hover:text-violet-200 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)]">
                핀볼
              </Link>
            </div>

            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-3 text-white/70 hover:text-white transition-colors"
              aria-label="메뉴 열기"
            >
              <Menu className="w-6 h-6" />
            </button>
            {isAuthenticated ? (
              <div className="hidden lg:flex items-center space-x-2 text-sm whitespace-nowrap">
                {isAdmin && (
                  <Link 
                    href="/admin" 
                    className="whitespace-nowrap bg-secondary-500/20 text-secondary-400 border border-secondary-500/30 px-2 xl:px-3 py-2 rounded-lg hover:bg-secondary-500/30 hover:shadow-glow-secondary text-sm transition-all duration-300"
                  >
                    🛠️ 관리자
                  </Link>
                )}
                <Link 
                  href="/profile"
                  className="whitespace-nowrap text-white/70 hover:text-violet-400 transition-all duration-300 hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.4)] "
                >
                  <span className="group-hover:underline">
                    프로필 수정
                  </span>
                  {isAdmin && (
                    <span className="hidden xl:inline ml-1 text-xs bg-secondary-500/20 text-secondary-400 border border-secondary-500/30 px-2 py-0.5 rounded-md">
                      관리자
                    </span>
                  )}
                </Link>
                <button 
                  onClick={handleLogout}
                  className="whitespace-nowrap bg-white/5 text-white px-3 xl:px-4 py-2 rounded-xl border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all duration-300"
                >
                  로그아웃
                </button>
              </div>
            ) : (
              <Link href="/login" className="whitespace-nowrap bg-primary-500 text-white px-4 py-2 rounded-xl font-semibold hover:bg-primary-400 hover:shadow-glow-primary transition-all duration-300">
                로그인
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={closeMobileMenu}
          />

          {/* Drawer */}
          <div data-lenis-prevent className="fixed inset-y-0 right-0 z-50 w-80 max-w-[85vw] bg-black/95 backdrop-blur-xl border-l border-white/10 flex flex-col overflow-y-auto overscroll-contain">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <div className="flex items-center space-x-2">
                <img
                  src="/images/aim_logo.png"
                  alt="AIM 로고"
                  className="h-6 w-auto object-contain"
                />
                <span className="text-lg font-bold text-white">AIM</span>
              </div>
              <button
                onClick={closeMobileMenu}
                className="p-3 text-white/70 hover:text-white transition-colors"
                aria-label="메뉴 닫기"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 p-6 space-y-1">
              <Link
                href="/about"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                소개
              </Link>
              <Link
                href="/members"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                부원
              </Link>
              <Link
                href="/activities"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                활동
              </Link>
              <Link
                href="/studies"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                스터디
              </Link>
              <Link
                href="/news"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                뉴스
              </Link>
              <Link
                href="/recruit"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                모집
              </Link>
              <Link
                href="/capstone"
                onClick={closeMobileMenu}
                className="block rounded-lg px-4 py-3 text-blue-300 transition-colors hover:bg-white/5 hover:text-blue-200"
              >
                캡스톤 장터
              </Link>
              <Link
                href="/pinball"
                onClick={closeMobileMenu}
                className="block px-4 py-3 text-violet-300 hover:text-violet-200 hover:bg-white/5 rounded-lg transition-all duration-300"
              >
                핀볼
              </Link>
            </nav>

            {/* Auth Section */}
            <div className="p-6 border-t border-white/10 space-y-3">
              {isAuthenticated ? (
                <>
                  <Link
                    href="/profile"
                    onClick={closeMobileMenu}
                    className="block px-4 py-3 text-white/70 hover:text-violet-400 hover:bg-white/5 rounded-lg transition-all duration-300"
                  >
                    프로필 수정
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={closeMobileMenu}
                      className="block bg-secondary-500/20 text-secondary-400 border border-secondary-500/30 px-4 py-3 rounded-lg hover:bg-secondary-500/30 text-center transition-all duration-300"
                    >
                      🛠️ 관리자
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      closeMobileMenu()
                      handleLogout()
                    }}
                    className="w-full bg-white/5 text-white px-4 py-3 rounded-lg border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all duration-300"
                  >
                    로그아웃
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={closeMobileMenu}
                  className="block bg-primary-500 text-white px-4 py-3 rounded-lg font-semibold hover:bg-primary-400 text-center transition-all duration-300"
                >
                  로그인
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </nav>
  )
}

