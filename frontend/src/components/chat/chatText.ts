import type { Language } from '../../api/patient'
import type { ChatError } from '../../hooks/useChat'
import type { VoiceError } from '../../hooks/useVoiceNote'

/** The few words of chat UI that follow the patient's language. Answers come from the API. */
export interface ChatText {
  label: string // in the language switcher
  placeholder: string
  heading: string // empty chat, above the topics
  intro: (clinic: string) => string
  disclaimer: string // under the message box
  subtitle: string // header, under the clinic name
  working: string // header, while an answer is on its way
  callShort: string // header button
  sending: string
  quickReplies: { label: string; message: string }[]
  emergencyTitle: string
  doctorTitle: string
  refusedTitle: string
  call: (contact: string) => string
  source: string
  separator: string // between the document title and the page
  page: (n: number) => string
  thinking: string
  stillThinking: string
  retry: string
  errors: Record<ChatError['kind'], string>
  voice: {
    start: string // mic button
    stop: string
    cancel: string
    recording: string
    transcribing: string
    notice: string // where the recording goes
    errors: Record<VoiceError, string>
  }
}

export const LANGUAGES: Language[] = ['en', 'ur', 'roman_ur']

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language)
}

export const CHAT_TEXT: Record<Language, ChatText> = {
  en: {
    label: 'English',
    placeholder: 'Type a message',
    heading: 'How can we help?',
    intro: (clinic) =>
      `Ask ${clinic} about doctor timings, fees, test preparation or appointments. Answers come from the clinic's own documents.`,
    disclaimer: "This chat can't give medical advice. In an emergency, go to the nearest hospital.",
    subtitle: "Answers from the clinic's documents",
    working: 'Looking it up…',
    callShort: 'Call clinic',
    sending: 'Sending…',
    voice: {
      start: 'Record a voice note',
      stop: 'Stop recording',
      cancel: 'Cancel',
      recording: 'Recording',
      transcribing: 'Turning it into text…',
      notice: 'Your recording is sent to Google to turn it into text.',
      errors: {
        blocked: "Can't use the microphone. Allow it in your browser settings, or type your message.",
        no_speech: 'No speech heard. Try again closer to the phone, or type your message.',
        failed: "Couldn't turn the recording into text. Try again, or type your message.",
        busy: 'Too many voice notes for now. Please type your message.',
      },
    },
    quickReplies: [
      { label: 'Doctor timings', message: 'What are the doctor timings?' },
      { label: 'Fees', message: 'What are the consultation fees?' },
      { label: 'Test preparation', message: 'How do I prepare for a blood test?' },
      { label: 'Book appointment', message: 'How can I book an appointment?' },
    ],
    emergencyTitle: 'Seek urgent care now',
    doctorTitle: 'A doctor needs to answer this',
    refusedTitle: "Can't help with that",
    call: (contact) => `Call ${contact}`,
    source: 'Source',
    separator: ', ',
    page: (n) => `p. ${n}`,
    thinking: "Checking the clinic's documents…",
    stillThinking: 'Still working on it. Thanks for waiting…',
    retry: 'Not sent. Tap to retry.',
    errors: {
      network: "Can't reach the clinic's server. Check your internet connection.",
      server: 'Something went wrong on our side.',
      timeout: 'No reply after 2 minutes.',
      unavailable: 'The assistant is not available right now.',
      invalid: 'Messages can be up to 1000 characters.',
    },
  },
  ur: {
    label: 'اردو',
    placeholder: 'پیغام لکھیں',
    heading: 'ہم کیسے مدد کر سکتے ہیں؟',
    intro: (clinic) =>
      `${clinic} سے ڈاکٹر کے اوقات، فیس، ٹیسٹ کی تیاری یا اپوائنٹمنٹ کے بارے میں پوچھیں۔ جواب کلینک کی اپنی دستاویزات سے دیے جاتے ہیں۔`,
    disclaimer: 'یہ چیٹ طبی مشورہ نہیں دے سکتی۔ ایمرجنسی میں قریبی ہسپتال جائیں۔',
    subtitle: 'جواب کلینک کی دستاویزات سے',
    working: 'دیکھا جا رہا ہے…',
    callShort: 'کلینک کو کال کریں',
    sending: 'بھیجا جا رہا ہے…',
    voice: {
      start: 'آواز ریکارڈ کریں',
      stop: 'ریکارڈنگ روکیں',
      cancel: 'منسوخ کریں',
      recording: 'ریکارڈنگ ہو رہی ہے',
      transcribing: 'آواز کو تحریر میں بدلا جا رہا ہے…',
      notice: 'تحریر میں بدلنے کے لیے آپ کی ریکارڈنگ Google کو بھیجی جاتی ہے۔',
      errors: {
        blocked: 'مائیکروفون استعمال نہیں ہو سکا۔ براؤزر کی سیٹنگز میں اجازت دیں، یا پیغام لکھیں۔',
        no_speech: 'کوئی آواز سنائی نہیں دی۔ فون کے قریب ہو کر دوبارہ بولیں، یا پیغام لکھیں۔',
        failed: 'ریکارڈنگ تحریر میں نہیں بدل سکی۔ دوبارہ کوشش کریں، یا پیغام لکھیں۔',
        busy: 'فی الحال بہت زیادہ وائس نوٹس ہو گئے ہیں۔ براہ کرم پیغام لکھیں۔',
      },
    },
    quickReplies: [
      { label: 'ڈاکٹر کے اوقات', message: 'ڈاکٹر کے اوقات کیا ہیں؟' },
      { label: 'فیس', message: 'ڈاکٹر کی فیس کتنی ہے؟' },
      { label: 'ٹیسٹ کی تیاری', message: 'خون کے ٹیسٹ کی تیاری کیسے کریں؟' },
      { label: 'اپوائنٹمنٹ بک کریں', message: 'اپوائنٹمنٹ کیسے بک کروں؟' },
    ],
    emergencyTitle: 'فوری طبی امداد حاصل کریں',
    doctorTitle: 'اس کا جواب ڈاکٹر دیں گے',
    refusedTitle: 'اس میں مدد نہیں ہو سکتی',
    call: (contact) => `${contact} پر کال کریں`,
    source: 'ماخذ',
    separator: '، ',
    page: (n) => `صفحہ ${n}`,
    thinking: 'کلینک کی دستاویزات دیکھی جا رہی ہیں…',
    stillThinking: 'جواب تیار ہو رہا ہے، انتظار کا شکریہ…',
    retry: 'پیغام نہیں گیا۔ دوبارہ بھیجنے کے لیے ٹیپ کریں۔',
    errors: {
      network: 'کلینک کے سرور سے رابطہ نہیں ہو سکا۔ اپنا انٹرنیٹ کنکشن چیک کریں۔',
      server: 'ہماری طرف کوئی خرابی ہو گئی۔',
      timeout: '2 منٹ تک جواب نہیں آیا۔',
      unavailable: 'اسسٹنٹ اس وقت دستیاب نہیں ہے۔',
      invalid: 'پیغام زیادہ سے زیادہ 1000 حروف کا ہو سکتا ہے۔',
    },
  },
  roman_ur: {
    label: 'Roman Urdu',
    placeholder: 'Message likhein',
    heading: 'Hum kaise madad kar sakte hain?',
    intro: (clinic) =>
      `${clinic} se doctor ki timings, fees, test ki tayyari ya appointment ke baare mein poochein. Jawab clinic ke apne documents se diye jate hain.`,
    disclaimer: 'Yeh chat medical mashwara nahi de sakti. Emergency mein qareebi hospital jayen.',
    subtitle: 'Jawab clinic ke documents se',
    working: 'Dekha ja raha hai…',
    callShort: 'Clinic ko call karein',
    sending: 'Bheja ja raha hai…',
    voice: {
      start: 'Awaz record karein',
      stop: 'Recording rokein',
      cancel: 'Cancel karein',
      recording: 'Recording ho rahi hai',
      transcribing: 'Awaz ko text mein badla ja raha hai…',
      notice: 'Text mein badalne ke liye aap ki recording Google ko bheji jati hai.',
      errors: {
        blocked: 'Microphone istemal nahi ho saka. Browser settings mein ijazat dein, ya message likhein.',
        no_speech: 'Koi awaz sunai nahi di. Phone ke qareeb ho kar dobara bolein, ya message likhein.',
        failed: 'Recording text mein nahi badal saki. Dobara koshish karein, ya message likhein.',
        busy: 'Filhal bohat zyada voice notes ho gaye hain. Meherbani karke message likhein.',
      },
    },
    quickReplies: [
      { label: 'Doctor timings', message: 'Doctor ki timings kya hain?' },
      { label: 'Fees', message: 'Doctor ki fees kitni hai?' },
      { label: 'Test ki tayyari', message: 'Blood test ki tayyari kaise karein?' },
      { label: 'Appointment', message: 'Appointment kaise book karun?' },
    ],
    emergencyTitle: 'Foran ilaj karwayen',
    doctorTitle: 'Iska jawab doctor denge',
    refusedTitle: 'Is mein madad nahi ho sakti',
    call: (contact) => `${contact} par call karein`,
    source: 'Source',
    separator: ', ',
    page: (n) => `p. ${n}`,
    thinking: 'Clinic ke documents dekhe ja rahe hain…',
    stillThinking: 'Jawab tayyar ho raha hai, intezar ka shukriya…',
    retry: 'Message nahi gaya. Dobara bhejne ke liye tap karein.',
    errors: {
      network: 'Clinic ke server se rabta nahi ho saka. Apna internet connection check karein.',
      server: 'Hamari taraf koi kharabi ho gayi.',
      timeout: '2 minute tak jawab nahi aaya.',
      unavailable: 'Assistant is waqt dastiyab nahi hai.',
      invalid: 'Message zyada se zyada 1000 huroof ka ho sakta hai.',
    },
  },
}

/** Text with Arabic-script letters (Urdu) gets the Nastaliq font and a taller line height. */
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/

export function hasUrduScript(text: string): boolean {
  return ARABIC_SCRIPT.test(text)
}

/** A phone link for the clinic's handoff contact. */
export function telHref(contact: string): string {
  return `tel:${contact.replace(/[^\d+]/g, '')}`
}
