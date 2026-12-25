import { AlertCircle, ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react';
import type { NarrativeResponse } from '../types/market.ts';
import { formatTimeShort, formatUsdCompact, safeExternalUrl } from '../lib/format.ts';

interface NarrativePanelProps {
  symbol: string;
  narrative: NarrativeResponse | null;
  loading: boolean;
  error: string | null;
  onRun: (force?: boolean) => void;
}

function renderSafeMarkdownBlocks(md: string) {
  const lines = md.split('\n');
  const blocks: Array<{ type: 'h3' | 'p' | 'li'; text: string }> = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
    } else if (line.startsWith('## ')) {
      blocks.push({ type: 'h3', text: line.slice(3).trim() });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push({ type: 'li', text: line.slice(2).trim() });
    } else {
      blocks.push({ type: 'p', text: line });
    }
  }

  function renderInline(text: string) {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-[#ECE7E1]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  }

  return (
    <div className="space-y-2.5 text-[12px] leading-relaxed text-[#A19990]">
      {blocks.map((block, i) => {
        if (block.type === 'h3') {
          return (
            <h3
              key={i}
              className={`text-xs font-semibold text-[#ECE7E1] ${i > 0 ? 'border-t border-[#2A2622] pt-3' : ''}`}
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === 'li') {
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="text-[#6E675F]">—</span>
              <span>{renderInline(block.text)}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

export function NarrativePanel({
  symbol,
  narrative,
  loading,
  error,
  onRun,
}: NarrativePanelProps) {
  return (
    <div className="space-y-3.5 p-3.5">
      <button
        type="button"
        onClick={() => onRun(Boolean(narrative))}
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-md bg-[#D9A85B] px-3.5 py-2 text-xs font-semibold text-[#141210] transition-colors hover:bg-[#E4B76E] disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : narrative ? (
          <RefreshCw className="h-3.5 w-3.5" />
        ) : (
          <Search className="h-3.5 w-3.5" />
        )}
        <span>
          {loading
            ? 'Mencari berita…'
            : narrative
              ? `Perbarui Riset ${symbol}`
              : `Cek Narasi & Berita ${symbol}`}
        </span>
      </button>

      {error && (
        <div className="flex items-start gap-2 rounded-md bg-[#D16266]/10 p-2.5 text-[11.5px] text-[#D16266]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!error && loading && !narrative && (
        <div className="space-y-2 py-2">
          <div className="h-3 w-32 animate-pulse rounded bg-[#2A2622]" />
          <div className="h-2.5 w-full animate-pulse rounded bg-[#1F1C19]" />
          <div className="h-2.5 w-5/6 animate-pulse rounded bg-[#1F1C19]" />
          <div className="h-2.5 w-2/3 animate-pulse rounded bg-[#1F1C19]" />
        </div>
      )}

      {!error && !loading && !narrative && (
        <p className="text-[12px] leading-relaxed text-[#A19990]">
          Riset web dijalankan manual untuk mengecek sektor, katalis, jadwal unlock, dan red flag {symbol} sebelum mengambil posisi.
        </p>
      )}

      {narrative && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2622] pb-2 text-[11px] tabular-nums text-[#6E675F]">
            <span>
              {narrative.marketCapUsd !== null
                ? `MCap ${formatUsdCompact(narrative.marketCapUsd)}`
                : 'MCap —'}
            </span>
            <span>
              {formatTimeShort(narrative.generatedAt)}
              {narrative.cached ? ' · cache' : ''}
            </span>
          </div>

          {renderSafeMarkdownBlocks(narrative.summaryMarkdown)}

          {narrative.sources.length > 0 && (
            <div className="border-t border-[#2A2622] pt-3">
              <div className="text-[11px] font-medium text-[#A19990]">Sumber</div>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {narrative.sources.map((src) => {
                  const href = safeExternalUrl(src.url);
                  if (!href) return null;
                  return (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] text-[#D9A85B] hover:underline"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
