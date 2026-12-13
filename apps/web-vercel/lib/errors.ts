import type { Lang } from "./i18n";

/** Map API error codes to friendly, localised messages. Raw codes like
 *  "otp_send_failed" must never reach the user. Unknown codes and network
 *  failures fall back to a generic retry message. */
const MESSAGES: Record<string, Record<Lang, string>> = {
  otp_send_failed: {
    en: "Could not send the OTP on WhatsApp right now. Please wait a minute and try again.",
    hi: "अभी WhatsApp पर OTP नहीं भेजा जा सका। कृपया एक मिनट रुककर फिर कोशिश करें।",
    bn: "এখন WhatsApp-এ OTP পাঠানো যাচ্ছে না। এক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।",
  },
  rate_limited: {
    en: "Too many OTP requests. Please wait 1 minute and try again.",
    hi: "बहुत अधिक OTP अनुरोध। कृपया 1 मिनट रुककर फिर कोशिश करें।",
    bn: "অনেক বেশি OTP অনুরোধ হয়েছে। ১ মিনিট অপেক্ষা করে আবার চেষ্টা করুন।",
  },
  invalid_phone: {
    en: "Enter a valid 10-digit Indian mobile number starting with 6–9.",
    hi: "6–9 से शुरू होने वाला सही 10-अंकों का भारतीय मोबाइल नंबर डालें।",
    bn: "৬–৯ দিয়ে শুরু সঠিক ১০-সংখ্যার ভারতীয় মোবাইল নম্বর দিন।",
  },
  otp_mismatch: {
    en: "That OTP is wrong. Check the WhatsApp message and try again.",
    hi: "यह OTP गलत है। WhatsApp संदेश देखकर फिर कोशिश करें।",
    bn: "OTP-টি ভুল। WhatsApp মেসেজটি দেখে আবার চেষ্টা করুন।",
  },
  otp_expired: {
    en: "This OTP has expired. Tap “Resend OTP” to get a new one.",
    hi: "यह OTP समाप्त हो गया है। नया OTP पाने के लिए “OTP फिर भेजें” दबाएँ।",
    bn: "এই OTP-র মেয়াদ শেষ। নতুন OTP পেতে “আবার OTP পাঠান” চাপুন।",
  },
  otp_not_found: {
    en: "No OTP found for this number. Request a new OTP first.",
    hi: "इस नंबर के लिए कोई OTP नहीं मिला। पहले नया OTP माँगें।",
    bn: "এই নম্বরের জন্য কোনো OTP পাওয়া যায়নি। আগে নতুন OTP চান।",
  },
  otp_too_many_attempts: {
    en: "Too many wrong attempts. Wait a minute, then request a new OTP.",
    hi: "बहुत अधिक गलत प्रयास। एक मिनट रुककर नया OTP माँगें।",
    bn: "অনেকবার ভুল চেষ্টা হয়েছে। এক মিনিট অপেক্ষা করে নতুন OTP চান।",
  },
  invalid_request: {
    en: "Something was missing in that request. Please go back and try again.",
    hi: "उस अनुरोध में कुछ कमी थी। कृपया वापस जाकर फिर कोशिश करें।",
    bn: "অনুরোধটিতে কিছু বাদ পড়েছে। ফিরে গিয়ে আবার চেষ্টা করুন।",
  },
  session_not_found: {
    en: "No hotspot session found. Connect to the Hotspot De Wi-Fi and try again.",
    hi: "कोई हॉटस्पॉट सत्र नहीं मिला। Hotspot De Wi-Fi से कनेक्ट करके फिर कोशिश करें।",
    bn: "কোনো হটস্পট সেশন পাওয়া যায়নি। Hotspot De Wi-Fi-তে কানেক্ট করে আবার চেষ্টা করুন।",
  },
  session_not_verified: {
    en: "Please verify your OTP first, then choose a pack.",
    hi: "कृपया पहले अपना OTP सत्यापित करें, फिर पैक चुनें।",
    bn: "আগে OTP যাচাই করুন, তারপর প্যাক বেছে নিন।",
  },
  session_mismatch: {
    en: "This session belongs to a different login. Reconnect to the Hotspot De Wi-Fi and try again.",
    hi: "यह सत्र किसी अन्य लॉगिन का है। Hotspot De Wi-Fi से फिर कनेक्ट करके कोशिश करें।",
    bn: "এই সেশনটি অন্য লগইনের। Hotspot De Wi-Fi-তে আবার কানেক্ট করে চেষ্টা করুন।",
  },
  payment_required: {
    en: "Paid packs need a completed UPI payment first.",
    hi: "पेड पैक के लिए पहले UPI भुगतान पूरा करना होगा।",
    bn: "পেইড প্যাকের জন্য আগে UPI পেমেন্ট সম্পূর্ণ করতে হবে।",
  },
  guest_blocked: {
    en: "This number cannot use Hotspot De. Please contact support.",
    hi: "यह नंबर Hotspot De का उपयोग नहीं कर सकता। कृपया सहायता से संपर्क करें।",
    bn: "এই নম্বরটি Hotspot De ব্যবহার করতে পারবে না। সাপোর্টে যোগাযোগ করুন।",
  },
  trial_used: {
    en: "Free trial already used today. Please choose a pack.",
    hi: "आज का फ्री ट्रायल पहले ही उपयोग हो चुका है। कृपया एक पैक चुनें।",
    bn: "আজকের ফ্রি ট্রায়াল আগেই ব্যবহার করা হয়েছে। একটি প্যাক বেছে নিন।",
  },
  unauthorized: {
    en: "Your login has expired. Please verify your OTP again.",
    hi: "आपका लॉगिन समाप्त हो गया है। कृपया फिर से OTP सत्यापित करें।",
    bn: "আপনার লগইনের মেয়াদ শেষ। আবার OTP যাচাই করুন।",
  },
  internal_error: {
    en: "Something went wrong on our side. Please try again in a minute.",
    hi: "हमारी तरफ कुछ गड़बड़ हुई। कृपया एक मिनट बाद फिर कोशिश करें।",
    bn: "আমাদের দিকে কিছু সমস্যা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
  },
  db_error: {
    en: "Something went wrong on our side. Please try again in a minute.",
    hi: "हमारी तरफ कुछ गड़बड़ हुई। कृपया एक मिनट बाद फिर कोशिश करें।",
    bn: "আমাদের দিকে কিছু সমস্যা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
  },
  server_misconfigured: {
    en: "The service is not ready yet. Please try again later.",
    hi: "सेवा अभी तैयार नहीं है। कृपया बाद में फिर कोशिश करें।",
    bn: "সার্ভিসটি এখনো তৈরি নয়। পরে আবার চেষ্টা করুন।",
  },
  network: {
    en: "Network problem. Check your connection and try again.",
    hi: "नेटवर्क समस्या। अपना कनेक्शन जाँचकर फिर कोशिश करें।",
    bn: "নেটওয়ার্ক সমস্যা। কানেকশন দেখে আবার চেষ্টা করুন।",
  },
};

const GENERIC: Record<Lang, string> = {
  en: "Something went wrong. Please try again.",
  hi: "कुछ गलत हो गया। कृपया फिर कोशिश करें।",
  bn: "কিছু ভুল হয়েছে। আবার চেষ্টা করুন।",
};

export function friendlyError(code: unknown, lang: Lang): string {
  if (typeof code === "string" && MESSAGES[code]) return MESSAGES[code][lang];
  return GENERIC[lang];
}

/** For catch blocks: fetch failures are TypeErrors with no API code. */
export function friendlyCaught(err: unknown, lang: Lang): string {
  if (err instanceof Error && MESSAGES[err.message]) return MESSAGES[err.message][lang];
  if (err instanceof TypeError) return MESSAGES.network[lang];
  return GENERIC[lang];
}
