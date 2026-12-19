import type { Language } from '../../api/patient'
import type { ChatError } from '../../hooks/useChat'

/** The few words of chat UI that follow the patient's language. Answers come from the API. */
export interface ChatText {
  label: string // in the language switcher
  placeholder: string
  welcome: (clinic: string) => string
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
}

export const LANGUAGES: Language[] = ['en', 'ur', 'roman_ur']

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language)
}

export const CHAT_TEXT: Record<Language, ChatText> = {
  en: {
    label: 'English',
    placeholder: 'Type a message',
    welcome: (clinic) =>
      `Ask about ${clinic}: doctor timings, fees, test preparation or appointments. Answers come from the clinic's own documents. This chat can't give medical advice.`,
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
    welcome: (clinic) =>
      `${clinic} کے بارے میں پوچھیں: ڈاکٹر کے اوقات، فیس، ٹیسٹ کی تیاری یا اپوائنٹمنٹ۔ جواب کلینک کی اپنی دستاویزات سے دیے جاتے ہیں۔ یہ چیٹ طبی مشورہ نہیں دے سکتی۔`,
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
    welcome: (clinic) =>
      `${clinic} ke baare mein poochein: doctor ki timings, fees, test ki tayyari ya appointment. Jawab clinic ke apne documents se diye jate hain. Yeh chat medical mashwara nahi de sakti.`,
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
