/** Never reflect a proxy's HTML response or store management credentials in cache keys. */
export async function marketRequest<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store', ...init })
  } catch {
    throw new Error('연결을 확인하고 다시 시도해 주세요.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || '지금은 장터에 연결할 수 없어요.')
  return result
}
