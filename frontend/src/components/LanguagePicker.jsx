import { useLanguage } from '../context/useLanguage';

function LanguageFlag({ language }) {
  return (
    <img
      src={language === 'km' ? '/flags/cambodia.webp' : '/flags/united-kingdom.webp'}
      alt=""
      aria-hidden="true"
    />
  );
}

function LanguagePicker() {
  const { language, setLanguage } = useLanguage();
  const nextLanguage = language === 'km' ? 'en' : 'km';
  const nextLanguageName = nextLanguage === 'km' ? 'ខ្មែរ' : 'English';

  return (
    <button
      className="theme-picker-control language-picker-control"
      type="button"
      aria-label={`ប្តូរទៅ ${nextLanguageName}`}
      title={`ប្តូរទៅ ${nextLanguageName}`}
      onClick={() => setLanguage(nextLanguage)}
    >
      <span className={`language-flag ${language === 'km' ? 'cambodia-flag' : ''}`}><LanguageFlag language={language} /></span>
    </button>
  );
}

export default LanguagePicker;
