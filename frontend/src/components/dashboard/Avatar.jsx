import { fileUrl } from '../../api/client.js'

// Round profile photo, or the person's initial when there is none
export default function Avatar({ src, name = '', size = 48, className = '' }) {
  const style = { width: size, height: size }
  if (src) return <img src={fileUrl(src)} alt={name ? `${name}'s photo` : ''} style={style} className={`shrink-0 rounded-full border border-line object-cover ${className}`} />
  return (
    <span aria-hidden="true" style={{ ...style, fontSize: size * 0.4 }} className={`grid shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand ${className}`}>
      {name.trim()[0]?.toUpperCase() || '?'}
    </span>
  )
}
