import { useState, type ReactNode } from 'react';
import {
  BarChart3, Check, ChevronDown, Cloud, Code2, Download, FileArchive, FileText, Link2, Megaphone, Palette, PlayCircle, Presentation, Terminal, type LucideIcon,
} from 'lucide-react';
import { cn, fmtBytes, fmtDuration } from '@/lib/utils';
import type { Course, FileRef, ResourceType, ThemeKey } from '@/types';
import { api, errorMessage } from '@/services/api';
import { Badge, Spinner } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/overlay';

const THEMES: Record<ThemeKey, [string, string, LucideIcon]> = {
  indigo: ['#E7E4FD', '#4335C9', Code2], teal: ['#DDF3F0', '#0F766E', Terminal], amber: ['#FDF0DA', '#A9660B', Megaphone],
  rose: ['#FCE5EA', '#B4325A', Palette], sky: ['#E1F0FB', '#1F6FAE', BarChart3], violet: ['#EFE5FC', '#7432C4', Code2], emerald: ['#DFF5EA', '#0E7A4F', Cloud],
};
export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[];

export function CourseThumb({ course, className, iconSize = 32 }: { course: Pick<Course, 'theme' | 'thumbnail'>; className?: string; iconSize?: number }) {
  const [bg, fg, Icon] = THEMES[course.theme];
  if (course.thumbnail) return <img src={course.thumbnail} alt="" className={cn('object-cover', className)} />;
  return (
    <div aria-hidden className={cn('relative flex items-center justify-center overflow-hidden', className)} style={{ background: bg, color: fg }}>
      <svg className="absolute inset-0 h-full w-full opacity-[.13]" viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" strokeWidth="1.5">
        {[24, 46, 68, 90, 112].map((r) => <path key={r} d={`M ${100 - r} 110 A ${r} ${r} 0 0 1 ${100 + r} 110`} />)}
      </svg>
      <Icon size={iconSize} strokeWidth={1.7} className="relative" />
    </div>
  );
}

const RES: Record<ResourceType, [LucideIcon, string]> = {
  pdf: [FileText, 'PDF'], pptx: [Presentation, 'Slides'], docx: [FileText, 'Document'], zip: [FileArchive, 'ZIP'], link: [Link2, 'File'],
};
export const resourceType = (name: string): ResourceType => {
  const ext = name.split('.').pop()?.toLowerCase();
  return ext === 'pdf' || ext === 'pptx' || ext === 'docx' || ext === 'zip' ? ext : 'link';
};

/** Hook: download a private Storage file through a short-lived signed URL. */
function useFileDownload() {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const toast = useToast();
  const open = async (file: FileRef) => {
    if (!file.path) { toast.info('Sample file', `"${file.name}" is listed as sample data and has no uploaded file.`); return; }
    setState('loading');
    try {
      const url = await api.fileUrl(file.path, file.name);
      const a = Object.assign(document.createElement('a'), { href: url, rel: 'noopener', target: '_blank' });
      document.body.appendChild(a); a.click(); a.remove();
      setState('done');
    } catch (e) {
      setState('idle');
      toast.error("Couldn't open the file", errorMessage(e));
    }
  };
  return { state, open };
}

/** Any clickable element that downloads a stored file (message attachments, submission files). */
export function FileChip({ file, className, children }: { file: FileRef; className?: string; children: ReactNode }) {
  const { state, open } = useFileDownload();
  return <button type="button" className={className} onClick={() => void open(file)} aria-busy={state === 'loading'} title={file.path ? `Download ${file.name}` : 'Sample file'}>{children}</button>;
}

export function ResourceCard({ resource }: { resource: FileRef }) {
  const { state, open } = useFileDownload();
  const [Icon, label] = RES[resourceType(resource.name)];
  const download = () => void open(resource);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-white p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary"><Icon size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium" title={resource.name}>{resource.name}</p>
        <p className="text-xs text-muted">{label} · {fmtBytes(resource.size)}</p>
      </div>
      <button onClick={download} disabled={state === 'loading'} aria-label={`Download ${resource.name}`} className="rounded-lg p-2 text-muted hover:bg-canvas hover:text-primary">
        {state === 'loading' ? <Spinner size={16} /> : state === 'done' ? <Check size={16} className="text-success" /> : <Download size={16} />}
      </button>
    </div>
  );
}

/** Read-only curriculum accordion used by the player, previews and course pages. */
export function ModuleAccordion({ course, completed, currentId, onSelect, showDrafts }: {
  course: Course; completed?: Set<string>; currentId?: string; onSelect?: (lessonId: string) => void; showDrafts?: boolean;
}) {
  const modules = course.modules.filter((m) => showDrafts || m.visible).map((m) => ({ ...m, lessons: m.lessons.filter((l) => showDrafts || l.status === 'published') }));
  const currentModule = modules.find((m) => m.lessons.some((l) => l.id === currentId))?.id ?? modules[0]?.id;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpenId = (id: string) => open[id] ?? id === currentModule;
  return (
    <div className="divide-y divide-line">
      {modules.map((m, i) => {
        const done = m.lessons.filter((l) => completed?.has(l.id)).length;
        const isOpen = isOpenId(m.id);
        return (
          <div key={m.id}>
            <button aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [m.id]: !isOpen }))} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-canvas">
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted">Module {i + 1} · {completed ? `${done}/${m.lessons.length} complete` : `${m.lessons.length} lessons`}</span>
                <span className="block text-[13px] font-semibold">{m.title}</span>
              </span>
              <ChevronDown size={16} className={cn('shrink-0 text-muted transition-transform', isOpen && 'rotate-180')} />
            </button>
            {isOpen && (
              <ul className="pb-2">
                {m.lessons.length === 0 && <li className="px-4 py-2 text-xs text-muted">No lessons yet.</li>}
                {m.lessons.map((l) => {
                  const on = l.id === currentId;
                  return (
                    <li key={l.id}>
                      <button disabled={!onSelect} onClick={() => onSelect?.(l.id)} aria-current={on ? 'true' : undefined}
                        className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px]', on ? 'bg-primary-50 font-medium text-primary' : onSelect && 'hover:bg-canvas')}>
                        {completed?.has(l.id)
                          ? <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-success text-white"><Check size={11} strokeWidth={3} /><span className="sr-only">Completed</span></span>
                          : <PlayCircle size={18} className={cn('shrink-0', on ? 'text-primary' : 'text-muted')} />}
                        <span className="min-w-0 flex-1">{l.title}</span>
                        {l.status === 'draft' && <Badge>Draft</Badge>}
                        <span className="text-xs text-muted tabular-nums">{fmtDuration(l.duration)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
