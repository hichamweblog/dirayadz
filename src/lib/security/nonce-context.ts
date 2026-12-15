/**
 * ناقل nonce من مدخل الخادم إلى مصنع الراوتر دون استيراد أي عقدة في حزمة
 * العميل: الملف نفسه خالص، والتخزين الحقيقي (AsyncLocalStorage) يُركَّب في
 * src/server.ts الذي لا يُحمَّل في المتصفح إطلاقًا.
 */
export type NonceStore = {
  get(): string | undefined
}

const emptyStore: NonceStore = { get: () => undefined }

let store: NonceStore = emptyStore

export function setNonceStore(next: NonceStore): void {
  store = next
}

export function resetNonceStore(): void {
  store = emptyStore
}

export function currentCspNonce(): string | undefined {
  return store.get()
}
