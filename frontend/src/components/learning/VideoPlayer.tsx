import { useEffect, useRef, useState } from 'react';
import { Maximize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import type { Course, Lesson } from '@/types';
import { cn, fmtDuration } from '@/lib/utils';
import { CourseThumb } from './learning';
import { api } from '@/services/api';

/** YouTube / Vimeo links (including unlisted ones) become privacy-friendly embed URLs. */
export function embedUrl(url?: string, start = 0) {
  if (!url) return null;
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i.exec(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1${start ? `&start=${Math.floor(start)}` : ''}`;
  const vm = /vimeo\.com\/(?:video\/)?(\d+)(?:\/([\w]+))?/i.exec(url);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}${vm[2] ? `?h=${vm[2]}` : ''}`;
  return null;
}

/** Resolves a lesson's video source: `storage:<path>` files get a short-lived signed URL; other URLs are used as-is. */
function useVideoSource(videoUrl?: string) {
  const [src, setSrc] = useState<{ for?: string; url?: string; error?: boolean }>({});
  useEffect(() => {
    if (!videoUrl?.startsWith('storage:')) return;
    let live = true;
    api.fileUrl(videoUrl.slice(8)).then((url) => { if (live) setSrc({ for: videoUrl, url }); }).catch(() => { if (live) setSrc({ for: videoUrl, error: true }); });
    return () => { live = false; };
  }, [videoUrl]);
  if (!videoUrl) return { url: undefined, loading: false };
  if (!videoUrl.startsWith('storage:')) return { url: videoUrl, loading: false };
  return src.for === videoUrl ? { url: src.url, loading: false, error: src.error } : { url: undefined, loading: true };
}

/**
 * Plays the lesson video: uploaded files (signed Storage URLs) and direct MP4/WebM links use a custom <video> player;
 * YouTube/Vimeo links are embedded. Lessons without a video show a placeholder with simulated playback controls.
 */
export function VideoPlayer(props: {
  lesson: Pick<Lesson, 'id' | 'title' | 'duration' | 'videoUrl'>; course: Pick<Course, 'theme' | 'thumbnail'>; start?: number; onProgress?: (sec: number) => void; onEnded?: () => void;
}) {
  const embed = embedUrl(props.lesson.videoUrl, props.start);
  const source = useVideoSource(embed ? undefined : props.lesson.videoUrl);
  if (embed) {
    return (
      <div className="relative aspect-video w-full overflow-hidden bg-navy sm:rounded-xl">
        <iframe src={embed} title={props.lesson.title} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    );
  }
  if (source.loading) return <div className="flex aspect-video w-full items-center justify-center bg-navy text-[13px] text-white/75 sm:rounded-xl" role="status">Loading video…</div>;
  return <NativePlayer key={source.url ?? 'none'} {...props} lesson={{ ...props.lesson, videoUrl: source.url }} unavailable={source.error} />;
}

function NativePlayer({ lesson, course, start = 0, onProgress, onEnded, unavailable }: {
  lesson: Pick<Lesson, 'id' | 'title' | 'duration' | 'videoUrl'>; course: Pick<Course, 'theme' | 'thumbnail'>; start?: number; onProgress?: (sec: number) => void; onEnded?: () => void; unavailable?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(Math.min(start, Math.max(0, lesson.duration - 5)));
  const [duration, setDuration] = useState(lesson.duration);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const real = !!lesson.videoUrl && !failed;
  const cb = useRef({ onProgress, onEnded });
  cb.current = { onProgress, onEnded };
  const pos = useRef(time);
  pos.current = time;

  useEffect(() => () => cb.current.onProgress?.(Math.floor(pos.current)), []);
  useEffect(() => {
    if (real || !playing) return;
    const t = setInterval(() => setTime((x) => Math.min(duration, x + 0.25 * rate)), 250);
    return () => clearInterval(t);
  }, [real, playing, rate, duration]);
  useEffect(() => {
    if (playing && !real && time >= duration) { setPlaying(false); cb.current.onEnded?.(); }
  }, [time, duration, playing, real]);
  useEffect(() => { if (video.current) { video.current.playbackRate = rate; video.current.muted = muted; } }, [rate, muted]);

  const toggle = () => {
    if (real) { const v = video.current!; if (v.paused) void v.play().catch(() => setFailed(true)); else v.pause(); return; }
    if (time >= duration) setTime(0);
    if (playing) cb.current.onProgress?.(Math.floor(time));
    setPlaying(!playing);
  };
  const seek = (t: number) => { const x = Math.max(0, Math.min(duration, t)); setTime(x); if (video.current && real) video.current.currentTime = x; };
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => {}); };
  const btn = 'rounded-lg p-2 text-white/90 hover:bg-white/15 hover:text-white';
  return (
    <div ref={box} role="region" aria-label={`Video: ${lesson.title}`} tabIndex={0} className="group relative aspect-video w-full overflow-hidden bg-navy sm:rounded-xl"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
        if (e.key === 'ArrowRight') seek(time + 10);
        if (e.key === 'ArrowLeft') seek(time - 10);
        if (e.key === 'f') full();
        if (e.key === 'm') setMuted(!muted);
      }}>
      {real ? (
        <video ref={video} src={lesson.videoUrl} playsInline className="h-full w-full object-contain" onClick={toggle} onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); cb.current.onProgress?.(Math.floor(pos.current)); }}
          onError={() => setFailed(true)} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onEnded={() => cb.current.onEnded?.()}
          onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) { setDuration(e.currentTarget.duration); e.currentTarget.currentTime = Math.min(start, e.currentTarget.duration); } }} />
      ) : (
        <div className="absolute inset-0" onClick={toggle}>
          <CourseThumb course={course} className="h-full w-full opacity-25" iconSize={0} />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-12 text-center text-white">
            <p className="font-display text-lg font-bold sm:text-2xl">{lesson.title}</p>
            <p className="mt-2 text-xs text-white/75 sm:text-[13px]">{unavailable || failed ? "This video couldn't be loaded. Try again later." : lesson.duration ? 'This lesson has no video file yet. Playback is simulated.' : 'No video has been added to this lesson yet.'}</p>
          </div>
        </div>
      )}
      {!playing && duration > 0 && <button onClick={toggle} aria-label="Play lesson" className="absolute left-1/2 top-[68%] hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-white transition-transform hover:scale-105 sm:flex sm:h-16 sm:w-16"><Play size={24} className="ml-0.5" fill="currentColor" /></button>}
      <div className={cn('absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-1.5 pt-6 transition-opacity sm:px-4', playing && 'sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100')}>
        <input type="range" aria-label="Seek" aria-valuetext={fmtDuration(time)} min={0} max={duration || 1} step={1} value={time} onChange={(e) => seek(Number(e.target.value))} className="h-1.5 w-full cursor-pointer accent-primary-400" />
        <div className="flex items-center gap-0.5">
          <button className={btn} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
          <button className={btn} onClick={() => seek(time - 10)} aria-label="Back 10 seconds"><RotateCcw size={17} /></button>
          <button className={btn} onClick={() => seek(time + 10)} aria-label="Forward 10 seconds"><RotateCw size={17} /></button>
          <button className={btn} onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <span className="ml-1 text-xs tabular-nums text-white">{fmtDuration(time)} / {fmtDuration(duration)}</span>
          <select aria-label="Playback speed" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="ml-auto h-8 cursor-pointer rounded-lg bg-transparent px-1 text-xs font-semibold text-white">{[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r} className="text-ink">{r}x</option>)}</select>
          <button className={btn} onClick={full} aria-label="Toggle fullscreen"><Maximize size={17} /></button>
        </div>
      </div>
    </div>
  );
}
