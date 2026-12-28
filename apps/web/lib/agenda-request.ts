import { openingQuestion, revisedDuration } from "./agenda-openings";
import { priorView, refinement } from "./agenda-followup";
import {
  calendarDetail,
  requestedWeekday,
  weekdayPattern,
  type CalendarDetail,
  type Weekday,
} from "./agenda-time";
export type AgendaView =
  | "overview"
  | "tasks"
  | "events"
  | "next"
  | "nextEvent"
  | "nextDeadline"
  | "overdue"
  | "later"
  | "finished"
  | "open"
  | "undated"
  | "priorities"
  | "status";
export type AgendaPeriod =
  | "today"
  | "tomorrow"
  | "yesterday"
  | "week"
  | "twoDays"
  | "upcoming"
  | "afterTomorrow"
  | "nextWeek"
  | "weekday";
export type AgendaPart = "morning" | "afternoon" | "evening";
export type AgendaQuery = {
  view: AgendaView;
  period: AgendaPeriod;
  brief: boolean;
  subject?: string;
  part?: AgendaPart;
  count?: boolean;
  remaining?: boolean;
  throughToday?: boolean;
  detail?: CalendarDetail;
  weekday?: Weekday;
  priorityLimit?: number;
};
export interface AgendaRequest {
  text: string;
  recap?: boolean;
  view?: AgendaView;
  period?: AgendaPeriod;
  brief?: boolean;
  part?: AgendaPart;
  count?: boolean;
  remaining?: boolean;
  throughToday?: boolean;
  detail?: CalendarDetail;
  weekday?: Weekday;
  priorityLimit?: number;
  previous?: AgendaView;
  subject?: string;
}
const day =
  /\b(?:today|tonight|this day|(?:my|this) morning|(?:my|this) afternoon|(?:my|this) evening)\b|今日|本日|きょう|วันนี้|คืนนี้|今天|今日/u;
const tomorrow = /\btomorrow\b|明日|あした|พรุ่งนี้|明天/u;
const yesterday = /\byesterday\b|昨日|きのう|เมื่อวาน|昨天/u;
const week = /\bthis week\b|今週|สัปดาห์นี้|อาทิตย์นี้|本周|这周|這週|本週/u;
const tasks =
  /\b(?:to[ -]?dos?|tasks?|chores?|deadlines?|due|deliverables?|assignments?)\b|タスク|やること|やるべきこと|すべきこと|期限|締め切り|締切|งาน|กำหนดส่ง|ต้องทำ|任务|任務|待办|待辦|截止/u;
const events =
  /\b(?:appointments?|meetings?|calls?|calendar|events?|bookings?|scheduled|schedule)\b|会議|予定|ミーティング|カレンダー|ประชุม|นัด|ปฏิทิน|ตาราง|会议|會議|日程|行程|日历|日曆|行事曆|活动|活動|安排/u;
const next =
  /\b(?:next|first|prioriti[sz]e|priority|priorities|focus|right now|upcoming)\b|次に|次の|優先|ก่อน|ถัดไป|ต่อไป|接下来|接下來|下一|优先/u;
const pending =
  /\b(?:unfinished|open|pending|outstanding|remaining|left|to[ -]?do list|backlog)\b|未完了|ยังไม่เสร็จ|ที่เหลือ|未完成/u;
const planPhrases = [
  /\b(?:what (?:am i|are we) (?:doing|working on|up to)|what(?:'s|s| is)? (?:still |there )?left|anything (?:i|we) (?:forgot|missed) to do)\b/u,
  /\b(?:on (?:my|our|the) (?:plate|radar|list|agenda|docket)|agenda|day look|day ahead|my day|my week|my priorities|(?:my|our) plans)\b/u,
  /\b(?:plan (?:for )?(?:today|tomorrow|my day)|morning brief(?:ing)?|daily (?:brief|briefing|rundown|summary)|anything (?:urgent|important)|needs? (?:my |our )?attention)\b/u,
  /\bwhat (?:i|we)(?:'ve| have) got (?:going on|lined up|coming up|planned)\b/u,
  /\bwhat (?:do (?:i|we) have|have (?:i|we) got)(?= (?:today|tomorrow|this week|on|planned|scheduled|due|coming up|to do|lined up|left)\b|$)/u,
  /\bwhat(?:'s|s| is)? (?:going on|happening|on (?:for )?(?:today|tomorrow|this week)|up|left|to do)\b/u,
  /\b(?:(?:how (?:does|is)|what(?:'s| is)?) (?:today|tomorrow)(?:'s)? (?:looking|look|like)|what (?:today|tomorrow) holds)\b/u,
  /\bwhat (?:should|must|can|do|could) (?:i|we) (?:need to |be )?(?:do|doing|finish|complete|tackle|start|get started|prioriti[sz]e|work on|focus on|get done)\b/u,
  /\b(?:what am i supposed to (?:be doing|do)|where (?:do|should|can) i (?:start|begin))\b/u,
  /対応が必要|何をすれば|何がある|何する|何をやる|何があり|ทำอะไร|มีอะไร|ต้องทำ|เริ่มจาก|有什[么麼]|做什[么麼]|要做|有哪些/u,
];
const later =
  /\b(?:what|which|anything).*\b(?:can wait|put off|defer|postpone|can (?:i|we) (?:skip|delay)|later)\b|後回し|รอได้|เลื่อนได้|可以等|可以推迟|可以推遲/u;
const overdue =
  /\b(?:overdue|past due|late|behind on|missed deadlines?|deadlines? (?:have|did) (?:i|we) miss|behind(?: on)? my tasks)\b|期限切れ|期限を過ぎ|期限超過|เกินกำหนด|เลยกำหนด|งานค้าง|ค้างส่ง|逾期|過期|过期/u;
const finished =
  /\b(?:finished|finish|done|completed|complete|accomplished|accomplish|checked off|closed)\b|完了した|終わった|เสร็จแล้ว|ทำเสร็จ|已完成|完成了/u;
const undated =
  /\b(?:undated|unscheduled|without (?:a )?(?:due )?dates?|no (?:due )?dates?|no deadlines?|without (?:a )?deadlines?)\b|期限未設定|ไม่มีกำหนด|无截止|無截止/u;
const outside =
  /\b(?:write|create|draft|send|delete|mark|check off|set|change|rename|move|reschedule|cancel|remind|assign|remove|add|schedule (?:a|an|the)|book (?:a|an|the)|invite|make (?:a|an)|save|edit|remember|repeat|explain|translate|note[s]?|folder|project|email|mail|apple|google|outlook|weather|news|buy|shopping|groceries|pack|wear|bring|cook|birthday|lunch|dinner|eat|food|recipe|calories|readme|last week|next month|this month|weekend)\b|(?:\[\[|\]\]|https?:|attached —|\.md\b)|作成|変更|削除|追加|移動|リマインド|メール|ノート|書いて|เพิ่ม|เขียน|สร้าง|แก้ไข|ยกเลิก|ลบ|เตือน|ส่งอีเมล|โน้ต|修改|创建|新建|建立|删除|刪除|提醒|笔记|筆記|邮件|郵件/u;
export function agendaTitle(value: string) {
  return value
    .normalize("NFKC")
    .replace(/\u0e4d\u0e32/g, "ำ")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/gu, " ")
    .trim();
}
function timingQuestion(
  q: string,
  lastQuestion?: string,
): Pick<AgendaRequest, "view" | "subject"> | null {
  if (
    /(?:\[\[|https?:|(?:^| )(?:(?:and|then) (?:add|set|write|create|move|delete|change)|apple|google|outlook)\b)/u.test(
      q,
    )
  )
    return null;
  const match =
    /^(?:when(?:'s| is)|what (?:time|day|date) is|how long is|(?:when|what time) does) (.+?)(?: (start|begin|finish|end|due|scheduled for))?$/u.exec(
      q,
    );
  if (!match || (q.includes(" does ") && !match[2])) return null;
  const subject = match[1]!.replace(/^(?:the|my|our) /u, "").replace(/^['"“]|['"”]$/gu, "");
  if (/^(?:it|that|this|that meeting|that event|that task)$/u.test(subject)) {
    const previous = lastQuestion && agendaRequest(lastQuestion);
    return previous && previous.subject ? { view: previous.view, subject: previous.subject } : null;
  }
  if (
    subject.length < 2 ||
    /^(?:(?:first|next|last) )?(?:meeting|appointment|call|event|task|calendar|deadline|day|week|birthday|lunch|dinner|today|tomorrow|yesterday|.+ (?:today|tomorrow|yesterday))$|^(?:a|an|there|your|his|her) /u.test(
      subject,
    )
  )
    return null;
  return { view: match[2] === "due" ? "tasks" : match[2] ? "events" : "overview", subject };
}
export function agendaRequest(
  question: string,
  lastQuestion?: string,
  earlierQuestion?: string,
): AgendaRequest | null {
  const text = question.trim();
  if (!text || text.length > 280 || /[\r\n]/u.test(text)) return null;
  const normalized = agendaTitle(text).replace(/[?!.,…。！？]+$/u, "");
  const q = /\b(?:appointments?|meetings?|calls?|events?|anything) after lunch\b/u.test(normalized)
    ? normalized.replace("after lunch", "in the afternoon")
    : normalized;
  if (
    /^(?:(?:please |can you |could you )*(?:summari[sz]e (?:what (?:i|we) wrote|my (?:writing|notes))|what did (?:i|we) write|what have (?:i|we) written) (?:this week|today|yesterday)|今週書いたことをまとめて|สรุปสิ่งที่ฉันเขียนในสัปดาห์นี้|总结我这周写的内容|總結我這週寫的內容)$/u.test(
      q,
    )
  ) {
    return {
      text,
      recap: true,
      period: week.test(q) ? "week" : yesterday.test(q) ? "yesterday" : "today",
    };
  }
  if (
    /\b(?:here|(?:this|the current) (?:view|page|board|space|document|file|screen|task|event|meeting)|these (?:tasks|events|meetings)|(?:what|where) .+ (?:if|unless|when) )\b/u.test(
      q,
    )
  )
    return null;
  if (
    /^(?:(?:(?:can|could|would) you|please)[, ]+)*(?:put |schedule (?!(?:for |today|tomorrow|this week|next week))|plan (?:a |an |the ))/u.test(
      q,
    )
  )
    return null;
  const state =
    /^(?:(?:did i (?:already )?(?:finish|complete|check off)|do i still (?:have|need) to) (.+)|is (.+?) (?:already |still |marked )?(?:done|finished|complete|open))$/u.exec(
      q,
    );
  if (
    state &&
    !/\b(?:and|or|then|if|anything|something|everything|with|yet|overdue|today|tomorrow|yesterday|this week)\b/u.test(
      q,
    )
  ) {
    const subject = (state[1] ?? state[2]!)
      .replace(/^(?:(?:my|the) )?task (?:called )?/u, "")
      .replace(/^["“']|["”']$/gu, "");
    if (
      subject.length > 2 &&
      !/^(?:my |the )?(?:it|this|that|task|tasks|work|open tasks|project|buy|go|shop)$/u.test(subject)
    )
      return { text, view: "status", subject };
  }
  const alternate =
    lastQuestion &&
    /^(?:(?:and|or|how about|what about|instead|then|ok|okay)[, ]+)*(?:(?:at )?(noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?: (?:on )?(?:today|tomorrow|(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)))?|(?:today|tomorrow|(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)))(?: instead)?$/u.exec(
      q,
    );
  const minutes = lastQuestion && revisedDuration(q);
  if ((alternate || minutes) && lastQuestion) {
    const prior = agendaRequest(lastQuestion, earlierQuestion);
    if (prior?.detail?.kind === "openings" && minutes) {
      return {
        text,
        view: "events",
        period: prior.period,
        weekday: prior.weekday,
        part: prior.part,
        detail: { ...prior.detail, fit: minutes },
        previous: "events",
      };
    }
    if (
      alternate &&
      (prior?.detail?.kind === "at" ||
        prior?.detail?.kind === "clarify" ||
        (prior?.detail?.kind === "openings" && alternate[1]))
    ) {
      const priorDuration =
        prior.detail.kind === "at"
          ? (prior.detail.fit ?? prior.detail.duration)
          : prior.detail.kind === "openings"
            ? prior.detail.fit
            : 0;
      const nextSlot = alternate[1]
        ? calendarDetail(
            "am i free at " +
              alternate[1] +
              (priorDuration ? " for " + priorDuration + " minutes" : ""),
          )
        : prior.detail;
      const weekday = requestedWeekday(q);
      const period = weekday
        ? "weekday"
        : tomorrow.test(q)
          ? "tomorrow"
          : day.test(q)
            ? "today"
            : undefined;
      return {
        text,
        view: "events",
        detail: nextSlot,
        period: period ?? prior.period,
        weekday: period ? weekday : prior.weekday,
        previous: "events",
      };
    }
  }
  const detail = openingQuestion(q) ?? calendarDetail(q);
  const timing = !detail && timingQuestion(q, lastQuestion);
  if (timing) return { text, ...timing };
  if (
    outside.test(q) ||
    (!detail && /\d{1,4}[-/:]\d/u.test(q)) ||
    /\b(?:how (?:do|can) (?:i|we) (?:use|make)|what (?:is|does) (?:a|an|the word)|where is|who (?:is|was)|why)\b/u.test(
      q,
    )
  )
    return null;
  const weekday = requestedWeekday(q);
  const afterTomorrow = /\bday after tomorrow\b|明後日|มะรืน|后天|後天/u.test(q);
  const nextWeek = /\bnext week\b|来週|สัปดาห์หน้า|下周|下週/u.test(q);
  const beforeTomorrow = /\bbefore tomorrow\b/u.test(q);
  if (beforeTomorrow && !/\bbefore tomorrow(?: please)?$/u.test(q)) return null;
  const throughToday =
    beforeTomorrow ||
    /\bby (?:the end of today|today|tonight|the end of the day|end of day)\b/u.test(q);
  const byTomorrow = /\bby (?:the end of )?tomorrow\b/u.test(q);
  if (
    weekday &&
    (weekdayPattern.test(q.replace(weekdayPattern, "")) ||
      day.test(q) ||
      tomorrow.test(q) ||
      yesterday.test(q))
  )
    return null;
  const period = throughToday
    ? "today"
    : weekday
      ? "weekday"
      : afterTomorrow
        ? "afterTomorrow"
        : nextWeek
          ? "nextWeek"
          : byTomorrow || (tomorrow.test(q) && day.test(q))
            ? "twoDays"
            : tomorrow.test(q)
              ? "tomorrow"
              : yesterday.test(q)
                ? "yesterday"
                : week.test(q)
                  ? "week"
                  : day.test(q)
                    ? "today"
                    : undefined;
  const part = throughToday
    ? undefined
    : /\bmorning\b(?! (?:brief|briefing|summary|rundown))|午前|(?:ช่วง|ตอน)เช้า|พรุ่งนี้เช้า|上午/u.test(
          q,
        ) && !/^(?:(?:hey |hi |hello )?(?:good )?morning[,! ]+)|\bgood morning\b/u.test(q)
      ? "morning"
      : /\bafternoon\b|午後|(?:ช่วง|ตอน)บ่าย|พรุ่งนี้บ่าย|下午/u.test(q)
        ? "afternoon"
        : /\b(?:evening|tonight)\b|今晩|の夜|(?:ช่วง|ตอน)เย็น|พรุ่งนี้เย็น|คืนนี้|今晚|晚上/u.test(q)
          ? "evening"
          : undefined;
  if (detail) {
    if (
      (detail.kind === "at" || detail.kind === "clarify") &&
      (period === "twoDays" || period === "week" || period === "nextWeek")
    )
      return null;
    const view = detail.kind === "until" ? "nextEvent" : "events";
    return { text, view, detail, period, weekday, part };
  }
  const head = q.replace(weekdayPattern, "").replace(/\bnext week\b/u, "");
  const asksNext = next.test(head);
  const planning =
    planPhrases.some((pattern) => pattern.test(q)) ||
    /^(?:what does (?:my |this |tomorrow )?(?:morning|afternoon|evening) look like|how does (?:my |this |tomorrow )?(?:morning|afternoon|evening) look)$/u.test(
      q,
    ) ||
    (!!period &&
      /\b(?:overview|day plan|itinerary|rundown|briefing|lineup|my workload|my commitments|my availability|am i (?:free|available|busy)|what am i forgetting)\b/u.test(
        q,
      ));
  if (
    /\b(?:help me (?:prepare|practice)|prepare for|say (?:at|in|during)|do to|how to|directions to|tell me about|agenda for (?:the|my) (?:call|meeting)|about (?:this|the) (?:call|meeting)|can (?:i|we) (?:get|find|book) (?:a|an))\b/u.test(
      q,
    )
  )
    return null;
  if (
    /\b(?:what (?:do (?:i|we) have|have (?:i|we) got) (?:on|for) (?!today|tomorrow|this week|my (?:calendar|plate|schedule|agenda)|(?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|next week|the day after tomorrow)|what (?:can|should|do) (?:i|we) do (?:about|with|for)\b)/u.test(
      q,
    )
  )
    return null;
  const obligation =
    /\b(?:what(?: else)? (?:do (?:i|we)|(?:must|should|can) (?:i|we))|(?:any|some)thing (?:else )?(?:i|we)) (?:still )?(?:(?:have|need|ought) to |must |should )?(?:get done|take care of|do)(?= (?:today|tomorrow|this|tonight|by|before|on|first|next|now|for today|for tomorrow)\b|$)/u.test(
      q,
    );
  const task =
      tasks.test(q) ||
      obligation ||
      (byTomorrow && !events.test(q)) ||
      /\banything (?:i|we) (?:forgot|missed) to do\b/u.test(q),
    event = events.test(q);
  const top =
    /\b(?:top|next) (one|two|three|four|five|[1-9]|10) (?:priorities|tasks|things|items)\b/u.exec(
      q,
    )?.[1];
  const priorityLimit = top
    ? Number(top) || ["", "one", "two", "three", "four", "five"].indexOf(top)
    : /\b(?:most urgent|urgent tasks|highest priority|top priorities|high priority tasks|most important tasks)\b/u.test(
          q,
        )
      ? 3
      : undefined;
  const brief = /\b(?:short|quick|brief|briefly|tldr|tl;dr|top three)\b|短く|สั้น|简短|簡短/u.test(q)
    ? true
    : /\b(?:all|everything|full|whole)\b/u.test(q)
      ? false
      : undefined;
  const change = refinement(q);
  const prior = change && lastQuestion ? agendaRequest(lastQuestion, earlierQuestion) : null;
  const previous = prior?.view && !prior.subject && !prior.recap ? prior : null;
  const previousView = previous && priorView(previous, change === "date");
  if (throughToday && !task && !event && !planning) return null;
  const view = ((): AgendaView | undefined => {
    if (priorityLimit && !event) return "priorities";
    if (/\b(?:anything (?:i|we) (?:forgot|missed) to do|what am i forgetting)\b/u.test(q))
      return "overdue";
    if (later.test(q) && !event && !period) return "later";
    if (undated.test(q) && !event) return "undated";
    if (overdue.test(q) && !event && !/\b(?:and|also|plus)\b/u.test(q)) return "overdue";
    if (/\b(?:what|which .+) did (?:i|we) get done\b/u.test(q)) return "finished";
    if (
      finished.test(q) &&
      !pending.test(q) &&
      !/\b(?:to|must|should|can|need to)(?: i| we)? (?:finish|complete|get done)\b|\bget done\b/u.test(
        q,
      ) &&
      (task || period || /\b(?:did|have|already)\b/u.test(q))
    )
      return "finished";
    if (/\b(?:next deadline|next due|due next|due first|first deadline)\b/u.test(q))
      return "nextDeadline";
    if (asksNext && event && !task) return "nextEvent";
    if (
      /\b(?:where (?:should|do|can) (?:i|we) (?:start|begin)|what can i get started on|my priorities)\b/u.test(
        q,
      )
    )
      return "next";
    if (
      asksNext &&
      (task ||
        planning ||
        /\b(?:what(?:'s|s| is)?|up|my|do) next\b|次に|ทำอะไรต่อ|接下来|接下來/u.test(q))
    )
      return "next";
    if ((event && task) || /\bplan my day\b/u.test(q)) return "overview";
    if (task)
      return !period && (pending.test(q) || /\ball (?:my |our )?tasks\b/u.test(q)) ? "open" : "tasks";
    if (event) return "events";
    if (previousView && (change === "date" || change === "length")) return previousView;
    if (planning || period === "twoDays" || (period && change === "date")) return "overview";
  })();
  if (
    !view &&
    !(
      period &&
      /(?:\b(?:busy|rundown|workload|brief|lineup|plans|priorities|got|lined up|happening|anything|horizon)\b|忙し|ยุ่ง|忙)/u.test(
        q,
      )
    )
  )
    return null;
  if (
    !previous &&
    !priorityLimit &&
    !period &&
    !part &&
    !obligation &&
    !planning &&
    view !== "overdue" &&
    !later.test(q) &&
    !overdue.test(q) &&
    !undated.test(q) &&
    !asksNext &&
    !pending.test(q) &&
    !/^(?:(?:can|could|would|you|show|list|my|me|all|any|which|what|the|are|is|do|i|have|please) )*(?:tasks?|events?|meetings?|calendar|agenda|appointments?|to[ -]?dos?|schedule)(?: please)?$|^(?:タスク|予定|งาน|นัด|待办|待辦|行程)$/u.test(
      q,
    )
  )
    return null;
  if (
    /^(?:finish|complete|close|postpone|delay|prioriti[sz]e (?:the|this)|done with)\b|\b(?:meeting|call|appointment|tasks?|events?) (?:with(?! no (?:due )?(?:dates?|deadlines?)\b)|named|called|about|for (?!today|tomorrow|this week|yesterday))\b/u.test(
      q,
    )
  )
    return null;
  const remaining = /\b(?:rest of (?:today|my day)|remaining|left today|left to do)\b/u.test(q);
  const count = /\bhow many\b|いくつ|何件|กี่งาน|กี่นัด|多少|几个|幾個/u.test(q);
  const keep = previous && change !== "category" ? previous : undefined;
  const filter = keep?.detail;
  const inherited =
    filter?.kind === "openings"
      ? part
        ? { kind: filter.kind, fit: filter.fit }
        : filter
      : filter?.kind === "title" ||
          filter?.kind === "conflicts" ||
          filter?.kind === "until" ||
          (filter?.kind === "at" && !part && period !== "week" && period !== "nextWeek")
        ? filter
        : undefined;
  return {
    text,
    view,
    period: period ?? previous?.period,
    part: part ?? previous?.part,
    count: count || !!keep?.count,
    remaining: remaining || (!!keep?.remaining && !period),
    throughToday: throughToday && view === "tasks",
    weekday: period ? weekday : previous?.weekday,
    priorityLimit: priorityLimit ?? keep?.priorityLimit,
    detail: inherited,
    brief: change === "length" ? q.includes("shorter") : (brief ?? keep?.brief),
    previous: previousView ?? undefined,
  };
}
export function resolveAgenda(request: AgendaRequest): AgendaQuery | null {
  const view = request.view ?? (request.period ? "overview" : undefined);
  if (!view) return null;
  const period =
    request.period ??
    ((view === "nextEvent" || view === "nextDeadline" || view === "priorities") && !request.subject
      ? "upcoming"
      : "today");
  return {
    view,
    period,
    brief: request.brief ?? false,
    subject: request.subject,
    part: request.part,
    count: request.count,
    remaining: request.remaining,
    throughToday: request.throughToday,
    weekday: request.weekday,
    detail: request.detail,
    priorityLimit: request.priorityLimit,
  };
}
