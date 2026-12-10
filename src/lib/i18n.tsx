
import React, { createContext, forwardRef, useContext, useState } from 'react';
import { Text, TextInput } from 'react-native';

export const LANGUAGE_OPTIONS = [
  { code: 'en', value: 'en', label: 'English', nativeLabel: 'English', hint: 'Default / International' },
  { code: 'hi', value: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', hint: 'भारत / India' },
  { code: 'bn', value: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', hint: 'পশ্চিমবঙ্গ / West Bengal' },
  { code: 'te', value: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', hint: 'ఆంధ్రప్రదేశ్ & తెలంగాణ' },
  { code: 'mr', value: 'mr', label: 'Marathi', nativeLabel: 'मराठी', hint: 'महाराष्ट्र / Maharashtra' },
  { code: 'ta', value: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', hint: 'தமிழ்நாடு / Tamil Nadu' },
  { code: 'ur', value: 'ur', label: 'Urdu', nativeLabel: 'اردو', hint: 'اردو زبان' },
  { code: 'gu', value: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', hint: 'ગુજરાત / Gujarat' },
  { code: 'kn', value: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', hint: 'ಕರ್ನಾಟಕ / Karnataka' },
  { code: 'pa', value: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', hint: 'ਪੰਜਾਬ / Punjab' },
  { code: 'bho', value: 'bho', label: 'Bhojpuri', nativeLabel: 'भोजपुरी', hint: 'बिहार व पूर्वांचल' },
  { code: 'ml', value: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', hint: 'കേരളം / Kerala' },
  { code: 'or', value: 'or', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', hint: 'ଓଡ଼ିଶା / Odisha' },
  { code: 'as', value: 'as', label: 'Assamese', nativeLabel: 'অসমীয়া', hint: 'অসম / Assam' },
];

const TRANSLATIONS: Record<string, Record<string, string>> = {
  hi: {
    Home: 'होम',
    Friends: 'मित्र',
    Inbox: 'इनबॉक्स',
    Profile: 'प्रोफ़ाइल',
    Settings: 'सेटिंग्स',
    Language: 'भाषा',
    'App Language': 'ऐप की भाषा',
    'Choose your preferred language': 'अपनी पसंदीदा भाषा चुनें',
    'Search language...': 'भाषा खोजें...',
    'Current Language': 'वर्तमान भाषा',
    'All Languages': 'सभी भाषाएँ',
    Follow: 'फॉलो',
    Following: 'फॉलोइंग',
    Followers: 'फॉलोअर्स',
    Likes: 'लाइक्स',
    Comments: 'टिप्पणियां',
    Share: 'शेयर',
    Save: 'सेव',
    'Original Audio': 'ओरिजिनल ऑडियो',
    'Oops!': 'ओह!',
    "This screen doesn't exist.": 'यह स्क्रीन मौजूद नहीं है।',
    'Go to home screen!': 'होम स्क्रीन पर जाएं!',
    Search: 'खोजें',
    'Search creators, videos': 'क्रिएटर्स, वीडियो खोजें',
    Monetization: 'कमाई / मोनेटाइजेशन',
    'Total Earnings': 'कुल कमाई',
    Payouts: 'पेआउट',
    withdrawal: 'निकासी',
    'Edit Profile': 'प्रोफ़ाइल बदलें',
    'Help & Support': 'मदद और सहायता',
    'Privacy': 'गोपनीयता',
    'Log out': 'लॉग आउट',
    Delete: 'हटाएं',
    Cancel: 'रद्द करें',
    Close: 'बंद करें',
    'Language Changed': 'भाषा बदल गई',
    'Your app language has been updated.': 'ऐप की भाषा सफलतापूर्वक अपडेट हो गई है।',
  },
  bho: {
    Home: 'होम',
    Friends: 'दोस्त',
    Inbox: 'इनबॉक्स',
    Profile: 'प्रोफ़ाइल',
    Settings: 'सेटिंग्स',
    Language: 'भाषा',
    'App Language': 'ऐप के भाषा',
    'Choose your preferred language': 'अपन पसंद के भाषा चुनीं',
    'Search language...': 'भाषा खोजीं...',
    'Current Language': 'अभी के भाषा',
    'All Languages': 'सभ भाषा',
    Follow: 'फॉलो',
    Following: 'फॉलोइंग',
    Followers: 'फॉलोअर्स',
    Likes: 'पसंद',
    Comments: 'टिप्पणी',
    Share: 'शेयर',
    Save: 'सेव',
    Monetization: 'कमाई',
    'Total Earnings': 'कुल कमाई',
    'Language Changed': 'भाषा बदल गइल',
    'Your app language has been updated.': 'ऐप के भाषा अपडेट हो गइल बा।',
  },
};

export const translateText = (text: any, language = 'en'): string => {
  if (typeof text !== 'string') return text ? String(text) : '';
  if (language === 'en') return text;
  const langTable = TRANSLATIONS[language];
  if (langTable && langTable[text]) return langTable[text];
  return text;
};

const LanguageContext = createContext<{
  language: string;
  setLanguage: (lang: string) => Promise<void>;
}>({
  language: 'en',
  setLanguage: async () => {},
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState(() => {
    try {
      return localStorage.getItem('@masti_app_language') || 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = async (lang: string) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('@masti_app_language', lang);
    } catch {}
  };

  return <LanguageContext.Provider value={{ language, setLanguage }}>{children}</LanguageContext.Provider>;
};

export const useAppLanguage = () => useContext(LanguageContext);

export const LocalizedText: React.FC<any> = ({ children, ...props }) => {
  const { language } = useAppLanguage();
  let content = children;
  if (typeof children === 'string') content = translateText(children, language);
  return <Text {...props}>{content}</Text>;
};

export const LocalizedTextInput = forwardRef<any, any>(({ placeholder, style, ...props }, ref) => {
  const { language } = useAppLanguage();
  const localizedPlaceholder = placeholder ? translateText(placeholder, language) : placeholder;
  return (
    <TextInput
      ref={ref}
      placeholderTextColor="#888"
      {...props}
      style={[
        {
          color: '#111',
          outlineStyle: 'none',
          outlineWidth: 0,
        } as any,
        style,
      ]}
      placeholder={localizedPlaceholder}
    />
  );
});

LocalizedTextInput.displayName = 'LocalizedTextInput';
