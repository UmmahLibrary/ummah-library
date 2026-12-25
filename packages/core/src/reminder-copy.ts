/**
 * The wording of every OS reminder, in each interface language (ADR 0040).
 * It lives here because the reminder orchestration that schedules them is shared
 * by web and mobile; apps only say which language to use. English reuses the
 * labels the rest of `core` already carries. The other languages are a first
 * pass awaiting native review.
 */
import type { AdhkarReminderOccasion } from "./adhkar";
import { fmtMessage, formatUiNumber } from "./i18n-format";
import type { IslamicEvent } from "./islamic-events";
import { PRAYER_LABELS, type PrayerName } from "./prayer";
import type { PlanTemplate, PlanUnit } from "./reading-plans";
import type { SunnahFastKind } from "./sunnah-fasting";

export type ReminderLocale = "en" | "ar" | "ur" | "bn" | "id" | "tr";

/** Narrow a stored locale code; anything unknown reads as English. */
export function reminderLocale(code: string | undefined): ReminderLocale {
  return code === "ar" || code === "ur" || code === "bn" || code === "id" || code === "tr"
    ? code
    : "en";
}

export interface ReminderText {
  title: string;
  body: string;
}

type TextKey =
  | "adhkarMorning"
  | "adhkarEvening"
  | "adhkarBody"
  | "prayerTitle"
  | "prayerBody"
  | "fastTitle"
  | "fastBody"
  | "eventTitle"
  | "eventBody"
  | "planDoneTitle"
  | "planDoneBody"
  | "planBehindTitle"
  | "planBehindBody"
  | "planTodayTitle"
  | "planTodayBody";

const TEXT: Record<ReminderLocale, Record<TextKey, string>> = {
  en: {
    adhkarMorning: "Time for morning adhkar 🌅",
    adhkarEvening: "Time for evening adhkar 🌆",
    adhkarBody: "Tap to open your remembrances on Ummah Library.",
    prayerTitle: "{prayer} — time to pray",
    prayerBody: "It’s time for prayer. Tap to open Ummah Library.",
    fastTitle: "Sunnah fast tomorrow — {name} 🌙",
    fastBody: "Make your intention tonight and plan suhoor. Tap to open Ummah Library.",
    eventTitle: "Tomorrow: {name}",
    eventBody: "An Islamic observance is tomorrow. Tap to open Ummah Library.",
    planDoneTitle: "{name} — today’s portion done ✓",
    planDoneBody: "You’re on track. Keep the streak alive tomorrow, insha’Allah.",
    planBehindTitle: "{name} — pick up where you left off",
    planBehindBody: "About {amount} to be back on track. No rush — a little today goes a long way.",
    planTodayTitle: "Today’s reading — {name}",
    planTodayBody: "{amount} today. Open the Book when you’re ready.",
  },
  ar: {
    adhkarMorning: "حان وقت أذكار الصباح 🌅",
    adhkarEvening: "حان وقت أذكار المساء 🌆",
    adhkarBody: "اضغط لفتح أذكارك في مكتبة الأمة.",
    prayerTitle: "{prayer} — حان وقت الصلاة",
    prayerBody: "حان وقت الصلاة. اضغط لفتح مكتبة الأمة.",
    fastTitle: "صيام تطوع غدًا — {name} 🌙",
    fastBody: "انوِ الليلة واستعد للسحور. اضغط لفتح مكتبة الأمة.",
    eventTitle: "غدًا: {name}",
    eventBody: "غدًا مناسبة إسلامية. اضغط لفتح مكتبة الأمة.",
    planDoneTitle: "{name} — اكتمل ورد اليوم ✓",
    planDoneBody: "أنت على المسار. واصل تتابعك غدًا إن شاء الله.",
    planBehindTitle: "{name} — تابع من حيث توقفت",
    planBehindBody: "يلزمك نحو ({amount}) للعودة إلى المسار. على مهلك، فالقليل اليوم ينفع كثيرًا.",
    planTodayTitle: "ورد اليوم — {name}",
    planTodayBody: "ورد اليوم ({amount}). افتح المصحف متى شئت.",
  },
  ur: {
    adhkarMorning: "صبح کے اذکار کا وقت 🌅",
    adhkarEvening: "شام کے اذکار کا وقت 🌆",
    adhkarBody: "Ummah Library میں اپنے اذکار کھولنے کے لیے دبائیں۔",
    prayerTitle: "{prayer} — نماز کا وقت",
    prayerBody: "نماز کا وقت ہو گیا ہے۔ Ummah Library کھولنے کے لیے دبائیں۔",
    fastTitle: "کل سنت روزہ — {name} 🌙",
    fastBody: "آج رات نیت کریں اور سحری کی تیاری کریں۔ Ummah Library کھولنے کے لیے دبائیں۔",
    eventTitle: "کل: {name}",
    eventBody: "کل ایک اسلامی موقع ہے۔ Ummah Library کھولنے کے لیے دبائیں۔",
    planDoneTitle: "{name} — آج کا حصہ مکمل ✓",
    planDoneBody: "آپ ٹھیک رفتار پر ہیں۔ ان شاء اللہ کل بھی تسلسل برقرار رکھیں۔",
    planBehindTitle: "{name} — جہاں چھوڑا تھا وہیں سے شروع کریں",
    planBehindBody: "دوبارہ رفتار پر آنے کے لیے تقریباً {amount}۔ جلدی نہیں — آج تھوڑا بھی بہت ہے۔",
    planTodayTitle: "آج کی تلاوت — {name}",
    planTodayBody: "آج {amount}۔ جب تیار ہوں قرآن کھولیں۔",
  },
  bn: {
    adhkarMorning: "সকালের যিকরের সময় 🌅",
    adhkarEvening: "সন্ধ্যার যিকরের সময় 🌆",
    adhkarBody: "Ummah Library-তে আপনার যিকর খুলতে চাপুন।",
    prayerTitle: "{prayer} — নামাজের সময়",
    prayerBody: "নামাজের সময় হয়েছে। Ummah Library খুলতে চাপুন।",
    fastTitle: "আগামীকাল সুন্নাহ রোজা — {name} 🌙",
    fastBody: "আজ রাতে নিয়ত করুন ও সেহরির প্রস্তুতি নিন। Ummah Library খুলতে চাপুন।",
    eventTitle: "আগামীকাল: {name}",
    eventBody: "আগামীকাল একটি ইসলামি উপলক্ষ। Ummah Library খুলতে চাপুন।",
    planDoneTitle: "{name} — আজকের অংশ সম্পন্ন ✓",
    planDoneBody: "আপনি ঠিক পথে আছেন। ইনশাআল্লাহ কালও ধারা বজায় রাখুন।",
    planBehindTitle: "{name} — যেখানে থেমেছিলেন সেখান থেকে শুরু করুন",
    planBehindBody: "আবার ঠিক পথে ফিরতে প্রায় {amount}। তাড়া নেই — আজ অল্পও অনেক।",
    planTodayTitle: "আজকের পড়া — {name}",
    planTodayBody: "আজ {amount}। প্রস্তুত হলে কুরআন খুলুন।",
  },
  id: {
    adhkarMorning: "Waktunya zikir pagi 🌅",
    adhkarEvening: "Waktunya zikir petang 🌆",
    adhkarBody: "Ketuk untuk membuka zikir Anda di Ummah Library.",
    prayerTitle: "{prayer}: waktunya salat",
    prayerBody: "Sudah masuk waktu salat. Ketuk untuk membuka Ummah Library.",
    fastTitle: "Puasa sunah besok: {name} 🌙",
    fastBody: "Niatkan malam ini dan siapkan sahur. Ketuk untuk membuka Ummah Library.",
    eventTitle: "Besok: {name}",
    eventBody: "Besok ada peringatan Islam. Ketuk untuk membuka Ummah Library.",
    planDoneTitle: "{name}: bagian hari ini selesai ✓",
    planDoneBody: "Anda sesuai jadwal. Pertahankan besok, insyaallah.",
    planBehindTitle: "{name}: lanjutkan dari yang terakhir",
    planBehindBody:
      "Sekitar {amount} lagi untuk kembali sesuai jadwal. Tak perlu terburu-buru, sedikit hari ini sudah berarti.",
    planTodayTitle: "Bacaan hari ini: {name}",
    planTodayBody: "{amount} hari ini. Buka Al-Qur'an saat Anda siap.",
  },
  tr: {
    adhkarMorning: "Sabah zikirlerinin vakti 🌅",
    adhkarEvening: "Akşam zikirlerinin vakti 🌆",
    adhkarBody: "Zikirlerinizi Ummah Library'de açmak için dokunun.",
    prayerTitle: "{prayer}: namaz vakti",
    prayerBody: "Namaz vakti geldi. Ummah Library'yi açmak için dokunun.",
    fastTitle: "Yarın sünnet orucu: {name} 🌙",
    fastBody: "Bu gece niyet edin ve sahuru planlayın. Ummah Library'yi açmak için dokunun.",
    eventTitle: "Yarın: {name}",
    eventBody: "Yarın İslami bir gün var. Ummah Library'yi açmak için dokunun.",
    planDoneTitle: "{name}: bugünün bölümü tamam ✓",
    planDoneBody: "Plana uygunsunuz. İnşallah yarın da sürdürün.",
    planBehindTitle: "{name}: kaldığınız yerden devam edin",
    planBehindBody:
      "Plana dönmek için yaklaşık {amount}. Acele yok; bugün biraz okumak bile çok şey fark ettirir.",
    planTodayTitle: "Bugünün okuması: {name}",
    planTodayBody: "Bugün {amount}. Hazır olduğunuzda Mushaf'ı açın.",
  },
};

const UNITS: Record<ReminderLocale, Record<PlanUnit, string>> = {
  en: {
    juz: "{n} juzʾ",
    hizb: "{n} ḥizb",
    page: "{n} pages",
    surah: "{n} sūrahs",
    ayah: "{n} ayahs",
  },
  ar: {
    juz: "الأجزاء: {n}",
    hizb: "الأحزاب: {n}",
    page: "الصفحات: {n}",
    surah: "السور: {n}",
    ayah: "الآيات: {n}",
  },
  ur: {
    juz: "پارے: {n}",
    hizb: "حزب: {n}",
    page: "صفحات: {n}",
    surah: "سورتیں: {n}",
    ayah: "آیات: {n}",
  },
  bn: {
    juz: "{n} পারা",
    hizb: "{n} হিযব",
    page: "{n} পৃষ্ঠা",
    surah: "{n}টি সূরা",
    ayah: "{n}টি আয়াত",
  },
  id: {
    juz: "{n} juz",
    hizb: "{n} hizb",
    page: "{n} halaman",
    surah: "{n} surah",
    ayah: "{n} ayat",
  },
  tr: {
    juz: "{n} cüz",
    hizb: "{n} hizip",
    page: "{n} sayfa",
    surah: "{n} sure",
    ayah: "{n} ayet",
  },
};

const PRAYERS: Record<ReminderLocale, Record<PrayerName, string>> = {
  en: {
    fajr: "Fajr",
    sunrise: "Sunrise",
    dhuhr: "Dhuhr",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Isha",
  },
  ar: {
    fajr: "الفجر",
    sunrise: "الشروق",
    dhuhr: "الظهر",
    asr: "العصر",
    maghrib: "المغرب",
    isha: "العشاء",
  },
  ur: {
    fajr: "فجر",
    sunrise: "طلوعِ آفتاب",
    dhuhr: "ظہر",
    asr: "عصر",
    maghrib: "مغرب",
    isha: "عشاء",
  },
  bn: {
    fajr: "ফজর",
    sunrise: "সূর্যোদয়",
    dhuhr: "যোহর",
    asr: "আসর",
    maghrib: "মাগরিব",
    isha: "এশা",
  },
  id: {
    fajr: "Subuh",
    sunrise: "Terbit",
    dhuhr: "Zuhur",
    asr: "Asar",
    maghrib: "Magrib",
    isha: "Isya",
  },
  tr: {
    fajr: "Sabah",
    sunrise: "Güneş",
    dhuhr: "Öğle",
    asr: "İkindi",
    maghrib: "Akşam",
    isha: "Yatsı",
  },
};

const EVENTS: Record<ReminderLocale, Record<string, string>> = {
  en: {
    "islamic-new-year": "Islamic New Year",
    tasua: "Tāsūʿāʾ",
    ashura: "ʿĀshūrāʾ",
    mawlid: "Mawlid an-Nabī ﷺ",
    "isra-miraj": "Al-Isrāʾ wal-Miʿrāj",
    "laylat-al-baraah": "Laylat al-Barāʾah",
    "ramadan-begins": "First of Ramaḍān",
    "laylat-al-qadr": "Laylat al-Qadr",
    "eid-al-fitr": "ʿĪd al-Fiṭr",
    "dhul-hijjah-begins": "Dhū al-Ḥijjah begins",
    tarwiyah: "Day of Tarwiyah",
    arafah: "Day of ʿArafah",
    "eid-al-adha": "ʿĪd al-Aḍḥā",
    tashriq: "Days of Tashrīq",
  },
  ar: {
    "islamic-new-year": "رأس السنة الهجرية",
    tasua: "تاسوعاء",
    ashura: "عاشوراء",
    mawlid: "المولد النبوي ﷺ",
    "isra-miraj": "الإسراء والمعراج",
    "laylat-al-baraah": "ليلة البراءة",
    "ramadan-begins": "أول رمضان",
    "laylat-al-qadr": "ليلة القدر",
    "eid-al-fitr": "عيد الفطر",
    "dhul-hijjah-begins": "بداية ذي الحجة",
    tarwiyah: "يوم التروية",
    arafah: "يوم عرفة",
    "eid-al-adha": "عيد الأضحى",
    tashriq: "أيام التشريق",
  },
  ur: {
    "islamic-new-year": "اسلامی نیا سال",
    tasua: "تاسوعاء",
    ashura: "عاشوراء",
    mawlid: "میلاد النبی ﷺ",
    "isra-miraj": "اسراء و معراج",
    "laylat-al-baraah": "شبِ برات",
    "ramadan-begins": "یکم رمضان",
    "laylat-al-qadr": "شبِ قدر",
    "eid-al-fitr": "عید الفطر",
    "dhul-hijjah-begins": "ذوالحجہ کا آغاز",
    tarwiyah: "یومِ ترویہ",
    arafah: "یومِ عرفہ",
    "eid-al-adha": "عید الاضحیٰ",
    tashriq: "ایامِ تشریق",
  },
  bn: {
    "islamic-new-year": "হিজরি নববর্ষ",
    tasua: "তাসুআ",
    ashura: "আশুরা",
    mawlid: "মাওলিদুন নবী ﷺ",
    "isra-miraj": "ইসরা ও মিরাজ",
    "laylat-al-baraah": "শবে বরাত",
    "ramadan-begins": "১ রমজান",
    "laylat-al-qadr": "লাইলাতুল কদর",
    "eid-al-fitr": "ঈদুল ফিতর",
    "dhul-hijjah-begins": "জিলহজ শুরু",
    tarwiyah: "তারবিয়ার দিন",
    arafah: "আরাফার দিন",
    "eid-al-adha": "ঈদুল আজহা",
    tashriq: "আইয়ামে তাশরিক",
  },
  id: {
    "islamic-new-year": "Tahun Baru Islam",
    tasua: "Tasu'a",
    ashura: "Asyura",
    mawlid: "Maulid Nabi ﷺ",
    "isra-miraj": "Isra Mikraj",
    "laylat-al-baraah": "Malam Nisfu Syakban",
    "ramadan-begins": "1 Ramadan",
    "laylat-al-qadr": "Lailatul Qadar",
    "eid-al-fitr": "Idulfitri",
    "dhul-hijjah-begins": "Awal Zulhijah",
    tarwiyah: "Hari Tarwiyah",
    arafah: "Hari Arafah",
    "eid-al-adha": "Iduladha",
    tashriq: "Hari Tasyrik",
  },
  tr: {
    "islamic-new-year": "Hicri Yılbaşı",
    tasua: "Tasua",
    ashura: "Aşure",
    mawlid: "Mevlid Kandili ﷺ",
    "isra-miraj": "İsra ve Miraç",
    "laylat-al-baraah": "Berat Kandili",
    "ramadan-begins": "Ramazan'ın ilk günü",
    "laylat-al-qadr": "Kadir Gecesi",
    "eid-al-fitr": "Ramazan Bayramı",
    "dhul-hijjah-begins": "Zilhicce başlıyor",
    tarwiyah: "Terviye günü",
    arafah: "Arefe günü",
    "eid-al-adha": "Kurban Bayramı",
    tashriq: "Teşrik günleri",
  },
};

const FASTS: Record<ReminderLocale, Record<string, string>> = {
  en: {
    "white-day": "White Day (Ayyām al-Bīḍ)",
    monday: "Monday fast",
    thursday: "Thursday fast",
  },
  ar: {
    "white-day": "يوم أبيض (أيام البيض)",
    monday: "صيام الاثنين",
    thursday: "صيام الخميس",
  },
  ur: {
    "white-day": "ایامِ بیض",
    monday: "پیر کا روزہ",
    thursday: "جمعرات کا روزہ",
  },
  bn: {
    "white-day": "আইয়ামে বীয",
    monday: "সোমবারের রোজা",
    thursday: "বৃহস্পতিবারের রোজা",
  },
  id: {
    "white-day": "Hari putih (Ayyamul Bidh)",
    monday: "Puasa Senin",
    thursday: "Puasa Kamis",
  },
  tr: {
    "white-day": "Eyyâm-ı bîd",
    monday: "Pazartesi orucu",
    thursday: "Perşembe orucu",
  },
};

const PLANS: Record<ReminderLocale, Record<string, string>> = {
  en: {
    "ramadan-khatm": "Ramaḍān Khatm",
    "juz-sprint": "30-Day Juzʾ Sprint",
    "quran-60": "Quran in 60 Days",
    "quran-year": "Quran in a Year",
    "juz-amma": "A Sūrah a Day",
    jewels: "Jewels of the Quran",
  },
  ar: {
    "ramadan-khatm": "ختمة رمضان",
    "juz-sprint": "ختمة الثلاثين يومًا",
    "quran-60": "القرآن في 60 يومًا",
    "quran-year": "القرآن في سنة",
    "juz-amma": "سورة كل يوم",
    jewels: "درر من القرآن",
  },
  ur: {
    "ramadan-khatm": "رمضان ختم",
    "juz-sprint": "30 روزہ ختم",
    "quran-60": "60 دن میں قرآن",
    "quran-year": "ایک سال میں قرآن",
    "juz-amma": "روزانہ ایک سورت",
    jewels: "قرآن کے جواہر",
  },
  bn: {
    "ramadan-khatm": "রমজান খতম",
    "juz-sprint": "৩০ দিনের পারা পরিকল্পনা",
    "quran-60": "৬০ দিনে কুরআন",
    "quran-year": "এক বছরে কুরআন",
    "juz-amma": "দিনে একটি সূরা",
    jewels: "কুরআনের রত্ন",
  },
  id: {
    "ramadan-khatm": "Khatam Ramadan",
    "juz-sprint": "Khatam 30 Hari",
    "quran-60": "Al-Qur'an dalam 60 Hari",
    "quran-year": "Al-Qur'an dalam Setahun",
    "juz-amma": "Satu Surah Sehari",
    jewels: "Permata Al-Qur'an",
  },
  tr: {
    "ramadan-khatm": "Ramazan Hatmi",
    "juz-sprint": "30 Günlük Cüz Planı",
    "quran-60": "60 Günde Kur'an",
    "quran-year": "Bir Yılda Kur'an",
    "juz-amma": "Günde Bir Sure",
    jewels: "Kur'an'ın İncileri",
  },
};

const text = (locale: ReminderLocale, key: TextKey, vars: Record<string, string> = {}) =>
  fmtMessage(TEXT[locale][key], vars);

export function adhkarReminderText(
  occasion: AdhkarReminderOccasion,
  locale: ReminderLocale = "en",
): ReminderText {
  return {
    title: text(locale, occasion === "morning" ? "adhkarMorning" : "adhkarEvening"),
    body: text(locale, "adhkarBody"),
  };
}

export function prayerReminderText(
  prayer: PrayerName,
  locale: ReminderLocale = "en",
): ReminderText {
  const name = locale === "en" ? PRAYER_LABELS[prayer] : PRAYERS[locale][prayer];
  return {
    title: text(locale, "prayerTitle", { prayer: name }),
    body: text(locale, "prayerBody"),
  };
}

export function sunnahFastReminderText(
  fast: { kind: SunnahFastKind; name: string },
  locale: ReminderLocale = "en",
): ReminderText {
  const name = locale === "en" ? fast.name : (FASTS[locale][fast.kind] ?? fast.name);
  return { title: text(locale, "fastTitle", { name }), body: text(locale, "fastBody") };
}

export function islamicEventReminderText(
  event: IslamicEvent,
  locale: ReminderLocale = "en",
): ReminderText {
  const name = locale === "en" ? event.name : (EVENTS[locale][event.id] ?? event.name);
  return { title: text(locale, "eventTitle", { name }), body: text(locale, "eventBody") };
}

/** Where a reader stands with today's portion — what the plan reminder reports. */
export type PlanReminderState =
  | { kind: "done" }
  | { kind: "behind" | "today"; unit: PlanUnit; count: number };

export function planReminderText(
  template: PlanTemplate,
  state: PlanReminderState,
  locale: ReminderLocale = "en",
): ReminderText {
  // A reader's own plan keeps the name they gave it.
  const name = locale === "en" ? template.name : (PLANS[locale][template.id] ?? template.name);
  if (state.kind === "done") {
    return { title: text(locale, "planDoneTitle", { name }), body: text(locale, "planDoneBody") };
  }
  // English alone needs the singular; the other wordings read the same at any count.
  const words = UNITS[locale][state.unit];
  const amount = fmtMessage(
    locale === "en" && state.count === 1 ? words.replace(/s$/, "") : words,
    { n: locale === "en" ? String(state.count) : formatUiNumber(state.count, locale) },
  );
  return state.kind === "behind"
    ? {
        title: text(locale, "planBehindTitle", { name }),
        body: text(locale, "planBehindBody", { amount }),
      }
    : {
        title: text(locale, "planTodayTitle", { name }),
        body: text(locale, "planTodayBody", { amount }),
      };
}
