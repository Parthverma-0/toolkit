import { useState } from 'react'
import CouponBox from '../../components/dashboard/CouponBox.jsx'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, PageHeader, SearchInput, Tabs, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import VideoPlayer from '../../components/dashboard/VideoPlayer.jsx'
import { useStartupProfile } from '../../components/startup/StartupProfile.jsx'
import { VIDEO_CATEGORIES } from '../../constants/enums.js'
import { useAuth } from '../../context/AuthContext.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { errorMessage, fileUrl, get, isProfileRequired, post } from '../../api/client.js'
import { formatDate, formatDuration, formatINR, humanize } from '../../utils/format.js'
import { isCancelled, payForOrder } from '../../utils/razorpay.js'

const CATEGORIES = [{ id: 'all', label: 'All' }, ...VIDEO_CATEGORIES.map((c) => ({ id: c, label: humanize(c) }))]

// Thumbnail image when the mentor uploaded one, otherwise a plain gradient
const Thumb = ({ video, className = '' }) => (
  <div className={`relative flex aspect-video items-end overflow-hidden rounded-xl bg-gradient-to-br from-brand to-glow p-3 ${className}`}>
    {video.thumbnailUrl && <img src={fileUrl(video.thumbnailUrl)} alt="" className="absolute inset-0 size-full object-cover" />}
    {video.durationSeconds > 0 && (
      <span className="relative rounded-md bg-ink/70 px-1.5 py-0.5 text-[11px] font-medium text-white">{formatDuration(video.durationSeconds)}</span>
    )}
    {video.locked && (
      <span className="absolute top-3 right-3 grid size-8 place-items-center rounded-full bg-ink/70 text-white"><Lock size={15} aria-hidden="true" /></span>
    )}
  </div>
)

const PriceTag = ({ video }) => {
  if (!video.price) return <span className="font-semibold text-emerald-700">Free</span>
  return video.locked
    ? <span className="font-semibold text-ink">{formatINR(video.price)}</span>
    : <span className="font-semibold text-emerald-700">Unlocked</span>
}

// Buys a video or series with Razorpay, then runs onDone (reload). Handles the profile gate and cancel.
function useBuy(onDone) {
  const toast = useToast()
  const { user } = useAuth()
  const { requireProfile } = useStartupProfile()
  const [busy, setBusy] = useState(false)
  const [coupon, setCoupon] = useState('')

  const buy = (kind, id) => requireProfile(async () => {
    setBusy(true)
    try {
      const order = (await post(`/payments/${kind}-orders`, { [`${kind}Id`]: id, couponCode: coupon || undefined })).data
      await payForOrder(order, { name: user?.name, email: user?.email })
      toast('Payment received. It is unlocked.')
      onDone?.()
    } catch (err) {
      if (isCancelled(err)) toast('Payment cancelled. You have not been charged.')
      else if (!isProfileRequired(err)) toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }, 'video')

  return { buy, busy, coupon, setCoupon }
}

export default function Videos() {
  const [tab, setTab] = useState('videos')
  return (
    <div>
      <PageHeader title="Videos" subtitle="Premium lessons from mentors on fundraising, GTM, product, legal and more. Buy a single video or a whole series." />
      <Tabs tabs={[{ id: 'videos', label: 'Videos' }, { id: 'series', label: 'Series' }]} value={tab} onChange={setTab} />
      {tab === 'videos' ? <VideoList /> : <SeriesList />}
    </div>
  )
}

function VideoList() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const q = useDebounced(query.trim(), 300)
  const state = useApi(() => get('/videos', {
    limit: 48, q: q || undefined, category: category === 'all' ? undefined : category,
  }).then((r) => r.data), [q, category])

  return (
    <>
      <div className="mb-5 grid gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search videos" />
        <Chips options={CATEGORIES} value={category} onChange={setCategory} />
      </div>
      <Async state={state}>
        {(list) => (list.length === 0 ? <Card><Empty>No videos match these filters.</Empty></Card> : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((v) => (
              <Link key={v._id} to={`/startup/videos/${v._id}`} className="group rounded-2xl border border-line bg-white p-3 transition hover:shadow-[0_18px_50px_-30px_rgba(30,64,175,0.5)]">
                <Thumb video={v} />
                <div className="px-1 pt-3 pb-1">
                  <p className="font-semibold text-ink group-hover:text-brand">{v.title}</p>
                  <p className="mt-1 text-xs text-ink-soft">{v.mentor?.name} · {humanize(v.category)} · <PriceTag video={v} /></p>
                </div>
              </Link>
            ))}
          </div>
        ))}
      </Async>
    </>
  )
}

function SeriesList() {
  const state = useApi(() => get('/series').then((r) => r.data))
  return (
    <Async state={state}>
      {(list) => (list.length === 0 ? <Card><Empty>No series have been published yet.</Empty></Card> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => (
            <Link key={s._id} to={`/startup/series/${s._id}`} className="group rounded-2xl border border-line bg-white p-3 transition hover:shadow-[0_18px_50px_-30px_rgba(30,64,175,0.5)]">
              <Thumb video={{ thumbnailUrl: s.thumbnailUrl || s.videos[0]?.thumbnailUrl }} />
              <div className="px-1 pt-3 pb-1">
                <p className="font-semibold text-ink group-hover:text-brand">{s.title}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  {s.mentor?.name} · {s.videoCount} videos · {s.purchased ? <span className="font-semibold text-emerald-700">Owned</span> : <span className="font-semibold text-ink">{formatINR(s.price)}</span>}
                </p>
              </div>
            </Link>
          ))}
        </div>
      ))}
    </Async>
  )
}

export function SeriesDetail() {
  const { id } = useParams()
  const state = useApi(() => get(`/series/${id}`).then((r) => r.data), [id])
  const { buy, busy, coupon, setCoupon } = useBuy(state.reload)
  return (
    <div>
      <Link to="/startup/videos" className="text-sm font-medium text-brand hover:text-brand-dark">Back to videos</Link>
      <div className="mt-4">
        <Async state={state}>
          {(s) => (
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{s.title}</h1>
                <p className="mt-1 text-sm text-ink-soft">{s.mentor?.name} · {s.videoCount} videos</p>
                {s.description && <p className="mt-4 text-sm whitespace-pre-line text-ink">{s.description}</p>}
                <ol className="mt-6 grid gap-3">
                  {s.videos.map((v, i) => (
                    <li key={v._id}>
                      <Link to={`/startup/videos/${v._id}`} className="flex items-center gap-4 rounded-xl border border-line bg-white p-3 hover:border-glow">
                        <span className="w-6 text-center font-semibold text-ink-soft">{i + 1}</span>
                        <Thumb video={v} className="w-32 shrink-0" />
                        <span className="min-w-0">
                          <span className="block font-semibold text-ink">{v.title}</span>
                          <span className="text-xs text-ink-soft">{v.durationSeconds ? formatDuration(v.durationSeconds) : humanize(v.category)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
              <Card title={s.purchased ? 'You own this series' : 'Get the whole series'} className="h-fit">
                {s.purchased ? <p className="text-sm text-ink-soft">All {s.videoCount} videos are unlocked.</p> : (
                  <>
                    <p className="font-display text-3xl font-bold text-ink">{formatINR(s.price)}</p>
                    {s.separatePrice > s.price && (
                      <p className="mt-1 text-sm text-ink-soft">Separately: {formatINR(s.separatePrice)}. You save {formatINR(s.separatePrice - s.price)}.</p>
                    )}
                    <div className="mt-4"><CouponBox purpose="series" amount={s.price} value={coupon} onChange={setCoupon} disabled={busy} /></div>
                    <Button className="mt-4 w-full" disabled={busy} onClick={() => buy('series', s._id)}>
                      {busy ? 'Opening payment...' : coupon ? 'Buy series' : `Buy series for ${formatINR(s.price)}`}
                    </Button>
                    <p className="mt-3 text-xs text-ink-soft">Secure payment by Razorpay. Lifetime access.</p>
                  </>
                )}
              </Card>
            </div>
          )}
        </Async>
      </div>
    </div>
  )
}

export function VideoDetail() {
  const { id } = useParams()
  const state = useApi(() => get(`/videos/${id}`).then((r) => r.data), [id])
  return (
    <div>
      <Link to="/startup/videos" className="text-sm font-medium text-brand hover:text-brand-dark">Back to videos</Link>
      <div className="mt-4">
        <Async state={state}>{(video) => <VideoView key={video._id} video={video} reload={state.reload} />}</Async>
      </div>
    </div>
  )
}

function LockedPanel({ video, reload }) {
  const navigate = useNavigate()
  const { buy, busy, coupon, setCoupon } = useBuy(reload)
  return (
    <div className="relative grid aspect-video w-full place-items-center overflow-hidden rounded-2xl bg-ink p-6 text-center text-white">
      {video.thumbnailUrl && <img src={fileUrl(video.thumbnailUrl)} alt="" className="absolute inset-0 size-full object-cover opacity-25 blur-[2px]" />}
      <div className="relative max-w-sm">
        <Lock size={30} className="mx-auto" aria-hidden="true" />
        <p className="mt-3 text-lg font-bold">This is a premium video</p>
        <div className="mt-4 rounded-lg bg-white p-3 text-left text-ink"><CouponBox purpose="video" amount={video.price} value={coupon} onChange={setCoupon} disabled={busy} /></div>
        <Button className="mt-4" disabled={busy} onClick={() => buy('video', video._id)}>
          {busy ? 'Opening payment...' : coupon ? 'Buy now' : `Buy for ${formatINR(video.price)}`}
        </Button>
        {video.series?.map((s) => (
          <button key={s._id} type="button" onClick={() => navigate(`/startup/series/${s._id}`)}
            className="mt-3 block w-full text-sm text-white/85 underline hover:text-white">
            Or get the full series "{s.title}" ({s.videoCount} videos) for {formatINR(s.price)}
          </button>
        ))}
      </div>
    </div>
  )
}

function VideoView({ video, reload }) {
  const toast = useToast()
  const [like, setLike] = useState({ likedByMe: video.likedByMe, likesCount: video.likesCount ?? 0 })
  const [busy, setBusy] = useState(false)
  const related = useApi(() => get('/videos', { category: video.category, limit: 4 })
    .then((r) => r.data.filter((v) => v._id !== video._id).slice(0, 3)), [video._id])

  const toggleLike = async () => {
    setBusy(true)
    try {
      setLike((await post(`/videos/${video._id}/like`)).data)
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        {video.locked ? <LockedPanel video={video} reload={reload} /> : <VideoPlayer video={video} />}
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{video.title}</h1>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            {[video.mentor?.name, humanize(video.category), video.durationSeconds && formatDuration(video.durationSeconds), video.publishedAt && formatDate(video.publishedAt)]
              .filter(Boolean).join(' · ')}
          </p>
          <Button size="sm" variant={like.likedByMe ? 'primary' : 'secondary'} disabled={busy} onClick={toggleLike}>
            {like.likedByMe ? 'Liked' : 'Like'} · {like.likesCount}
          </Button>
        </div>
        {video.description && (
          <Card className="mt-5">
            <p className="text-sm whitespace-pre-line text-ink">{video.description}</p>
          </Card>
        )}
      </div>
      <div className="grid content-start gap-6">
        <Card title="Resources">
          {video.locked ? <p className="text-sm text-ink-soft">Attachments unlock with the video.</p> : video.resources?.length ? (
            <ul className="grid gap-2">
              {video.resources.map((r) => (
                <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand hover:underline">{r.name}</a></li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-soft">No attachments for this video.</p>}
        </Card>
        {related.data?.length > 0 && (
          <Card title="More on this topic">
            <ul className="grid gap-3">
              {related.data.map((v) => (
                <li key={v._id}><Link to={`/startup/videos/${v._id}`} className="text-sm font-medium text-ink hover:text-brand">{v.title}</Link></li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}
