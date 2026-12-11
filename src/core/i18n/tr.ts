export const tr = {
  welcome:
    "Merhaba! En yakın hızlı (DC) şarj istasyonlarını bulurum.\n\n" +
    "📍 Aşağıdaki <b>Konumu gönder</b> düğmesine dokunun ya da bir yer adı yazın (ör. <i>Kadıköy</i>, <i>Bolu</i>).",
  sendLocation: "📍 Konumu gönder",
  nearHeader: (radius: number) => `⚡ <b>En yakın şarj istasyonları</b> (${radius} km içinde)`,
  textHeader: (q: string) => `🔎 <b>${q}</b> için şarj istasyonları`,
  map: "Harita",
  details: "Detay",
  more: "Daha fazla ›",
  widened: (from: number, to: number) =>
    `ℹ️ ${from} km içinde istasyon yok; ${to} km içindekileri gösteriyorum.`,
  noneNear: (radius: number) => `😕 ${radius} km içinde istasyon bulunamadı.`,
  noneText: (q: string) => `😕 <b>${q}</b> için istasyon bulunamadı.`,
  sockets: "Soketler",
  notFound: "😕 Bu istasyon bulunamadı; kaldırılmış olabilir.",
  unavailable: "🛠 Servis geçici olarak kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
  quotaReached: "📉 Bu botun bu ayki kullanım sınırı doldu. Lütfen ay başında tekrar deneyin.",
  busy: "⏳ Servis şu an yoğun; biraz sonra tekrar deneyin.",
  tooMany: "🐢 Çok fazla istek gönderdiniz. Bir dakika sonra tekrar deneyin.",
  tooManyToday: "🐢 Bugünkü arama sınırınıza ulaştınız. Yarın tekrar deneyin.",
  help:
    "<b>Nasıl kullanılır</b>\n" +
    "📍 <b>Konumu gönder</b> düğmesine dokunun: en yakın 3 hızlı (DC) şarj istasyonunu gösteririm.\n" +
    "🔎 Ya da bir yer, istasyon veya ağ adı yazın (en az 3 karakter).\n" +
    "Sonuçların altındaki düğmelerle yarıçapı, AC/DC'yi ve soket tipini değiştirin.\n\n" +
    "<b>Komutlar</b>\n/start · başla\n/lang · dil seç (Türkçe / English)\n/privacy · gizlilik\n/help · bu mesaj\n\n" +
    'Veri: <a href="https://yonga.io/?utm_source=telegram&utm_medium=bot&utm_campaign=yonga-io-chat-bot">Yonga.io</a> (kaynak: EPDK). ' +
    'Açık kaynak: <a href="https://github.com/Yonga-io/yonga-io-chat-bot">GitHub</a>',
  privacy:
    "<b>Gizlilik</b>\n" +
    "Konumunuzu yalnızca yanıt vermek için kullanırız ve saklamayız. Konum, sorgu sırasında yaklaşık 100 metreye yuvarlanır.\n" +
    "Sakladığımız tek kişisel tercih dil seçiminizdir. Hız sınırı için sohbet kimliğinize bağlı sayaçlar en fazla iki gün tutulur. Yazdığınız arama metni, sonuç düğmeleri çalışsın diye kimliğinizle ilişkilendirilmeden bir gün saklanır.\n" +
    "Aramalar istasyon verisi için Yonga.io API'sine gönderilir; sohbet kimliğiniz gönderilmez.",
  chooseLang: "Dil seçin / Choose a language:",
  langChanged: "✅ Dil: Türkçe",
  tooShort: "🔎 Lütfen en az 3 karakter yazın (ör. <i>Kadıköy</i>).",
  hint: "📍 <b>Konumu gönder</b> düğmesine dokunun ya da bir yer adı yazın (ör. <i>Bolu</i>). Komutlar için /help.",
  tryFilters: "Filtreleri gevşetmeyi deneyin.",
  allSockets: "Tümü",
  anyConnector: "Hepsi",
  dataSource: (yonga: string) => `Veri: ${yonga} (kaynak: EPDK)`,
};
