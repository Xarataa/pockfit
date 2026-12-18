import { skinOfItem } from '../lib/skin'

// a small picture of what a skin looks like (Today screen in that skin), for the Plates shop and the
// Plates widget. Made with headless Chrome from /dev/shots/today?lang=ka&skin=sticker|retro (public/skins/).
export default function SkinThumb({ item, big = false }: { item: string; big?: boolean }) {
  const id = skinOfItem(item)
  if (id === 'normal') return null
  return (
    <img
      src={`/skins/${id}.webp`}
      alt=""
      loading="lazy"
      width={big ? 60 : 36}
      height={big ? 117 : 70}
      className={`flex-none rounded-[8px] border border-line object-cover object-top ${big ? 'h-[117px] w-[60px]' : 'h-[70px] w-9'}`}
    />
  )
}
