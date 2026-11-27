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

export const assistantActions = [
  { id: "hazratganj", href: "/dashboard/map-hub?view=transit&station=hazratganj",
    prompt: { en: "Where is Hazratganj Metro?", hi: "हज़रतगंज मेट्रो कहाँ है?", awa: "हजरतगंज मेट्रो कहाँ अहै?", hinglish: "Hazratganj Metro kahan hai?" },
    action: { en: "View Hazratganj map", hi: "हज़रतगंज का नक्शा देखें", awa: "हजरतगंज क नक्शा देखा", hinglish: "Hazratganj map dekhein" } },
  { id: "metro", href: "/dashboard/map-hub?view=transit&locate=1",
    prompt: { en: "Nearest Metro?", hi: "नज़दीकी मेट्रो?", awa: "नियरे मेट्रो कहाँ?", hinglish: "Sabse paas metro?" },
    action: { en: "Track nearest Metro via GPS", hi: "GPS से नज़दीकी मेट्रो खोजें", awa: "GPS से नियरे मेट्रो खोजा", hinglish: "GPS se paas ki Metro khojein" } },
  { id: "charbagh", href: "/dashboard/accessibility?station=charbagh&aid=wheelchair",
    prompt: { en: "Wheelchair at Charbagh?", hi: "चारबाग में व्हीलचेयर?", awa: "चारबाग मा व्हीलचेयर?", hinglish: "Charbagh par wheelchair?" },
    action: { en: "Book wheelchair at Charbagh", hi: "चारबाग में व्हीलचेयर बुक करें", awa: "चारबाग मा व्हीलचेयर बुक करा", hinglish: "Charbagh wheelchair book karein" } },
  { id: "wheelchair", href: "/dashboard/accessibility",
    prompt: { en: "Can I get a wheelchair?", hi: "व्हीलचेयर कैसे मिलेगी?", awa: "व्हीलचेयर कइसे मिली?", hinglish: "Wheelchair kaise milegi?" },
    action: { en: "Open Sahayata Pass", hi: "सहायता पास खोलें", awa: "सहायता पास खोला", hinglish: "Sahayata Pass kholein" } },
  { id: "credits", href: "/dashboard/wallet",
    prompt: { en: "Where are my carbon credits?", hi: "मेरे कार्बन क्रेडिट कहाँ हैं?", awa: "हमार कार्बन क्रेडिट कहाँ अहैं?", hinglish: "Mere carbon credits kahan hain?" },
    action: { en: "Check carbon credits", hi: "कार्बन क्रेडिट देखें", awa: "कार्बन क्रेडिट देखा", hinglish: "Carbon credits dekhein" } },
  { id: "upi", href: "/dashboard/wallet?tab=upi&preset=metro-150",
    prompt: { en: "How do I top up by UPI?", hi: "यूपीआई से रिचार्ज कैसे करें?", awa: "यूपीआई से रिचार्ज कइसे करी?", hinglish: "UPI se top-up kaise karun?" },
    action: { en: "Generate ₹150 Metro UPI QR", hi: "₹150 का मेट्रो UPI QR बनाएँ", awa: "₹150 क मेट्रो UPI QR बनावा", hinglish: "₹150 Metro UPI QR banayein" } },
] as const;

type AssistantAction = (typeof assistantActions)[number];
type Intent = AssistantAction["id"];
export type SuryaExchange = { question: string; reply: string };

const patterns: [Intent, RegExp][] = [
  ["charbagh", /^(?=.*(?:char\s?bagh|चारबाग))(?=.*(?:wheel.?chair|escort|sahayata|व्हील\s?चेयर|सहायता))/i],
  ["wheelchair", /wheel.?chair|escort|sahayata|व्हील\s?चेयर|सहायता/i],
  ["upi", /\b(?:upi|bhim|payment|recharge|top.up)\b|यूपीआई|भीम|भुगतान|र[ीि]चार्ज/i],
  ["credits", /carbon|credits?|wallet|\bscc\b|कार्बन|क्रेडिट|वॉलेट/i],
  ["hazratganj", /hazratganj|hazrat ganj|ह[ज़ज]+रतगंज/i],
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
    en: "Open the live map and allow GPS access. The nearest Red Line station appears with its straight-line distance.",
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
    en: "Open Sahayata, pick your station and arrival time, then select Wheelchair or Station escort. You can preview the pass there.",
    hi: "सहायता में स्टेशन और पहुँचने का समय चुनें। फिर व्हीलचेयर या स्टेशन पर साथ चलने का विकल्प चुनकर पास देखें।",
    awa: "सहायता मा स्टेशन अउर पहुँचै क बखत चुना। फिर व्हीलचेयर या संग चले क विकल्प चुना अउर पास देखा।",
    hinglish: "Sahayata mein station aur arrival time chunein. Phir wheelchair ya station escort chun kar pass preview dekhein.",
  },
  credits: {
    en: "Your Carbon Wallet shows your credit balance, recent trips, and where you can use credits in the showcase.",
    hi: "कार्बन वॉलेट में अपना बैलेंस, हाल की यात्राएँ और क्रेडिट इस्तेमाल करने के विकल्प देखें।",
    awa: "कार्बन वॉलेट मा आपन बचत, पिछला सफर अउर क्रेडिट लगावै क विकल्प देखा।",
    hinglish: "Carbon Wallet mein balance, recent trips aur credits use karne ke options dekhein.",
  },
  upi: {
    en: "Open the ₹150 Metro top-up QR to try checkout. It carries preview text and moves no money.",
    hi: "BHIM UPI Pay में मेट्रो कार्ड टॉप-अप और राशि चुनें। पूर्वावलोकन वाला क्यूआर पैसे भेजे बिना चेकआउट आज़माने देता है।",
    awa: "BHIM UPI Pay मा मेट्रो कार्ड टॉप-अप अउर रकम चुना। ई क्यूआर से बिना पैसा भेजे तरीका देख सका जात अहै।",
    hinglish: "BHIM UPI Pay mein Metro Card Top-Up aur amount chunein. Preview QR se bina paise bheje checkout try kar sakte hain.",
  },
  default: {
    en: "I can help with the metro map, station assistance, carbon credits, or UPI. What would you like to look up?",
    hi: "मैं मेट्रो नक्शे, स्टेशन सहायता, कार्बन क्रेडिट या यूपीआई में मदद कर सकता हूँ। आप क्या देखना चाहेंगे?",
    awa: "हम मेट्रो नक्शा, स्टेशन सहायता, कार्बन क्रेडिट या यूपीआई मा मदद करि सकित हन। का देखब?",
    hinglish: "Main metro map, station assistance, carbon credits ya UPI mein madad kar sakta hoon. Kya dekhna hai?",
  },
} satisfies Record<Intent | "default", Record<AssistantLanguage, string>>;

function findIntent(prompt: string) {
  return patterns.find(([, pattern]) => pattern.test(prompt))?.[0];
}

export function localSuryaReply(prompt: string, language: AssistantLanguage, previous?: string): {
  text: string; action: AssistantAction | undefined;
} {
  const followUp = /^(?:and\b|how\??$|where\??$|how do i (?:do|use|open) (?:it|that)\b|aur\b|kaise\??$|और|कैसे|कइसे)/i;
  const id = findIntent(prompt) ?? (previous && followUp.test(prompt) ? findIntent(previous) : undefined);
  return { text: replies[id ?? "default"][language], action: assistantActions.find((action) => action.id === id) };
}
