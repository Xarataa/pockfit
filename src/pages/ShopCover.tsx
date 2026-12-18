import { COVERS, type Cover, coverUrl } from '../lib/shop'

// a program's cover: the app's colours as a gradient, or an uploaded photo (126), + the big text.
// On a photo a dark fade sits under the text, so white text stays readable on any picture.
export default function ShopCover({ cover, text, photo, className = 'h-24', big = false, children }: {
  cover: Cover; text: string; photo?: string | null; className?: string; big?: boolean; children?: React.ReactNode
}) {
  const url = coverUrl(photo)
  return (
    <div className={`relative flex items-end overflow-hidden rounded-[14px] p-3 ${url ? 'bg-hero' : COVERS[cover] ?? COVERS.pri} ${className}`}>
      {url && (
        <>
          <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          <span aria-hidden="true" className="absolute inset-0 bg-linear-to-b from-transparent from-30% to-black/75" />
        </>
      )}
      <p className={`relative ${big ? 'text-[34px]' : 'text-[22px]'} font-black uppercase leading-none text-white`}>{text}</p>
      {children}
    </div>
  )
}
