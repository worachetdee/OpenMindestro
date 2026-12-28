import type { Metadata, Viewport } from "next";
import "@/fonts";
import "./globals.css";
import "./local.css";
import { DUO_BOOT } from "@/lib/duo-boot";
// The same four rectangles used by the animated header, on a paper tile.
const icon = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17"><rect width="17" height="17" rx="3" fill="#f9f8f5"/><path fill="#1c1b18" d="M8 2h1v13H8zM2 8h13v1H2zM7 5h3v7H7zM5 7h7v3H5z"/></svg>',
);
export const metadata: Metadata = {
  icons: { icon: "data:image/svg+xml," + icon },
  title: "OpenMindestro",
  description: "An offline workspace for your notes, ideas and tasks.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
const preload =
  `try{
 const root=document.documentElement, store=key=>localStorage.getItem('om-'+key)
 const theme=store('theme')
 root.dataset.theme=theme==='dim'||theme==='dark'?'dark':'light'
 if(theme==='dim')root.dataset.dim=''
 if(store('palette')==='mono')root.dataset.palette='mono'
 const type=store('type-theme')
 if(type)root.dataset.typeTheme=type
 const effect=store('background')
 if(effect)root.dataset.background=effect
 const lang=store('lang')
 if(lang)root.lang=lang==='zht'?'zh-Hant':lang==='zh'?'zh-Hans':lang
 const zoom=store('editor-size');if(zoom==='s'||zoom==='l')root.dataset.editorSize=zoom
 const drawer=store('drawer')||'compact'
 root.style.setProperty('--drawer-w',innerWidth<768?'0px':drawer==='hidden'?'0px':drawer==='compact'?'62px':(Number(store('notes-width'))||320)+12+'px')
}catch{};` + DUO_BOOT;
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preload }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
