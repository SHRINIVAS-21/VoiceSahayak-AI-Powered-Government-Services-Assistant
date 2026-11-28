import type { LanguageCode } from '../types';

export interface LanguagePack {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  speechLocale: string;
  nav: {
    voice: string;
    schemes: string;
    eligibility: string;
    applications: string;
    grievances: string;
    speakCta: string;
  };
  hero: {
    kicker: string;
    headline: string;
    subtitle: string;
    micStart: string;
    micStop: string;
    micListening: string;
    micTranscribing: string;
    inputPlaceholder: string;
    sendButton: string;
    deepThinkingLabel: string;
    deepThinkingHint: string;
    welcomeMessage: string;
    samplePromptsHeading: string;
    samplePrompts: string[];
  };
  labels: {
    language: string;
    textSize: string;
    normalText: string;
    largeText: string;
    listenAnswer: string;
    stopAudio: string;
    loadingAudio: string;
    verifiedSources: string;
    prepareApp: string;
    checkEligibility: string;
    officialPortal: string;
    helpline: string;
  };
}

export const LANGUAGES: Record<LanguageCode, LanguagePack> = {
  en: {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    speechLocale: 'en-IN',
    nav: {
      voice: 'Voice Desk',
      schemes: 'Schemes',
      eligibility: 'Eligibility',
      applications: 'Apply & Track',
      grievances: 'Grievances',
      speakCta: 'Start Speaking',
    },
    hero: {
      kicker: 'Public Welfare Voice Desk · Verified Indian Government Portals',
      headline: 'Your voice, your rights, your government services.',
      subtitle:
        'Speak naturally in your language to discover eligible schemes, prepare application documents, draft official complaints, and understand portal status.',
      micStart: 'Tap to Speak',
      micStop: 'Stop Listening',
      micListening: 'Listening... speak clearly now',
      micTranscribing: 'Transcribing your voice...',
      inputPlaceholder: 'Ask by voice or type your question about any government scheme or service...',
      sendButton: 'Ask Sahayak',
      deepThinkingLabel: 'Deep Reasoning Mode',
      deepThinkingHint: 'Uses Gemini 4 Carbon (High Thinking) for complex multi-scheme eligibility and policy disputes',
      welcomeMessage:
        'Namaste. I am VoiceSahayak. Tell me your state, occupation, or the help you need—such as farmer support, healthcare cards, pension, housing, scholarships, or a complaint about a delayed benefit.',
      samplePromptsHeading: 'Try asking out loud or tap an example',
      samplePrompts: [
        'I am a small farmer in Uttar Pradesh with 2 acres of land. Which schemes can support my family?',
        'My mother is 68 years old in a rural village. How can she get old-age pension and free hospital care?',
        'My PM-KISAN installment has been stuck for 6 months after e-KYC. What should I do?',
        'I run a small street vegetable cart in Hyderabad and need an affordable working capital loan.',
      ],
    },
    labels: {
      language: 'Language',
      textSize: 'Text Size',
      normalText: 'Standard',
      largeText: 'Large',
      listenAnswer: 'Listen',
      stopAudio: 'Stop Audio',
      loadingAudio: 'Preparing Voice...',
      verifiedSources: 'Verified Sources Retrieved',
      prepareApp: 'Prepare Application',
      checkEligibility: 'Check Eligibility',
      officialPortal: 'Official Portal',
      helpline: 'Helpline',
    },
  },
  hi: {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    speechLocale: 'hi-IN',
    nav: {
      voice: 'वॉइस डेस्क',
      schemes: 'योजनाएं',
      eligibility: 'पात्रता जांच',
      applications: 'आवेदन व स्टेटस',
      grievances: 'शिकायत मदद',
      speakCta: 'बोलकर पूछें',
    },
    hero: {
      kicker: 'जन सेवा वॉइस डेस्क · प्रमाणित सरकारी पोर्टल जानकारी',
      headline: 'आपकी आवाज़, आपके अधिकार, आपकी सरकारी सेवाएं।',
      subtitle:
        'अपनी भाषा में बोलकर सरकारी योजनाएं जानें, पात्रता जांचें, ज़रूरी कागज़ात की सूची बनाएं और शिकायत दर्ज करने की प्रक्रिया समझें।',
      micStart: 'बोलने के लिए दबाएं',
      micStop: 'सुनना बंद करें',
      micListening: 'सुन रहे हैं... अब साफ बोलें',
      micTranscribing: 'आपकी आवाज़ समझी जा रही है...',
      inputPlaceholder: 'बोलकर या लिखकर किसी भी सरकारी योजना या सेवा के बारे में पूछें...',
      sendButton: 'सहायक से पूछें',
      deepThinkingLabel: 'गहन विश्लेषण मोड',
      deepThinkingHint: 'जटिल पात्रता नियमों और कई योजनाओं के मिलान के लिए Gemini 4 Carbon (High Thinking)',
      welcomeMessage:
        'नमस्ते। मैं VoiceSahayak हूँ। मुझे अपना राज्य, काम या ज़रूरत बताएं—जैसे किसान सहायता, आयुष्मान कार्ड, वृद्धावस्था पेंशन, आवास योजना, छात्रवृत्ति या रुकी हुई किस्त की शिकायत।',
      samplePromptsHeading: 'बोलकर पूछें या नीचे दिए उदाहरण चुनें',
      samplePrompts: [
        'मैं उत्तर प्रदेश का छोटा किसान हूँ, मेरे पास 2 एकड़ ज़मीन है। मेरे लिए कौन सी योजनाएं हैं?',
        'मेरी माँ की उम्र 68 साल है। उन्हें वृद्धावस्था पेंशन और मुफ्त इलाज कार्ड कैसे मिलेगा?',
        'पीएम-किसान की किस्त 6 महीने से नहीं आई है, शिकायत कैसे दर्ज करूं?',
        'मैं शहर में ठेला लगाता हूँ, बिना गारंटी छोटा व्यापार लोन कैसे मिलेगा?',
      ],
    },
    labels: {
      language: 'भाषा',
      textSize: 'अक्षर आकार',
      normalText: 'सामान्य',
      largeText: 'बड़ा',
      listenAnswer: 'सुनें',
      stopAudio: 'रोकें',
      loadingAudio: 'आवाज़ तैयार हो रही है...',
      verifiedSources: 'प्रमाणित सरकारी स्रोत',
      prepareApp: 'आवेदन तैयार करें',
      checkEligibility: 'पात्रता जांचें',
      officialPortal: 'आधिकारिक पोर्टल',
      helpline: 'हेल्पलाइन',
    },
  },
  te: {
    code: 'te',
    nativeName: 'తెలుగు',
    englishName: 'Telugu',
    speechLocale: 'te-IN',
    nav: {
      voice: 'వాయిస్ డెస్క్',
      schemes: 'పథకాలు',
      eligibility: 'అర్హత తనిఖీ',
      applications: 'దరఖాస్తు & స్థితి',
      grievances: 'ఫిర్యాదు సహాయం',
      speakCta: 'మాట్లాడండి',
    },
    hero: {
      kicker: 'ప్రజా సేవా వాయిస్ డెస్క్ · ధృవీకరించబడిన ప్రభుత్వ పోర్టల్స్',
      headline: 'మీ గొంతు, మీ హక్కులు, మీ ప్రభుత్వ సేవలు.',
      subtitle:
        'మీ భాషలో సహజంగా మాట్లాడి ప్రభుత్వ పథకాలు తెలుసుకోండి, అర్హత పరిశీలించండి, పత్రాల జాబితా సిద్ధం చేసుకోండి మరియు ఫిర్యాదులను రూపొందించండి.',
      micStart: 'మాట్లాడటానికి నొక్కండి',
      micStop: 'వినడం ఆపండి',
      micListening: 'వింటున్నాను... స్పష్టంగా మాట్లాడండి',
      micTranscribing: 'మీ మాటను అర్థం చేసుకుంటున్నాను...',
      inputPlaceholder: 'ప్రభుత్వ పథకం లేదా సేవ గురించి మాట్లాడి లేదా టైప్ చేసి అడగండి...',
      sendButton: 'సహాయక్‌ని అడగండి',
      deepThinkingLabel: 'లోతైన విశ్లేషణ మోడ్',
      deepThinkingHint: 'క్లిష్టమైన అర్హత నియమాల కోసం Gemini 4 Carbon (High Thinking)',
      welcomeMessage:
        'నమస్కారం. నేను VoiceSahayak. మీ రాష్ట్రం, వృత్తి లేదా మీకు అవసరమైన సహాయం చెప్పండి—రైతు పథకాలు, ఆరోగ్య బీమా, పెన్షన్, ఇల్లు లేదా ఫిర్యాదు సహాయం.',
      samplePromptsHeading: 'మాట్లాడి అడగండి లేదా ఉదాహరణ ఎంచుకోండి',
      samplePrompts: [
        'నేను ఆంధ్రప్రదేశ్‌లో చిన్న రైతును. నాకు ఏ కేంద్ర మరియు రాష్ట్ర పథకాలు అందుబాటులో ఉన్నాయి?',
        'మా అమ్మ వయస్సు 67 సంవత్సరాలు. వృద్ధాప్య పెన్షన్ మరియు ఆయుష్మాన్ కార్డు ఎలా పొందాలి?',
        'నా PM-KISAN డబ్బులు జమ కాలేదు. ఫిర్యాదు ఎలా చేయాలి?',
        'చిన్న వీధి వ్యాపారం కోసం ప్రభుత్వ రుణం ఎలా తీసుకోవాలి?',
      ],
    },
    labels: {
      language: 'భాష',
      textSize: 'అక్షర పరిమాణం',
      normalText: 'సాధారణ',
      largeText: 'పెద్దది',
      listenAnswer: 'వినండి',
      stopAudio: 'ఆపండి',
      loadingAudio: 'వాయిస్ సిద్ధమవుతోంది...',
      verifiedSources: 'ధృవీకరించబడిన ప్రభుత్వ వనరులు',
      prepareApp: 'దరఖాస్తు సిద్ధం చేయండి',
      checkEligibility: 'అర్హత తనిఖీ',
      officialPortal: 'అధికారిక పోర్టల్',
      helpline: 'హెల్ప్‌లైన్',
    },
  },
  ta: {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    speechLocale: 'ta-IN',
    nav: {
      voice: 'குரல் உதவி',
      schemes: 'திட்டங்கள்',
      eligibility: 'தகுதி சரிபார்ப்பு',
      applications: 'விண்ணப்பம்',
      grievances: 'புகார் உதவி',
      speakCta: 'பேசத் தொடங்கு',
    },
    hero: {
      kicker: 'பொது சேவை குரல் மையம் · சரிபார்க்கப்பட்ட அரசு தகவல்கள்',
      headline: 'உங்கள் குரல், உங்கள் உரிமை, உங்கள் அரசு சேவைகள்.',
      subtitle:
        'உங்கள் மொழியில் பேசி அரசு நலத்திட்டங்களை அறியுங்கள், தகுதியை சரிபாருங்கள், ஆவணப் பட்டியலை தயார் செய்யுங்கள்.',
      micStart: 'பேச தட்டவும்',
      micStop: 'நிறுத்தவும்',
      micListening: 'கேட்கிறேன்... தெளிவாகப் பேசுங்கள்',
      micTranscribing: 'குரலை மாற்றுகிறது...',
      inputPlaceholder: 'அரசு திட்டம் அல்லது சேவை பற்றி கேளுங்கள்...',
      sendButton: 'கேளுங்கள்',
      deepThinkingLabel: 'ஆழமான ஆய்வு முறை',
      deepThinkingHint: 'சிக்கலான திட்டத் தகுதி ஆய்வுக்கான Gemini 4 Carbon (High Thinking)',
      welcomeMessage:
        'வணக்கம். நான் VoiceSahayak. உங்கள் மாநிலம், தொழில் அல்லது தேவையான அரசு சேவையைச் சொல்லுங்கள்.',
      samplePromptsHeading: 'பேசி கேளுங்கள் அல்லது உதாரணத்தைத் தேர்வுசெய்க',
      samplePrompts: [
        'நான் தமிழ்நாட்டில் சிறு விவசாயி. எனக்கு எந்த அரசு திட்டங்கள் கிடைக்கும்?',
        'என் தாய்க்கு 66 வயது. முதியோர் ஓய்வூதியம் மற்றும் மருத்துவ காப்பீடு எப்படி பெறுவது?',
        'சிறு தொழில் தொடங்க அரசு கடன் திட்டம் பற்றி சொல்லுங்கள்.',
      ],
    },
    labels: {
      language: 'மொழி',
      textSize: 'எழுத்து அளவு',
      normalText: 'சாதாரணம்',
      largeText: 'பெரியது',
      listenAnswer: 'கேட்கவும்',
      stopAudio: 'நிறுத்து',
      loadingAudio: 'குரல் தயாராகிறது...',
      verifiedSources: 'சரிபார்க்கப்பட்ட அரசு ஆதாரங்கள்',
      prepareApp: 'விண்ணப்பம் தயார் செய்',
      checkEligibility: 'தகுதி சரிபார்',
      officialPortal: 'அதிகாரப்பூர்வ தளம்',
      helpline: 'உதவி எண்',
    },
  },
  bn: {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    speechLocale: 'bn-IN',
    nav: {
      voice: 'ভয়েস ডেস্ক',
      schemes: 'প্রকল্প',
      eligibility: 'যোগ্যতা যাচাই',
      applications: 'আবেদন ও স্থিতি',
      grievances: 'অভিযোগ সহায়তা',
      speakCta: 'কথা বলুন',
    },
    hero: {
      kicker: 'জনসেবা ভয়েস ডেস্ক · যাচাইকৃত সরকারি পোর্টাল তথ্য',
      headline: 'আপনার কণ্ঠ, আপনার অধিকার, আপনার সরকারি পরিষেবা।',
      subtitle:
        'নিজের ভাষায় কথা বলে সরকারি প্রকল্প খুঁজুন, যোগ্যতা যাচাই করুন, নথির তালিকা তৈরি করুন এবং অভিযোগের খসড়া বানান।',
      micStart: 'কথা বলতে চাপুন',
      micStop: 'শোনা বন্ধ করুন',
      micListening: 'শুনছি... পরিষ্কার করে বলুন',
      micTranscribing: 'আপনার কথা লেখা হচ্ছে...',
      inputPlaceholder: 'যেকোনো সরকারি প্রকল্প বা পরিষেবা সম্পর্কে জিজ্ঞাসা করুন...',
      sendButton: 'জিজ্ঞাসা করুন',
      deepThinkingLabel: 'গভীর বিশ্লেষণ মোড',
      deepThinkingHint: 'জটিল যোগ্যতা ও প্রকল্প বিশ্লেষণের জন্য Gemini 4 Carbon (High Thinking)',
      welcomeMessage:
        'নমস্কার। আমি VoiceSahayak। আপনার রাজ্য, পেশা বা প্রয়োজনীয় সহায়তার কথা বলুন—কৃষক সহায়তা, স্বাস্থ্য বিমা, বার্ধক্য ভাতা বা অভিযোগ সহায়তা।',
      samplePromptsHeading: 'বলে জিজ্ঞাসা করুন বা একটি উদাহরণ বেছে নিন',
      samplePrompts: [
        'আমি একজন ক্ষুদ্র কৃষক। আমার পরিবারের জন্য কোন কোন সরকারি প্রকল্প আছে?',
        'আমার মায়ের বয়স ৬৭ বছর। বার্ধক্য পেনশন ও বিনামূল্যে চিকিৎসার কার্ড কীভাবে পাব?',
        'ছোট ব্যবসার জন্য সরকারি ঋণ কীভাবে আবেদন করব?',
      ],
    },
    labels: {
      language: 'ভাষা',
      textSize: 'লেখার আকার',
      normalText: 'সাধারণ',
      largeText: 'বড়',
      listenAnswer: 'শুনুন',
      stopAudio: 'থামান',
      loadingAudio: 'ভয়েস তৈরি হচ্ছে...',
      verifiedSources: 'যাচাইকৃত সরকারি উৎস',
      prepareApp: 'আবেদন প্রস্তুত করুন',
      checkEligibility: 'যোগ্যতা যাচাই',
      officialPortal: 'সরকারি পোর্টাল',
      helpline: 'হেল্পলাইন',
    },
  },
  mr: {
    code: 'mr',
    nativeName: 'मराठी',
    englishName: 'Marathi',
    speechLocale: 'mr-IN',
    nav: {
      voice: 'व्हॉइस डेस्क',
      schemes: 'योजना',
      eligibility: 'पात्रता तपासणी',
      applications: 'अर्ज व स्थिती',
      grievances: 'तक्रार मदत',
      speakCta: 'बोलून विचारा',
    },
    hero: {
      kicker: 'जनसेवा व्हॉइस डेस्क · प्रमाणित शासकीय पोर्टल माहिती',
      headline: 'तुमचा आवाज, तुमचे हक्क, तुमच्या शासकीय सेवा.',
      subtitle:
        'आपल्या भाषेत बोलून शासकीय योजना शोधा, पात्रता तपासा, आवश्यक कागदपत्रांची यादी तयार करा आणि तक्रार मसुदा बनवा.',
      micStart: 'बोलण्यासाठी दाबा',
      micStop: 'ऐकणे थांबवा',
      micListening: 'ऐकत आहे... स्पष्ट बोला',
      micTranscribing: 'तुमचा आवाज समजत आहे...',
      inputPlaceholder: 'कोणत्याही शासकीय योजनेबद्दल बोलून किंवा लिहून विचारा...',
      sendButton: 'सहायकाला विचारा',
      deepThinkingLabel: 'सखोल विश्लेषण मोड',
      deepThinkingHint: 'जटिल पात्रता आणि अनेक योजनांच्या विश्लेषणासाठी Gemini 4 Carbon (High Thinking)',
      welcomeMessage:
        'नमस्कार. मी VoiceSahayak आहे. तुमचे राज्य, व्यवसाय किंवा गरज सांगा—शेतकरी मदत, आरोग्य विमा, पेन्शन, घरकुल किंवा तक्रार नोंदणी.',
      samplePromptsHeading: 'बोलून विचारा किंवा उदाहरण निवडा',
      samplePrompts: [
        'मी महाराष्ट्रातील अल्पभूधारक शेतकरी आहे. मला कोणत्या सरकारी योजनांचा लाभ मिळेल?',
        'माझ्या आईचे वय ६६ वर्षे आहे. वृद्धापकाळ पेन्शन आणि आयुष्मान कार्ड कसे मिळेल?',
        'लाडकी बहीण योजना आणि महिला स्वयंरोजगार कर्ज याबद्दल माहिती द्या.',
      ],
    },
    labels: {
      language: 'भाषा',
      textSize: 'अक्षर आकार',
      normalText: 'सामान्य',
      largeText: 'मोठे',
      listenAnswer: 'ऐका',
      stopAudio: 'थांबवा',
      loadingAudio: 'आवाज तयार होत आहे...',
      verifiedSources: 'प्रमाणित शासकीय स्रोत',
      prepareApp: 'अर्ज तयार करा',
      checkEligibility: 'पात्रता तपासा',
      officialPortal: 'अधिकृत पोर्टल',
      helpline: 'हेल्पलाइन',
    },
  },
};

export const LANGUAGE_LIST: LanguagePack[] = [
  LANGUAGES.en,
  LANGUAGES.hi,
  LANGUAGES.te,
  LANGUAGES.ta,
  LANGUAGES.bn,
  LANGUAGES.mr,
];
