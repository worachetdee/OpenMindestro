import type { Lang } from "@/lib/i18n";
type Bucket = "night" | "morning" | "afternoon" | "evening";
interface GreetingPool {
  pool: Record<Bucket, readonly string[]>;
  weekend: readonly string[];
}
const POOLS: Record<Lang, GreetingPool> = {
  en: {
    pool: {
      night: [
        "Up late. Night thoughts are the honest ones. Catch a few.",
        "The house is quiet. Say the thing.",
        "Up late. The best sentences keep odd hours too.",
      ],
      morning: [
        "Good morning. First thoughts, before the world edits them.",
        "Good morning. What survived the night?",
        "Good morning. The page is fresh. So are you, allegedly.",
        "To err is human. What will you err at today?",
      ],
      afternoon: [
        "Good afternoon. The thought you keep re-thinking: put it here.",
        "Good afternoon. Half the day happened; write down what it meant.",
        "To err is human. What have you erred at so far?",
        "Good afternoon. What's on your mind?",
      ],
      evening: [
        "Good evening. Unpack the day before it hardens.",
        "Good evening. What deserves to outlive today?",
        "Good evening. To err was human. Writing it down is the recovery.",
      ],
    },
    weekend: [
      "No agenda. That's the best writing weather there is.",
      "It's the weekend. Wander a little. On the page counts.",
      "What's on your mind this weekend?",
    ],
  },
  ja: {
    pool: {
      night: [
        "夜更かしですね。夜の考えごとは正直です。いくつか捕まえておきましょう。",
        "家は静か。あのことを、言葉にしてみましょう。",
        "夜更かしですね。いい文章も、夜型だったりします。",
      ],
      morning: [
        "おはようございます。世界に編集される前の、最初の考えを。",
        "おはようございます。昨夜を生き延びた考えはどれですか?",
        "おはようございます。ページはまっさら。あなたも、たぶん。",
        "過ちは人の常。今日は何を間違えてみますか?",
      ],
      afternoon: [
        "こんにちは。何度も考え直しているあのこと、ここに置いてみては。",
        "こんにちは。一日の半分が過ぎました。その意味を書き留めましょう。",
        "過ちは人の常。ここまでで何を間違えましたか?",
        "こんにちは。いま、何を考えていますか?",
      ],
      evening: [
        "こんばんは。固まってしまう前に、今日をほどきましょう。",
        "こんばんは。今日より長生きすべきことは何ですか?",
        "こんばんは。過つのは人、書き残すのは回復です。",
      ],
    },
    weekend: [
      "予定なし。それは最高の執筆日和です。",
      "週末です。少し寄り道を。ページの上でも数に入ります。",
      "今週末は、何を考えていますか?",
    ],
  },
  th: {
    pool: {
      night: [
        "ดึกแล้ว ความคิดตอนกลางคืนซื่อสัตย์ที่สุด รีบจับไว้สักสองสามเรื่อง",
        "บ้านเงียบแล้ว พูดสิ่งที่ค้างอยู่ออกมาเถอะ",
        "ดึกแล้ว ประโยคดี ๆ ก็ชอบนอนดึกเหมือนกัน",
      ],
      morning: [
        "อรุณสวัสดิ์ ความคิดแรกของวัน ก่อนที่โลกจะแก้ไขมัน",
        "อรุณสวัสดิ์ ความคิดไหนรอดผ่านคืนมาได้บ้าง",
        "อรุณสวัสดิ์ หน้ากระดาษยังสดใหม่ คุณก็เช่นกัน ว่ากันว่านะ",
        "ผิดพลาดเป็นเรื่องธรรมดาของมนุษย์ วันนี้จะลองพลาดเรื่องอะไรดี",
      ],
      afternoon: [
        "สวัสดียามบ่าย ความคิดที่คิดวนซ้ำอยู่ เอามาวางไว้ตรงนี้",
        "สวัสดียามบ่าย วันผ่านไปครึ่งแล้ว เขียนไว้หน่อยว่ามันหมายถึงอะไร",
        "ผิดพลาดเป็นเรื่องธรรมดาของมนุษย์ วันนี้พลาดอะไรไปแล้วบ้าง",
        "สวัสดียามบ่าย ตอนนี้คิดอะไรอยู่",
      ],
      evening: [
        "สวัสดียามเย็น แกะวันนี้ออกมาดูก่อนที่มันจะแข็งตัว",
        "สวัสดียามเย็น อะไรบ้างที่ควรอยู่ได้นานกว่าวันนี้",
        "สวัสดียามเย็น ผิดพลาดคือมนุษย์ การเขียนไว้คือการฟื้นตัว",
      ],
    },
    weekend: [
      "ไม่มีกำหนดการ นั่นแหละอากาศที่ดีที่สุดสำหรับการเขียน",
      "วันหยุดแล้ว เดินเล่นสักหน่อย บนหน้ากระดาษก็นับ",
      "สุดสัปดาห์นี้คิดอะไรอยู่",
    ],
  },
  zh: {
    pool: {
      night: [
        "还没睡。夜里的想法最诚实——抓住几个。",
        "屋子静了。把那件事说出来吧。",
        "还没睡。好句子也常常熬夜。",
      ],
      morning: [
        "早上好。趁世界还没来得及修改,先记下最初的念头。",
        "早上好。哪些想法熬过了昨夜?",
        "早上好。纸页是新的——据说你也是。",
        "人非圣贤。今天打算在哪儿犯错?",
      ],
      afternoon: [
        "下午好。那个反复琢磨的念头,放到这里来。",
        "下午好。半天过去了,写下它意味着什么。",
        "人非圣贤。到目前为止错了些什么?",
        "下午好。在想什么?",
      ],
      evening: [
        "晚上好。趁今天还没凝固,把它拆开看看。",
        "晚上好。有什么值得比今天活得更久?",
        "晚上好。犯错是人之常情,写下来就是恢复。",
      ],
    },
    weekend: [
      "没有安排。这正是写作最好的天气。",
      "周末了。随便走走——写在纸上也算数。",
      "这个周末在想什么?",
    ],
  },
  zht: {
    pool: {
      night: [
        "還沒睡。夜裡的想法最誠實——抓住幾個。",
        "屋子靜了。把那件事說出來吧。",
        "還沒睡。好句子也常常熬夜。",
      ],
      morning: [
        "早安。趁世界還來不及修改,先記下最初的念頭。",
        "早安。哪些想法熬過了昨夜?",
        "早安。紙頁是新的——據說你也是。",
        "人非聖賢。今天打算在哪裡犯錯?",
      ],
      afternoon: [
        "午安。那個反覆琢磨的念頭,放到這裡來。",
        "午安。半天過去了,寫下它意味著什麼。",
        "人非聖賢。到目前為止錯了些什麼?",
        "午安。在想什麼?",
      ],
      evening: [
        "晚安前的時光。趁今天還沒凝固,把它拆開看看。",
        "晚上好。有什麼值得比今天活得更久?",
        "犯錯是人之常情,寫下來就是復原。",
      ],
    },
    weekend: [
      "沒有安排。這正是寫作最好的天氣。",
      "週末了。隨意走走——寫在紙上也算數。",
      "這個週末在想什麼?",
    ],
  },
};
function bucketOf(hour: number): Bucket {
  if (hour < 5) return "night";
  if (hour < 11) return "morning";
  if (hour < 17) return "afternoon";
  if (hour < 22) return "evening";
  return "night";
}
export function greetingFor(now: Date, lang: Lang = "en"): string {
  const { pool, weekend } = POOLS[lang] ?? POOLS.en;
  const bucket = bucketOf(now.getHours());
  const lines = pool[bucket];
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  const seed = now.getFullYear() * 373 + dayOfYear;
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;
  if (isWeekend && seed % 2 === 0) return weekend[seed % weekend.length]!;
  return lines[seed % lines.length]!;
}
