"use client";
import { PixelIcon } from "@/components/PixelIcon";
import { requestDraftRecovery } from "@/lib/draftrecovery";
import { useRecoveryDrafts } from "@/lib/useRecoveryDrafts";
import { useT } from "@/lib/i18n";
import { BANNER } from "@/lib/ui";
import { RECOVERY } from "@/locales/recovery";
export function DraftRecoveryBanner() {
  const t = useT(RECOVERY);
  const drafts = useRecoveryDrafts();
  if (!drafts.length) return null;
  return (
    <div className="px-2 pt-2 pb-1" data-draft-recovery>
      <span className="sr-only" role="status">
        {t(drafts.length === 1 ? "summaryOne" : "summary", { n: drafts.length })}
      </span>
      <button
        type="button"
        data-recovery-review
        aria-haspopup="dialog"
        onClick={requestDraftRecovery}
        className={`${BANNER} grid min-h-14 w-full grid-cols-[16px_minmax(0,1fr)_12px] items-center gap-3 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink motion-reduce:transition-none`}
      >
        <span className="text-ink-2">
          <PixelIcon name="history" size={16} />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-medium leading-5 text-ink">{t("title")}</span>
          <span className="block text-xs leading-5 text-ink-2">
            {t(drafts.length === 1 ? "reviewOne" : "reviewCount", { n: drafts.length })}
          </span>
        </span>
        <span className="text-ink-2">
          <PixelIcon name="chevronRight" size={12} />
        </span>
      </button>
    </div>
  );
}
