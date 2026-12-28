import type { Msg } from "@/lib/i18n";
export type CategoryId = "personal" | "business" | "finance" | "legal";
export interface TemplateCategory {
  id: CategoryId;
  name: Msg;
}
export const CATEGORIES: TemplateCategory[] = [
  {
    id: "personal",
    name: { en: "Personal", ja: "個人", th: "ส่วนตัว", zh: "个人", zht: "個人" },
  },
  {
    id: "business",
    name: { en: "Business", ja: "ビジネス", th: "ธุรกิจ", zh: "商务", zht: "商務" },
  },
  {
    id: "finance",
    name: { en: "Finance", ja: "お金", th: "การเงิน", zh: "财务", zht: "財務" },
  },
  {
    id: "legal",
    name: { en: "Legal", ja: "契約", th: "กฎหมาย", zh: "法务", zht: "法務" },
  },
];
export interface NoteTemplate {
  id: string;
  name: Msg;
  category: CategoryId;
  task?: boolean;
  goal?: boolean;
  body: Msg;
}
export const TASK_TEMPLATE: NoteTemplate = {
  id: "task",
  name: { en: "Task", ja: "タスク", th: "งาน", zh: "任务", zht: "任務" },
  category: "personal",
  task: true,
  body: {
    en: `## Outcome

> What will be true when this is done?

## Next step

- [ ]

## Notes
`,
    ja: `## 完了の状態

> 完了したとき、何が実現していますか？

## 次の一歩

- [ ]

## メモ
`,
    th: `## ผลลัพธ์

> เมื่อเสร็จแล้ว อะไรจะเกิดขึ้นจริง?

## ขั้นตอนถัดไป

- [ ]

## บันทึก
`,
    zh: `## 完成状态

> 完成后，什么会成为现实？

## 下一步

- [ ]

## 备注
`,
    zht: `## 完成狀態

> 完成後，什麼會成為現實？

## 下一步

- [ ]

## 備註
`,
  },
};
export const GOAL_TEMPLATE: NoteTemplate = {
  id: "goal",
  name: { en: "Goal", ja: "ゴール", th: "เป้าหมาย", zh: "目标", zht: "目標" },
  category: "personal",
  task: true,
  goal: true,
  body: {
    en: `## Direction

> Why does this goal matter?

## Success looks like

-

## Next tasks

- [ ]

## Notes
`,
    ja: `## 方向

> なぜこのゴールが大切ですか？

## 成功の状態

-

## 次のタスク

- [ ]

## メモ
`,
    th: `## ทิศทาง

> ทำไมเป้าหมายนี้จึงสำคัญ?

## ความสำเร็จคือ

-

## งานถัดไป

- [ ]

## บันทึก
`,
    zh: `## 方向

> 为什么这个目标很重要？

## 成功的样子

-

## 后续任务

- [ ]

## 备注
`,
    zht: `## 方向

> 為什麼這個目標很重要？

## 成功的樣子

-

## 後續任務

- [ ]

## 備註
`,
  },
};

export const TEMPLATES: NoteTemplate[] = [
  TASK_TEMPLATE,
  GOAL_TEMPLATE,
  {
    id: "meeting",
    name: { en: "Meeting", ja: "ミーティング", th: "ประชุม", zh: "会议", zht: "會議" },
    category: "business",
    body: {
      en: `## {date} — Meeting

#meeting

## Who

-

## Decided

> One line per decision: what changed because of this hour?

## Next tasks

- [ ]
- [ ]
`,
      ja: `## {date} — ミーティング

#meeting

## 参加者

-

## 決まったこと

> 決定ごとに1行 — この1時間で何が変わった?

## 次のタスク

- [ ]
- [ ]
`,
      th: `## ประชุมวันที่ {date}

#meeting

## ใครบ้าง

-

## ตัดสินใจอะไร

> หนึ่งบรรทัดต่อหนึ่งการตัดสินใจ — ชั่วโมงนี้เปลี่ยนอะไรไปบ้าง

## งานถัดไป

- [ ]
- [ ]
`,
      zh: `## {date} — 会议

#meeting

## 参加者

-

## 决定事项

> 每条决定一行——这一小时改变了什么?

## 下一步任务

- [ ]
- [ ]
`,
      zht: `## {date} — 會議

#meeting

## 參加者

-

## 決定事項

> 每項決定一行——這一小時改變了什麼?

## 下一步任務

- [ ]
- [ ]
`,
    },
  },
  {
    id: "journal",
    name: { en: "Journal", ja: "日記", th: "บันทึกประจำวัน", zh: "日记", zht: "日記" },
    category: "personal",
    body: {
      en: `## {date}

#journal

> What moved today?

## Today

## Felt

## Tomorrow

- [ ]
`,
      ja: `## {date}

#journal

> 今日、何が動いた?

## 今日

## 感じたこと

## 明日

- [ ]
`,
      th: `## {date}

#journal

> วันนี้มีอะไรขยับบ้าง

## วันนี้

## รู้สึก

## พรุ่งนี้

- [ ]
`,
      zh: `## {date}

#journal

> 今天，有什么触动你?

## 今天

## 感受

## 明天

- [ ]
`,
      zht: `## {date}

#journal

> 今天，有什麼觸動你?

## 今天

## 感受

## 明天

- [ ]
`,
    },
  },
  {
    id: "todo",
    task: true,
    name: {
      en: "To-do List",
      ja: "やることリスト",
      th: "รายการสิ่งที่ต้องทำ",
      zh: "待办清单",
      zht: "待辦清單",
    },
    category: "personal",
    body: {
      en: `## {date}

#todo

## Today

- [ ]
- [ ]
- [ ]

## Soon

- [ ]

## Someday

-

> A line that has waited a week is a [[Goals]] or a no.
`,
      ja: `## {date}

#todo

## 今日

- [ ]
- [ ]
- [ ]

## まもなく

- [ ]

## いつか

-

> 一週間待った項目は [[Goals]] か、やらないかのどちらか。
`,
      th: `## {date}

#todo

## วันนี้

- [ ]
- [ ]
- [ ]

## เร็ว ๆ นี้

- [ ]

## สักวัน

-

> สิ่งที่รอมาหนึ่งสัปดาห์ คือ [[Goals]] หรือไม่ก็ตัดทิ้ง
`,
      zh: `## {date}

#todo

## 今天

- [ ]
- [ ]
- [ ]

## 近期

- [ ]

## 有朝一日

-

> 等了一周的事项，要么是 [[Goals]]，要么就是不做。
`,
      zht: `## {date}

#todo

## 今天

- [ ]
- [ ]
- [ ]

## 近期

- [ ]

## 有朝一日

-

> 等了一週的事項，要麼是 [[Goals]]，要麼就是不做。
`,
    },
  },
  {
    id: "idea",
    name: { en: "Idea", ja: "アイデア", th: "ไอเดีย", zh: "想法", zht: "想法" },
    category: "personal",
    body: {
      en: `## The idea

#idea

> Say it in one sentence. If it needs three, it is three ideas.

## Why it matters

## First step

- [ ]

## Grew from

- [[Ideas]]
`,
      ja: `## アイデア

#idea

> 一文で言い切る — 三文いるなら、それは三つのアイデア。

## なぜ大事か

## 最初の一歩

- [ ]

## どこから来たか

- [[Ideas]]
`,
      th: `## ไอเดีย

#idea

> พูดให้จบในประโยคเดียว — ถ้าต้องใช้สามประโยค แสดงว่ามีสามไอเดีย

## ทำไมถึงสำคัญ

## ก้าวแรก

- [ ]

## งอกมาจาก

- [[Ideas]]
`,
      zh: `## 想法

#idea

> 用一句话说清楚——如果要三句话，那就是三个想法。

## 为什么重要

## 第一步

- [ ]

## 源自

- [[Ideas]]
`,
      zht: `## 想法

#idea

> 用一句話說清楚——如果要三句話，那就是三個想法。

## 為什麼重要

## 第一步

- [ ]

## 源自

- [[Ideas]]
`,
    },
  },
  {
    id: "reading",
    name: { en: "Reading Note", ja: "読書メモ", th: "บันทึกการอ่าน", zh: "读书笔记", zht: "讀書筆記" },
    category: "personal",
    body: {
      en: `## Title — author

#reading

> Why this one, why now?

## Worth keeping

> The line you would carry out of this book.

## In my own words

## Talks to

- [[ ]]

## So I will

- [ ]
`,
      ja: `## 書名 — 著者

#reading

> なぜ今、この一冊?

## 残しておきたい一節

> この本から持ち帰る一行。

## 自分の言葉で

## つながる先

- [[ ]]

## だからこうする

- [ ]
`,
      th: `## ชื่อหนังสือ: ผู้เขียน

#reading

> ทำไมต้องเล่มนี้ และทำไมต้องตอนนี้

## ท่อนที่อยากเก็บไว้

> ประโยคเดียวที่อยากเอาติดตัวออกมาจากเล่มนี้

## ในคำพูดของเราเอง

## เชื่อมกับ

- [[ ]]

## แล้วเราจะ

- [ ]
`,
      zh: `## 书名 — 作者

#reading

> 为什么是这本，为什么是现在？

## 想留下的段落

> 你想从这本书里带走的那一句。

## 用自己的话说

## 与它对话的

- [[ ]]

## 所以我要

- [ ]
`,
      zht: `## 書名 — 作者

#reading

> 為什麼是這本，為什麼是現在？

## 想留下的段落

> 你想從這本書裡帶走的那一句。

## 用自己的話說

## 與它對話的

- [[ ]]

## 所以我要

- [ ]
`,
    },
  },
  {
    id: "research",
    name: {
      en: "Research Note",
      ja: "リサーチノート",
      th: "บันทึกการค้นคว้า",
      zh: "研究笔记",
      zht: "研究筆記",
    },
    category: "personal",
    body: {
      en: `## Research note

#research

Question:

Date: {date}

## Sources

- [[ ]]

## What the evidence says

-

## What does not fit

-

## My conclusion

> Separate what the sources show from what I infer.

## Related

- [[ ]]

## Next inquiry

- [ ]
`,
      ja: `## リサーチノート

#research

問い:

日付: {date}

## 情報源

- [[ ]]

## 根拠から言えること

-

## 当てはまらないこと

-

## 自分の結論

> 情報源が示すことと、自分の推測を分ける。

## 関連

- [[ ]]

## 次に調べること

- [ ]
`,
      th: `## บันทึกการค้นคว้า

#research

คำถาม:

วันที่: {date}

## แหล่งข้อมูล

- [[ ]]

## หลักฐานบอกอะไร

-

## สิ่งที่ยังไม่ลงตัว

-

## ข้อสรุปของเรา

> แยกสิ่งที่แหล่งข้อมูลยืนยันออกจากสิ่งที่เราตีความ

## เรื่องที่เกี่ยวข้อง

- [[ ]]

## ค้นต่อ

- [ ]
`,
      zh: `## 研究笔记

#research

问题:

日期: {date}

## 资料来源

- [[ ]]

## 证据说明了什么

-

## 尚不吻合之处

-

## 我的结论

> 把资料显示的事实与自己的推断分开。

## 相关笔记

- [[ ]]

## 下一步调查

- [ ]
`,
      zht: `## 研究筆記

#research

問題:

日期: {date}

## 資料來源

- [[ ]]

## 證據說明了什麼

-

## 尚不吻合之處

-

## 我的結論

> 把資料顯示的事實與自己的推論分開。

## 相關筆記

- [[ ]]

## 下一步調查

- [ ]
`,
    },
  },
  {
    id: "trip",
    task: true,
    name: { en: "Trip", ja: "旅の計画", th: "แผนเที่ยว", zh: "旅行计划", zht: "旅行計畫" },
    category: "personal",
    body: {
      en: `## Trip — {date}

#trip

## Where

- [[ ]]

## Getting there and back

-

## Booked

- [ ]

## To pack

- [ ]

> What would make this one worth remembering?
`,
      ja: `## 旅 — {date}

#trip

## 行き先

- [[ ]]

## 行きと帰り

-

## 予約済み

- [ ]

## 持ちもの

- [ ]

> どうなれば、この旅は憶えておく価値になる?
`,
      th: `## ทริปวันที่ {date}

#trip

## ไปไหน

- [[ ]]

## ขาไปและขากลับ

-

## จองแล้ว

- [ ]

## ของที่ต้องเอาไป

- [ ]

> อะไรจะทำให้ทริปนี้ควรค่าแก่การจดจำ
`,
      zh: `## 旅行 — {date}

#trip

## 去哪里

- [[ ]]

## 怎么去，怎么回

-

## 已预订

- [ ]

## 要带的东西

- [ ]

> 怎样才让这趟旅行值得记住？
`,
      zht: `## 旅行 — {date}

#trip

## 去哪裡

- [[ ]]

## 怎麼去，怎麼回

-

## 已預訂

- [ ]

## 要帶的東西

- [ ]

> 怎樣才讓這趟旅行值得記住？
`,
    },
  },
  {
    id: "decision",
    task: true,
    name: { en: "Decision", ja: "意思決定", th: "การตัดสินใจ", zh: "决定", zht: "決定" },
    category: "personal",
    body: {
      en: `## The decision

#decision

> What is being decided, and by when?

## Options

-

## What matters most

-

## Touches

- [[ ]]

## Decided on {date}

> Name what you chose, and what you gave up for it.
`,
      ja: `## 決めること

#decision

> 何を、いつまでに決める?

## 選択肢

-

## いちばん大事なこと

-

## 関わる先

- [[ ]]

## {date} に決めた

> 選んだものと、手放したものの両方を書く。
`,
      th: `## เรื่องที่ต้องตัดสินใจ

#decision

> ตัดสินใจเรื่องอะไร และภายในเมื่อไหร่

## ทางเลือก

-

## อะไรสำคัญที่สุด

-

## เกี่ยวข้องกับ

- [[ ]]

## ตัดสินใจเมื่อ {date}

> เขียนทั้งสิ่งที่เลือก และสิ่งที่ยอมปล่อยไป
`,
      zh: `## 要做的决定

#decision

> 决定什么？期限是什么时候？

## 选项

-

## 最重要的是

-

## 牵涉到

- [[ ]]

## 于 {date} 决定

> 写下你选了什么——以及为此放弃了什么。
`,
      zht: `## 要做的決定

#decision

> 決定什麼？期限是什麼時候？

## 選項

-

## 最重要的是

-

## 牽涉到

- [[ ]]

## 於 {date} 決定

> 寫下你選了什麼——以及為此放棄了什麼。
`,
    },
  },
  {
    id: "review",
    task: true,
    name: {
      en: "Weekly Review",
      ja: "週のふりかえり",
      th: "ทบทวนรายสัปดาห์",
      zh: "每周回顾",
      zht: "每週回顧",
    },
    category: "business",
    body: {
      en: `## Week of {date}

#weekly

## Went well

-

## Learned

-

## Next week

- [ ]

> Look at [[Goals]] before you close this.
`,
      ja: `## {date} の週

#weekly

## うまくいったこと

-

## 学んだこと

-

## 来週

- [ ]

> 閉じる前に [[Goals]] を見ておく。
`,
      th: `## สัปดาห์ของ {date}

#weekly

## ที่ไปได้ดี

-

## ที่ได้เรียนรู้

-

## สัปดาห์หน้า

- [ ]

> ดู [[Goals]] ก่อนปิดหน้านี้
`,
      zh: `## {date} 所在的一周

#weekly

## 进展顺利

-

## 学到的

-

## 下周

- [ ]

> 关闭前先看看 [[Goals]]。
`,
      zht: `## {date} 所在的一週

#weekly

## 進展順利

-

## 學到的

-

## 下週

- [ ]

> 關閉前先看看 [[Goals]]。
`,
    },
  },
  {
    id: "brief",
    name: { en: "Project Brief", ja: "企画メモ", th: "สรุปโครงการ", zh: "项目简报", zht: "專案簡報" },
    category: "business",
    body: {
      en: `## Project brief

#brief

Owner:

Date: {date}

## What we are making
-

## Why now
-

## Not doing
-

## How we will know it worked
-

## Next tasks
- [ ]
- [ ]`,
      ja: `## 企画メモ

#brief

担当:

日付: {date}

## つくるもの
-

## なぜ今か
-

## やらないこと
-

## 成功をどう測るか
-

## 次のタスク
- [ ]
- [ ]`,
      th: `## สรุปโครงการ

#brief

ผู้รับผิดชอบ:

วันที่: {date}

## สิ่งที่จะทำ
-

## ทำไมต้องตอนนี้
-

## สิ่งที่จะไม่ทำ
-

## วัดผลสำเร็จอย่างไร
-

## งานถัดไป
- [ ]
- [ ]`,
      zh: `## 项目简报

#brief

负责人:

日期: {date}

## 我们要做什么
-

## 为什么是现在
-

## 不做什么
-

## 怎样算成功
-

## 下一步任务
- [ ]
- [ ]`,
      zht: `## 專案簡報

#brief

負責人:

日期: {date}

## 我們要做什麼
-

## 為什麼是現在
-

## 不做什麼
-

## 怎樣算成功
-

## 下一步任務
- [ ]
- [ ]`,
    },
  },
  {
    id: "sop",
    name: {
      en: "SOP / Runbook",
      ja: "手順書 / ランブック",
      th: "คู่มือปฏิบัติงาน",
      zh: "标准流程 / 运行手册",
      zht: "標準流程 / 操作手冊",
    },
    category: "business",
    body: {
      en: `## SOP / Runbook

#sop

Owner:

Reviewed: {date}

## Purpose

-

## Before you start

- [ ]

## Steps

1.

## Verify

- [ ]

## If it goes wrong

-

## Related

- [[ ]]
`,
      ja: `## 手順書 / ランブック

#sop

担当:

確認日: {date}

## 目的

-

## 始める前に

- [ ]

## 手順

1.

## 確認

- [ ]

## 問題が起きたら

-

## 関連

- [[ ]]
`,
      th: `## คู่มือปฏิบัติงาน

#sop

ผู้รับผิดชอบ:

ทบทวนเมื่อ: {date}

## จุดประสงค์

-

## ก่อนเริ่ม

- [ ]

## ขั้นตอน

1.

## ตรวจสอบผล

- [ ]

## หากเกิดปัญหา

-

## เรื่องที่เกี่ยวข้อง

- [[ ]]
`,
      zh: `## 标准流程 / 运行手册

#sop

负责人:

复核日期: {date}

## 目的

-

## 开始之前

- [ ]

## 步骤

1.

## 验证

- [ ]

## 出现问题时

-

## 相关笔记

- [[ ]]
`,
      zht: `## 標準流程 / 操作手冊

#sop

負責人:

複核日期: {date}

## 目的

-

## 開始之前

- [ ]

## 步驟

1.

## 驗證

- [ ]

## 出現問題時

-

## 相關筆記

- [[ ]]
`,
    },
  },
  {
    id: "retrospective",
    name: {
      en: "Project Retrospective",
      ja: "プロジェクトふりかえり",
      th: "ทบทวนโครงการ",
      zh: "项目复盘",
      zht: "專案回顧",
    },
    category: "business",
    body: {
      en: `## Project retrospective

#retrospective

Project: [[ ]]

Date: {date}

## Intended outcome

-

## Result

-

## Went well

-

## Did not go well

-

## Decisions to keep

- [[ ]]

## Follow-up tasks

- [ ]
- [ ]
`,
      ja: `## プロジェクトふりかえり

#retrospective

プロジェクト: [[ ]]

日付: {date}

## 目指した成果

-

## 結果

-

## うまくいったこと

-

## うまくいかなかったこと

-

## 残す判断

- [[ ]]

## 次のタスク

- [ ]
- [ ]
`,
      th: `## ทบทวนโครงการ

#retrospective

โครงการ: [[ ]]

วันที่: {date}

## ผลลัพธ์ที่ตั้งใจไว้

-

## ผลที่เกิดขึ้น

-

## สิ่งที่ทำได้ดี

-

## สิ่งที่ยังไม่ดี

-

## การตัดสินใจที่ควรเก็บไว้

- [[ ]]

## งานที่ต้องทำต่อ

- [ ]
- [ ]
`,
      zh: `## 项目复盘

#retrospective

项目: [[ ]]

日期: {date}

## 预期成果

-

## 实际结果

-

## 做得好的地方

-

## 做得不好的地方

-

## 值得保留的决定

- [[ ]]

## 后续任务

- [ ]
- [ ]
`,
      zht: `## 專案回顧

#retrospective

專案: [[ ]]

日期: {date}

## 預期成果

-

## 實際結果

-

## 做得好的地方

-

## 做得不好的地方

-

## 值得保留的決定

- [[ ]]

## 後續任務

- [ ]
- [ ]
`,
    },
  },
  {
    id: "recipe",
    name: { en: "Recipe", ja: "レシピ", th: "สูตรอาหาร", zh: "食谱", zht: "食譜" },
    category: "personal",
    body: {
      en: `## Recipe

#recipe

Serves:

Takes:

<!-- cols: text:w=58, text:w=20, text:w=22 -->
| Ingredient | Amount | Note |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## Method
1.

> Write it the way you actually cook it.`,
      ja: `## レシピ

#recipe

人数:

時間:

<!-- cols: text:w=58, text:w=20, text:w=22 -->
| 材料 | 分量 | メモ |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## 作り方
1.

> 実際につくる順で書く。`,
      th: `## สูตรอาหาร

#recipe

สำหรับกี่คน:

ใช้เวลา:

<!-- cols: text:w=58, text:w=20, text:w=22 -->
| ส่วนผสม | ปริมาณ | หมายเหตุ |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## วิธีทำ
1.

> เขียนตามที่ทำจริง`,
      zh: `## 食谱

#recipe

份量:

耗时:

<!-- cols: text:w=58, text:w=20, text:w=22 -->
| 食材 | 用量 | 备注 |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## 做法
1.

> 按你真正下厨的顺序写。`,
      zht: `## 食譜

#recipe

份量:

耗時:

<!-- cols: text:w=58, text:w=20, text:w=22 -->
| 食材 | 用量 | 備註 |
|---|---|---|
|  |  |  |
|  |  |  |
|  |  |  |

## 做法
1.

> 按你真正下廚的順序寫。`,
    },
  },
];
