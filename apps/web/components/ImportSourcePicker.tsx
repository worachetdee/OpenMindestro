"use client";
import { useRef } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { useT } from "@/lib/i18n";
import { useCompact } from "@/lib/compact";
import type { ImportSource } from "@/lib/vault";
import type { PixelIconName } from "@/lib/pixelicons";
import { SETTINGS_STORAGE } from "@/locales/settings-storage";
import { ACTIVATION } from "@/locales/activation";
import { CARD, SETUP } from "@/components/ui/cardStyles";
export type ImportSelection = {
  files: File[];
  source: ImportSource;
  directory: boolean;
};
type Source = {
  id: string;
  source: ImportSource;
  label: string;
  icon: PixelIconName;
  note: string;
  pickFiles?: boolean;
};
function useSources(setup: boolean): Source[] {
  const t = useT(SETTINGS_STORAGE);
  const a = useT(ACTIVATION);
  const { active: compact } = useCompact();
  const plain: Source[] = [
    {
      id: "files",
      source: "files",
      pickFiles: true,
      icon: "file",
      label: t("importSourceFiles"),
      note: setup ? a("filesNote") : t("importSourceFilesNote"),
    },
    {
      id: "folder",
      source: "folder",
      icon: "vault",
      label: t("importSourceFolder"),
      note: setup ? a("folderNote") : t("importSourceFolderNote"),
    },
  ];
  const apple: Source = {
    id: "apple-notes",
    source: "apple-notes",
    pickFiles: compact,
    icon: "notes",
    label: "Apple Notes",
    note: compact ? a("markdownFiles") : setup ? a("exportMarkdown") : t("importSourceAppleNote"),
  };
  if (setup)
    return [
      apple,
      {
        id: "obsidian",
        source: "obsidian-logseq",
        icon: "mind",
        label: "Obsidian",
        note: a("vaultMarkdown"),
      },
      {
        id: "notion",
        source: "notion-keep-evernote",
        icon: "table",
        label: "Notion",
        note: a("exportNotion"),
      },
      {
        id: "keep",
        source: "notion-keep-evernote",
        icon: "idea",
        label: "Google Keep",
        note: a("exportTakeout"),
      },
      {
        id: "evernote",
        source: "notion-keep-evernote",
        icon: "project",
        label: "Evernote",
        note: a("exportHTML"),
      },
      {
        id: "logseq",
        source: "obsidian-logseq",
        icon: "listBox",
        label: "Logseq",
        note: a("graphMarkdown"),
      },
      ...plain,
    ];
  return [
    ...plain,
    apple,
    {
      id: "obsidian-logseq",
      source: "obsidian-logseq",
      icon: "mind",
      label: "Obsidian & Logseq",
      note: t("importSourceVaultAppsNote"),
    },
    {
      id: "notion-keep-evernote",
      source: "notion-keep-evernote",
      icon: "transfer",
      label: "Notion, Google Keep & Evernote",
      note: t("importSourceExportAppsNote"),
    },
  ];
}
export function ImportSourcePicker({
  onSelect,
  disabled = false,
  dress = "app",
}: {
  dress?: "app" | "setup";
  onSelect: (selection: ImportSelection) => void;
  disabled?: boolean;
}) {
  const filesRef = useRef<HTMLInputElement>(null);
  const directoryRef = useRef<HTMLInputElement>(null);
  const pendingSource = useRef<ImportSource>("files");
  const setup = dress === "setup";
  const sources = useSources(setup);
  const selected = (input: HTMLInputElement, directory: boolean) => {
    const files = [...(input.files ?? [])];
    if (files.length && !disabled) onSelect({ files, source: pendingSource.current, directory });
  };
  const pick = (source: Source, app = false) => {
    const style = app
      ? "flex-col gap-2 rounded-plate border border-line bg-surface p-3 hover:border-line-strong @xl:p-4"
      : setup
        ? "items-start gap-2.5 rounded-corner p-2.5 sm:gap-3 sm:p-3"
        : `${CARD.choice} ${CARD.choiceIdle} items-start gap-3`;
    return (
      <button
        key={source.id}
        type="button"
        data-import-source={source.id}
        disabled={disabled}
        className={`flex min-w-0 ${setup ? CARD.interactive : ""} ${style}`}
        onClick={() => {
          pendingSource.current = source.source;
          const input = source.pickFiles ? filesRef.current : directoryRef.current;
          if (input) {
            input.value = "";
            input.click();
          }
        }}
      >
        <span className={app ? "text-ink" : "mt-0.5 shrink-0 text-ink-2"}>
          <PixelIcon name={source.icon} size={app ? 22 : 16} />
        </span>
        <span className="min-w-0 break-words">
          <span
            className={setup ? `block ${SETUP.title}` : "block text-sm font-medium leading-5 text-ink"}
          >
            {source.label}
          </span>
          <span
            className={
              setup
                ? "block text-xs leading-4 text-ink-2 @xl:text-sm @xl:leading-5"
                : "mt-1 block text-xs leading-5 text-ink-2"
            }
          >
            {source.note}
          </span>
        </span>
      </button>
    );
  };
  return (
    <>
      <input
        ref={filesRef}
        data-import-files-input
        type="file"
        multiple
        accept=".md,.markdown,.txt,.html,.htm"
        className="hidden"
        disabled={disabled}
        onChange={(event) => selected(event.target, false)}
      />
      <input
        ref={directoryRef}
        data-import-directory-input
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        className="hidden"
        disabled={disabled}
        onChange={(event) => selected(event.target, true)}
      />
      {setup ? (
        <div data-import-sources className="@container">
          <div
            data-import-apps
            className="grid auto-rows-fr grid-cols-2 gap-2 @xl:grid-cols-3 @xl:gap-3"
          >
            {sources.slice(0, -2).map((source) => pick(source, true))}
          </div>
          <div
            data-import-local
            className="mt-3 grid grid-cols-2 gap-1 rounded-plate border border-line p-1"
          >
            {sources.slice(-2).map((source) => pick(source))}
          </div>
        </div>
      ) : (
        <div data-import-sources className={CARD.choiceGrid}>
          {sources.map((source) => pick(source))}
        </div>
      )}
    </>
  );
}
