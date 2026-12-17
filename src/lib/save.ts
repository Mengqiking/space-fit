// 所有布局、图片与房间模型仅写入当前浏览器，原始大文件与频繁变化的布局独立存储。
export function localStore() {
  const db = new Promise<IDBDatabase>((ok, no) => {
    const open = indexedDB.open('space-fit-v1', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('local')
    open.onerror = () => no(open.error)
    open.onsuccess = () => ok(open.result)
  })
  return {
    async get<T>(key: string) {
      const conn = await db
      return new Promise<T | undefined>((ok, no) => {
        const request = conn.transaction('local').objectStore('local').get(key)
        request.onsuccess = () => ok(request.result)
        request.onerror = () => no(request.error)
      })
    },
    async put(key: string, value: unknown) {
      const conn = await db
      return new Promise<void>((ok, no) => {
        const tx = conn.transaction('local', 'readwrite')
        if (value === undefined) tx.objectStore('local').delete(key)
        else tx.objectStore('local').put(value, key)
        tx.oncomplete = () => ok()
        tx.onabort = () => no(tx.error)
        // 每个事务只有一次写入。立即开始提交，避免紧接着刷新页面时丢失最后一步。
        tx.commit?.()
      })
    }
  }
}
export async function photo(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 16 * 1024 * 1024)
    throw new Error('仅支持 16 MB 以内的 JPG、PNG 和 WebP')
  const img = await createImageBitmap(file)
  const ratio = Math.min(1, 840 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * ratio))
  c.height = Math.max(1, Math.round(img.height * ratio))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  return c.toDataURL('image/webp', 0.89)
}
