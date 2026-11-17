export type AssistantLanguage = "en" | "hi";

export const assistantActions = [
  { id: "metro", href: "/dashboard/map-hub?view=transit", en: "Nearest Metro?", hi: "नज़दीकी मेट्रो?" },
  { id: "wheelchair", href: "/dashboard/accessibility", en: "Book Wheelchair", hi: "व्हीलचेयर बुक करें" },
  { id: "credits", href: "/dashboard/wallet", en: "Check Carbon Credits", hi: "कार्बन क्रेडिट देखें" },
  { id: "upi", href: "/dashboard/wallet?tab=upi", en: "Pay via UPI", hi: "UPI भुगतान" },
] as const;

type Intent = (typeof assistantActions)[number]["id"];
const patterns: [Intent, RegExp][] = [
  ["wheelchair", /wheelchair|wheel chair|sahayata|व्हीलचेयर|व्हील चेयर|सहायता/i],
  ["upi", /\b(?:upi|bhim|payment|recharge|top.up)\b|यूपीआई|भीम|भुगतान|रीचार्ज/i],
  ["credits", /carbon|credits?|wallet|\bscc\b|कार्बन|क्रेडिट|वॉलेट/i],
  ["metro", /metro|nearest|station|nazdeek|मेट्रो|नज़दीक|नजदीक|स्टेशन/i],
];
const replies = {
  metro: { en: "Open Live Transit Map and choose Use my location to find your nearest mapped metro station.", hi: "Live Transit Map खोलें और Use my location चुनें। वहाँ नज़दीकी मेट्रो स्टेशन दिखेगा।" },
  wheelchair: { en: "Open Sahayata to choose a station and preview a wheelchair or escort request.", hi: "Sahayata खोलकर स्टेशन चुनें और व्हीलचेयर या एस्कॉर्ट का demo request देखें।" },
  credits: { en: "Open Carbon Wallet to review your balance, verification ledger, and reward options.", hi: "Carbon Wallet में अपना balance, verification ledger और rewards देखें।" },
  upi: { en: "Open BHIM UPI Pay to preview a recharge and generate a sandbox QR.", hi: "BHIM UPI Pay में recharge preview और sandbox QR बना सकते हैं।" },
  default: { en: "Ask me about a nearby metro, wheelchair assistance, carbon credits, or UPI.", hi: "मुझसे नज़दीकी मेट्रो, व्हीलचेयर सहायता, कार्बन क्रेडिट या UPI के बारे में पूछें।" },
} as const;

export function localSuryaReply(prompt: string, language: AssistantLanguage): {
  text: string; action: (typeof assistantActions)[number] | undefined;
} {
  const id = patterns.find(([, pattern]) => pattern.test(prompt))?.[0];
  return { text: replies[id ?? "default"][language], action: assistantActions.find((action) => action.id === id) };
}
