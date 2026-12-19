/** What the backend accepts (it checks again, including the file's real content). */
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt']
/** Same default as the backend's MAX_UPLOAD_MB; the backend has the final say. */
export const MAX_UPLOAD_MB = 20

export function checkFile(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return `${file.name} isn't a PDF, Word (.docx) or text file.`
  }
  if (file.size === 0) return `${file.name} is empty.`
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `${file.name} is larger than ${MAX_UPLOAD_MB} MB.`
  return null
}
