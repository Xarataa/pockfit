// Exercise videos (VideoPicker.tsx): limits, and the file type to store
// 30 MB since 2026-11-24 (Giorgi's videos were 25 MB); Supabase's own limit is 50 MB per file
export const MAX_VIDEO_MB = 30
export const MAX_VIDEO_SECONDS = 20

// iPhone camera videos are .mov (video/quicktime); Android and most others are .mp4
const isMov = (f: File) => f.type === 'video/quicktime' || /\.mov$/i.test(f.name)
export const videoExt = (f: File) => (isMov(f) ? 'mov' : 'mp4')
export const videoType = (f: File) => (isMov(f) ? 'video/quicktime' : 'video/mp4')
