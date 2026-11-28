import { mappedStations } from "./map-gateway";

export const assistantLanguages = {
  en: { label: "English", locale: "en-IN", instruction: "English" },
  hi: { label: "हिन्दी", locale: "hi-IN", instruction: "Hindi in Devanagari" },
  awa: { label: "अवधी", locale: "hi-IN", instruction: "conversational Awadhi in Devanagari" },
  hinglish: { label: "Hinglish", locale: "hi-IN", instruction: "natural Hindi–English in Latin script" },
} as const;

export type AssistantLanguage = keyof typeof assistantLanguages;

export function isAssistantLanguage(value: unknown): value is AssistantLanguage {
  return typeof value === "string" && Object.hasOwn(assistantLanguages, value);
}

const journeyPlanner = { id: "journey", href: "/map",
  prompt: { en: "Plan a Metro journey", hi: "मेट्रो यात्रा की योजना बनाएँ", awa: "मेट्रो सफर क रस्ता देखा", hinglish: "Metro safar plan karein" },
  action: { en: "Open journey planner", hi: "यात्रा योजना खोलें", awa: "सफर क योजना खोला", hinglish: "Journey planner kholein" },
} as const;

export const assistantActions = [
  { id: "hazratganj", href: "/dashboard/map-hub?view=transit&station=hazratganj",
    prompt: { en: "Where is Hazratganj Metro?", hi: "हज़रतगंज मेट्रो कहाँ है?", awa: "हजरतगंज मेट्रो कहाँ अहै?", hinglish: "Hazratganj Metro kahan hai?" },
    action: { en: "View Hazratganj map", hi: "हज़रतगंज का नक्शा देखें", awa: "हजरतगंज क नक्शा देखा", hinglish: "Hazratganj map dekhein" } },
  { id: "metro", href: "/dashboard/map-hub?view=transit&locate=1",
    prompt: { en: "Nearest Metro?", hi: "नज़दीकी मेट्रो?", awa: "नियरे मेट्रो कहाँ?", hinglish: "Sabse paas metro?" },
    action: { en: "Find my nearest Metro", hi: "नज़दीकी मेट्रो खोजें", awa: "नियरे क मेट्रो खोजा", hinglish: "Paas ki Metro khojein" } },
  { id: "charbagh", href: "/dashboard/accessibility?station=charbagh&aid=wheelchair",
    prompt: { en: "Wheelchair at Charbagh?", hi: "चारबाग में व्हीलचेयर?", awa: "चारबाग मा व्हीलचेयर?", hinglish: "Charbagh par wheelchair?" },
    action: { en: "Open Charbagh assistance form", hi: "चारबाग सहायता फ़ॉर्म खोलें", awa: "चारबाग सहायता फॉर्म खोला", hinglish: "Charbagh Sahayata form kholein" } },
  { id: "wheelchair", href: "/dashboard/accessibility",
    prompt: { en: "Can I get a wheelchair?", hi: "व्हीलचेयर कैसे मिलेगी?", awa: "व्हीलचेयर कइसे मिली?", hinglish: "Wheelchair kaise milegi?" },
    action: { en: "Open Sahayata", hi: "सहायता खोलें", awa: "सहायता खोला", hinglish: "Sahayata kholein" } },
  { id: "credits", href: "/dashboard/wallet",
    prompt: { en: "Where are my carbon credits?", hi: "मेरे कार्बन क्रेडिट कहाँ हैं?", awa: "हमार कार्बन क्रेडिट कहाँ अहैं?", hinglish: "Mere carbon credits kahan hain?" },
    action: { en: "Check carbon credits", hi: "कार्बन क्रेडिट देखें", awa: "कार्बन क्रेडिट देखा", hinglish: "Carbon credits dekhein" } },
  { id: "upi", href: "/dashboard/wallet?tab=upi&preset=metro-150",
    prompt: { en: "How do I top up by UPI?", hi: "यूपीआई से रिचार्ज कैसे करें?", awa: "यूपीआई से रिचार्ज कइसे करी?", hinglish: "UPI se top-up kaise karun?" },
    action: { en: "Preview a ₹150 top-up", hi: "₹150 का रिचार्ज देखें", awa: "₹150 क रिचार्ज देखा", hinglish: "₹150 top-up preview dekhein" } },
  journeyPlanner,
  { id: "directory", href: "/station-map",
    prompt: { en: "Find a station", hi: "स्टेशन ढूँढें", awa: "स्टेशन खोजा", hinglish: "Station khojein" },
    action: { en: "Open station directory", hi: "स्टेशन सूची खोलें", awa: "स्टेशनन क सूची खोला", hinglish: "Station list kholein" } },
  { id: "ev", href: "/dashboard/wallet?tab=ev#ev-finder",
    prompt: { en: "EV chargers and swapping", hi: "ईवी चार्जर और बैटरी स्वैप", awa: "ईवी चार्जर अउर बैटरी बदलै क जगह", hinglish: "EV charger aur battery swap" },
    action: { en: "Find chargers and swap stations", hi: "चार्जर और स्वैप स्टेशन खोजें", awa: "चार्जर अउर बैटरी स्टेशन खोजा", hinglish: "Charger aur swap stations khojein" } },
  { id: "carbon", href: "/dashboard/wallet?tab=carbon",
    prompt: { en: "How are CO₂ savings estimated?", hi: "कार्बन बचत का अनुमान कैसे लगता है?", awa: "कार्बन बचत क अंदाजा कइसे लागत अहै?", hinglish: "CO₂ savings ka andaaza kaise lagta hai?" },
    action: { en: "See how carbon savings are estimated", hi: "कार्बन बचत की गणना देखें", awa: "कार्बन बचत क हिसाब देखा", hinglish: "Carbon savings ka hisaab dekhein" } },
  { id: "help", href: "/help",
    prompt: { en: "Help with the app", hi: "ऐप चलाने में मदद", awa: "ऐप चलावै मा मदद", hinglish: "App mein madad" },
    action: { en: "Find help and support", hi: "मदद और जानकारी देखें", awa: "मदद अउर जानकारी देखा", hinglish: "Help aur support dekhein" } },
] as const;

type SeedAction = (typeof assistantActions)[number];
type AssistantAction = { href: string; action: Record<AssistantLanguage, string> };
type Intent = SeedAction["id"];
export type SuryaExchange = { question: string; reply: string };

const patterns: [Intent, RegExp][] = [
  ["charbagh", /^(?=.*(?:char\s?bagh|चारबाग))(?=.*(?:wheel.?chair|escort|sahayata|व्हील\s?चेयर|सहायता))/i],
  ["wheelchair", /wheel.?chair|escort|sahayata|व्हील\s?चेयर|सहायता/i],
  ["upi", /\b(?:upi|bhim|payment|recharge|top.up)\b|यूपीआई|भीम|भुगतान|र[ीि]चार्ज/i],
  ["ev", /\b(?:ev|chargers?|charging|swap(?:ping)?|battery|ccs2|type.?2)\b|ईवी|चार्जर|चार्जिंग|बैटरी|स्वैप/i],
  ["carbon", /\b(?:co[2₂]|emissions?|methodology|calculat\w*)\b|कार्बन.*(?:बचत|गणना|अंदाज|हिसाब)|उत्सर्जन|सीओ[₂2]/i],
  ["credits", /carbon|credits?|wallet|\bscc\b|कार्बन|क्रेडिट|वॉलेट/i],
  ["help", /\b(?:help|troubleshoot\w*|problem|issue|feedback|offline)\b|ऐप.*मदद|समस्या|शिकायत|ऑफलाइन/i],
  ["journey", /\b(?:journey|planner?|route|fare|trip|safar|kiraya)\b|यात्रा|सफर|योजना|किराया|रस्ता/i],
  ["hazratganj", /hazratganj|hazrat ganj|ह[ज़ज]+रतगंज/i],
  ["directory", /\b(?:directory|find a station|stations|platforms?|timetable)\b|स्टेशन.*(?:सूची|ढूँढें|खोजा)|प्लेटफॉर्म|समय.?सारिणी/i],
  ["metro", /metro|nearest|station|nazdeek|paas|मेट्रो|नज़दीक|नजदीक|स्टेशन|नियरे/i],
];

const replies = {
  hazratganj: {
    en: "Hazratganj is on Lucknow Metro’s Red Line, between Sachivalaya and KD Singh Babu Stadium. Open the transit map to see it on the route.",
    hi: "हज़रतगंज लखनऊ मेट्रो की रेड लाइन पर सचिवालय और केडी सिंह बाबू स्टेडियम के बीच है। रूट देखने के लिए नक्शा खोलें।",
    awa: "हजरतगंज रेड लाइन पर सचिवालय अउर केडी सिंह बाबू स्टेडियम के बीच मा अहै। रस्ता देखै खातिर नक्शा खोला।",
    hinglish: "Hazratganj Red Line par Sachivalaya aur KD Singh Babu Stadium ke beech hai. Route dekhne ke liye map kholein.",
  },
  metro: {
    en: "Open the live map and choose Use my location. If you grant location access, the map shows your nearest Red Line station and its straight-line distance.",
    hi: "नक्शे में मेरी लोकेशन इस्तेमाल करें चुनें। वहाँ नज़दीकी मेट्रो स्टेशन दिखेगा।",
    awa: "नक्शा मा आपन जगह चुना। उहैं नियरे क मेट्रो स्टेशन देखाई।",
    hinglish: "Transit map par Use my location chunein. Wahan sabse paas ka metro station dikhega.",
  },
  charbagh: {
    en: "Charbagh and Wheelchair are ready on the Sahayata form. Pick an arrival time to issue a practice pass. For help on your journey, call Handicare from Sahayata.",
    hi: "सहायता फ़ॉर्म में चारबाग और व्हीलचेयर चुन दिए हैं। अभ्यास पास के लिए पहुँचने का समय चुनें। यात्रा में मदद के लिए हैंडीकेयर को कॉल करें।",
    awa: "सहायता मा चारबाग अउर व्हीलचेयर चुनल अहैं। अभ्यास पास खातिर पहुँचै क बखत चुना। सफर मा मदद खातिर हैंडीकेयर का फोन करा।",
    hinglish: "Sahayata form mein Charbagh aur wheelchair pehle se selected hain. Practice pass ke liye arrival time chunein. Safar mein help ke liye Handicare ko call karein.",
  },
  wheelchair: {
    en: "Open Sahayata to preview wheelchair or escort assistance. A practice pass doesn’t arrange staff. For a real journey, contact your station control room or use the Handicare number shown in Sahayata.",
    hi: "व्हीलचेयर या एस्कॉर्ट का अभ्यास देखने के लिए सहायता खोलें। अभ्यास पास से स्टाफ़ की बुकिंग नहीं होती। यात्रा में मदद के लिए स्टेशन कंट्रोल रूम या हैंडीकेयर को कॉल करें।",
    awa: "व्हीलचेयर या संग चले क अभ्यास खातिर सहायता खोला। अभ्यास पास से कर्मचारी तय नाहीं होत। सफर मा मदद खातिर स्टेशन कंट्रोल रूम या हैंडीकेयर का फोन करा।",
    hinglish: "Wheelchair ya escort ka preview Sahayata mein dekhein. Practice pass se staff book nahi hota. Safar ke liye station control room ya Handicare ko call karein.",
  },
  credits: {
    en: "Your Carbon Wallet shows your credit balance, recent trips, and where you can use credits in the showcase.",
    hi: "कार्बन वॉलेट में अपना बैलेंस, हाल की यात्राएँ और क्रेडिट इस्तेमाल करने के विकल्प देखें।",
    awa: "कार्बन वॉलेट मा आपन बचत, पिछला सफर अउर क्रेडिट लगावै क विकल्प देखा।",
    hinglish: "Carbon Wallet mein balance, recent trips aur credits use karne ke options dekhein.",
  },
  upi: {
    en: "Open the Metro top-up preview and review the amount before creating the sample QR. It cannot move money or recharge a card.",
    hi: "BHIM UPI Pay में मेट्रो कार्ड टॉप-अप और राशि चुनें। पूर्वावलोकन वाला क्यूआर पैसे भेजे बिना चेकआउट आज़माने देता है।",
    awa: "BHIM UPI Pay मा मेट्रो कार्ड टॉप-अप अउर रकम चुना। ई क्यूआर से बिना पैसा भेजे तरीका देख सका जात अहै।",
    hinglish: "BHIM UPI Pay mein Metro Card Top-Up aur amount chunein. Preview QR se bina paise bheje checkout try kar sakte hain.",
  },
  journey: {
    en: "Choose where to board and get off on the Red Line. The journey planner compares walking, cycling and e-rickshaw for the last leg and estimates the fare. Confirm current fares and accessibility with the operator.",
    hi: "रेड लाइन पर चढ़ने और उतरने का स्टेशन चुनें। यात्रा योजना में पैदल, साइकिल और ई-रिक्शा की तुलना और किराये का अनुमान मिलता है। मौजूदा किराया और सुगम पहुँच ऑपरेटर से पूछें।",
    awa: "रेड लाइन पर चढ़ै अउर उतरै क स्टेशन चुना। आखिरी राह खातिर पैदल, साइकिल अउर ई-रिक्शा क हिसाब देख सका जात अहै। किराया अउर सुविधा ऑपरेटर से पूछा।",
    hinglish: "Red Line par boarding aur exit station chunein. Last leg ke liye walk, cycle aur e-rickshaw compare karein. Current fare aur access operator se confirm karein.",
  },
  directory: {
    en: "Search the station directory for Red Line stops. It also shows available facility reports and where information is still unknown.",
    hi: "रेड लाइन के स्टेशन सूची में खोजें। वहाँ उपलब्ध सुविधा रिपोर्ट और जिन सुविधाओं की जानकारी नहीं है, दोनों दिखती हैं।",
    awa: "रेड लाइन क स्टेशन सूची मा खोजा। जउन सुविधा क खबर मिली अहै, अउर जउन क नाहीं मिली, दूनो उहैं देखाई।",
    hinglish: "Red Line ke stops station directory mein khojein. Facility reports aur jahan data nahi hai, woh bhi dikhte hain.",
  },
  ev: {
    en: "Use the energy finder to look up chargers and battery swaps by area. Check connector compatibility and current availability with the operator before leaving.",
    hi: "इलाके के हिसाब से चार्जर और बैटरी स्वैप खोजें। निकलने से पहले ऑपरेटर से कनेक्टर और उपलब्धता की पुष्टि करें।",
    awa: "इलाका के हिसाब से चार्जर अउर बैटरी बदले क जगह खोजा। निकरै से पहिले कनेक्टर अउर उपलब्धता ऑपरेटर से पूछा।",
    hinglish: "Energy finder mein area ke hisaab se chargers aur battery swaps khojein. Nikalne se pehle connector aur availability operator se confirm karein.",
  },
  carbon: {
    en: "The estimate starts with the emissions of a comparable trip, then subtracts Metro and feeder electricity and estimated leakage. Green Points and showcase credits are app rewards. The estimate doesn’t issue certified carbon credits.",
    hi: "अनुमान में समान यात्रा के उत्सर्जन से मेट्रो और फ़ीडर की बिजली तथा अन्य अनुमानित उत्सर्जन घटाए जाते हैं। ग्रीन पॉइंट ऐप के पुरस्कार हैं। इससे प्रमाणित कार्बन क्रेडिट जारी नहीं होते।",
    awa: "हिसाब मा ओइसने सफर क उत्सर्जन से मेट्रो अउर फीडर क बिजली अउर दूसर अंदाजे क उत्सर्जन घटत अहै। ग्रीन पॉइंट ऐप क इनाम अहैं। एहसे प्रमाणित कार्बन क्रेडिट नाहीं मिलत।",
    hinglish: "Estimate mein comparable trip ke emissions se Metro aur feeder ki electricity aur baaki assumed leakage ghatti hai. Green Points app rewards hain. Isse certified carbon credits issue nahi hote.",
  },
  help: {
    en: "Open Help for travel FAQs, support notes and station assistance numbers. If the microphone is blocked or unavailable, you can type here instead.",
    hi: "यात्रा के सवाल, सुझाव और स्टेशन सहायता नंबर के लिए मदद खोलें। माइक्रोफ़ोन बंद हो तो अपना सवाल लिखें।",
    awa: "सफर क सवाल, सुझाव अउर स्टेशन सहायता नंबर खातिर मदद खोला। माइक न चले तौ आपन सवाल लिखा।",
    hinglish: "Travel FAQs, support notes aur station assistance numbers ke liye Help kholein. Mic na chale toh sawal type karein.",
  },
  default: {
    en: "Ask me about a Metro station, planning a trip, Sahayata, charging, or the Carbon Wallet.",
    hi: "मेट्रो स्टेशन, यात्रा योजना, सहायता, चार्जिंग या कार्बन वॉलेट के बारे में पूछें।",
    awa: "मेट्रो स्टेशन, सफर क योजना, सहायता, चार्जिंग या कार्बन वॉलेट क बारे मा पूछा।",
    hinglish: "Metro station, safar planning, Sahayata, charging ya Carbon Wallet ke baare mein poochhein.",
  },
} satisfies Record<Intent | "default", Record<AssistantLanguage, string>>;

function findIntent(prompt: string) {
  return patterns.find(([, pattern]) => pattern.test(prompt.replace(/\u093c/g, "")))?.[0];
}

function stationWords(text: string) {
  return text.normalize("NFC").toLowerCase().replace(/\u093c/g, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

const stationAliases = mappedStations.flatMap(({ station }) => [station.id, station.name, station.nameHi, station.nameAw]
  .map((value) => ({ station, alias: stationWords(value) })))
  .sort((first, second) => second.alias.length - first.alias.length);

function mentionedStations(text: string) {
  let remaining = ` ${stationWords(text)} `;
  const matched = new Map<string, { station: (typeof mappedStations)[number]["station"]; index: number }>();
  for (const { station, alias } of stationAliases) {
    const index = remaining.indexOf(` ${alias} `);
    if (index === -1) continue;
    matched.set(station.id, matched.get(station.id) ?? { station, index });
    remaining = remaining.slice(0, index + 1) + " ".repeat(alias.length) + remaining.slice(index + 1 + alias.length);
  }
  return [...matched.values()].sort((first, second) => first.index - second.index).map(({ station }) => station);
}

function stationName(station: (typeof mappedStations)[number]["station"], language: AssistantLanguage) {
  return language === "awa" ? station.nameAw : language === "hi" ? station.nameHi : station.name;
}

export function localSuryaReply(prompt: string, language: AssistantLanguage, previous?: string): {
  text: string; action: AssistantAction | undefined;
} {
  const followUp = /^(?:and\b|how\??$|where\??$|how do i (?:do|use|open) (?:it|that)\b|aur\b|kaise\??$|और|कैसे|कइसे)/i;
  const direct = findIntent(prompt);
  const question = !direct && previous && followUp.test(prompt) ? previous : prompt;
  const id = direct ?? (question === prompt ? undefined : findIntent(question));
  const [first, second] = mentionedStations(question);
  const action = assistantActions.find((option) => option.id === id);
  if (first && (id === "journey" || id === "metro" || (id === "hazratganj" && second) || !id)) {
    if (second) {
      const origin = stationName(first, language);
      const destination = stationName(second, language);
      const text = {
        en: `Open the journey planner to compare options from ${origin} to ${destination}. It shows estimated fares and times.`,
        hi: `${origin} से ${destination} तक के विकल्प यात्रा योजना में देखें। वहाँ किराये और समय का अनुमान है।`,
        awa: `${origin} से ${destination} पहुँचे क तरीका सफर क योजना मा देखा। किराया अउर बखत अंदाजे क अहैं।`,
        hinglish: `${origin} se ${destination} tak ke options journey planner mein dekhein. Fare aur time estimated hain.`,
      }[language];
      return { text, action: { href: `/map?from=${first.id}&station=${second.id}`, action: journeyPlanner.action } };
    }
    const name = stationName(first, language);
    const text = {
      en: `${name} is on the Red Line. Select it in the journey planner to see the station and plan onward travel.`,
      hi: `${name} रेड लाइन पर है। स्टेशन की जानकारी और आगे की यात्रा के लिए यात्रा योजना खोलें।`,
      awa: `${name} रेड लाइन पर अहै। स्टेशन अउर आगे क सफर देखै खातिर योजना खोला।`,
      hinglish: `${name} Red Line par hai. Station aur aage ka safar journey planner mein dekhein.`,
    }[language];
    return { text, action: { href: `/map?station=${first.id}`, action: journeyPlanner.action } };
  }
  return { text: replies[id ?? "default"][language], action };
}
