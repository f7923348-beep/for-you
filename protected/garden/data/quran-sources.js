(() => {
  'use strict';

  const QURAN_SOURCES = Object.freeze({
    '64:11': {
      id: '64:11',
      surah: 'Surah At-Taghabun',
      ayah: '64:11',
      reference: 'Surah At-Taghabun 64:11',
      arabic: 'مَا أَصَابَ مِنْ مُصِيبَةٍ إِلَّا بِإِذْنِ اللَّهِ ۗ وَمَنْ يُؤْمِنْ بِاللَّهِ يَهْدِ قَلْبَهُ ۚ وَاللَّهُ بِكُلِّ شَيْءٍ عَلِيمٌ',
      english: 'No calamity befalls anyone except by Allah’s Will. And whoever has faith in Allah, He will rightly guide their hearts through adversity. And Allah has perfect knowledge of all things.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: 'நிகழும் நிகழ்ச்சியெல்லாம் அல்லாஹ்வின் அனுமதி கொண்டேயல்லாமல் (வேறு) இல்லை; மேலும், எவர் அல்லாஹ்வின் மீது ஈமான் கொள்கிறாரோ, அவருடைய இருதயத்தை அவன் நேர்வழியில் செலுத்துகிறான் - அல்லாஹ் ஒவ்வொரு பொருளையும் நன்கறிந்தவன்.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/at-taghabun/11',
      tamilUrl: 'https://quran.com/at-taghabun/11/translations/ta'
    },

    '13:28': {
      id: '13:28',
      surah: 'Surah Ar-Ra’d',
      ayah: '13:28',
      reference: 'Surah Ar-Ra’d 13:28',
      arabic: 'الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُمْ بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
      english: 'Those who have believed and whose hearts find comfort in the remembrance of Allah. Surely in the remembrance of Allah do hearts find comfort.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: '(நேர் வழி பெறும்) அவர்கள் எத்தகையோரென்றால், அவர்கள் தாம் (முற்றிலும்) ஈமான் கொண்டவர்கள்; மேலும், அல்லாஹ்வை நினைவு கூர்வதால் அவர்களுடைய இதயங்கள் அமைதி பெறுகின்றன; அல்லாஹ்வை நினைவு கூர்வது கொண்டுதான் இதயங்கள் அமைதி பெறுகின்றன என்பதை அறிந்து கொள்க!',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/ar-rad/28',
      tamilUrl: 'https://quran.com/ar-rad/28/translations/ta'
    },

    '2:186': {
      id: '2:186',
      surah: 'Surah Al-Baqarah',
      ayah: '2:186',
      reference: 'Surah Al-Baqarah 2:186',
      arabic: 'وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ ۖ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ ۖ فَلْيَسْتَجِيبُوا لِي وَلْيُؤْمِنُوا بِي لَعَلَّهُمْ يَرْشُدُونَ',
      english: 'When My servants ask you (O Prophet) about Me: I am truly near. I respond to one’s prayer when they call upon Me. So let them respond with obedience to Me and believe in Me, perhaps they will be guided to the Right Way.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: '(நபியே!) என் அடியார்கள் என்னைப்பற்றி உம்மிடம் கேட்டால்; "நிச்சயமாக நான் சமீபமாகவே இருக்கிறேன்; பிரார்த்தனை செய்பவரின் பிரார்த்தனைக்கு அவர் பிரார்த்தித்தால் விடையளிக்கிறேன்; அவர்கள் என்னிடமே (பிரார்த்தித்துக்) கேட்கட்டும்; என்னை நம்பட்டும். அப்பொழுது அவர்கள் நேர்வழியை அடைவார்கள்" என்று கூறுவீராக.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/al-baqarah/186',
      tamilUrl: 'https://quran.com/al-baqarah/186/translations/ta'
    },

    '39:53-54': {
      id: '39:53-54',
      surah: 'Surah Az-Zumar',
      ayah: '39:53–54',
      reference: 'Surah Az-Zumar 39:53–54',
      arabic: 'قُلْ يَا عِبَادِيَ الَّذِينَ أَسْرَفُوا عَلَىٰ أَنفُسِهِمْ لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ ۚ إِنَّ اللَّهَ يَغْفِرُ الذُّنُوبَ جَمِيعًا ۚ إِنَّهُ هُوَ الْغَفُورُ الرَّحِيمُ ﴿٥٣﴾ وَأَنِيبُوا إِلَىٰ رَبِّكُمْ وَأَسْلِمُوا لَهُ مِن قَبْلِ أَن يَأْتِيَكُمُ الْعَذَابُ ثُمَّ لَا تُنصَرُونَ ﴿٥٤﴾',
      english: 'Say, (O Prophet, that Allah says,) “O My servants who have exceeded the limits against their souls! Do not lose hope in Allah’s mercy, for Allah certainly forgives all sins. He is indeed the All-Forgiving, Most Merciful. Turn to your Lord in repentance, and fully submit to Him before the punishment reaches you, for then you will not be helped.”',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: '"என் அடியார்களே! (உங்களில்) எவரும் வரம்பு மீறி தமக்குத்தாமே தீங்கிழைத்துக் கொண்ட போதிலும், அல்லாஹ்வுடைய ரஹ்மத்தில் அவர் நம்பிக்கையிழக்க வேண்டாம் - நிச்சயமாக அல்லாஹ் பாவங்கள் யாவையும் மன்னிப்பான் - நிச்சயமாக அவன் மிக்க மன்னிப்பவன்; மிக்கக் கருணையுடையவன்" (என்று நான் கூறியதை நபியே!) நீர் கூறுவீராக. ஆகவே (மனிதர்களே!) உங்களுக்கு வேதனை வரும் முன்னரே நீங்கள், உங்கள் இறைவன் பால் திரும்பி, அவனுக்கே முற்றிலும் வழிபடுங்கள்; (வேதனை வந்துவிட்டால்) பின்பு நீங்கள் உதவி செய்யப்பட மாட்டீர்கள்.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/az-zumar/53-54',
      tamilUrl: 'https://quran.com/az-zumar/53/translations/ta'
    },

    '2:153': {
      id: '2:153',
      surah: 'Surah Al-Baqarah',
      ayah: '2:153',
      reference: 'Surah Al-Baqarah 2:153',
      arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
      english: 'O believers! Seek help in patience and prayer. Indeed, Allah is with those who endure patiently.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: 'நம்பிக்கை கொண்டோரே! பொறுமையுடனும், தொழுகையுடனும் (இறைவனிடம்) உதவி தேடுங்கள்; நிச்சயமாக அல்லாஹ் பொறுமையுடையவர்களுடன் இருக்கிறான்.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/al-baqarah/153',
      tamilUrl: 'https://quran.com/al-baqarah/153/translations/ta'
    },

    '14:7': {
      id: '14:7',
      surah: 'Surah Ibrahim',
      ayah: '14:7',
      reference: 'Surah Ibrahim 14:7',
      arabic: 'وَإِذْ تَأَذَّنَ رَبُّكُمْ لَئِنْ شَكَرْتُمْ لَأَزِيدَنَّكُمْ ۖ وَلَئِنْ كَفَرْتُمْ إِنَّ عَذَابِي لَشَدِيدٌ',
      english: 'And remember when your Lord proclaimed, “If you are grateful, I will certainly give you more. But if you are ungrateful, surely My punishment is severe.”',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: '"(இதற்காக எனக்கு) நீங்கள் நன்றி செலுத்தினால், உங்களுக்கு நிச்சயமாக நான் (என்னருளை) அதிகமாக்குவேன்; (அவ்வாறில்லாது) நீங்கள் மாறு செய்தீர்களானால் நிச்சயமாக என்னுடைய வேதனை மிகக் கடுமையானதாக இருக்கும்" என்று உங்களுக்கு இறைவன் அறிக்கை இட்டதையும் (நினைவு கூறுங்கள்).',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/ibrahim/7',
      tamilUrl: 'https://quran.com/ibrahim/7/translations/ta'
    },

    '3:159': {
      id: '3:159',
      surah: 'Surah Ali ‘Imran',
      ayah: '3:159',
      reference: 'Surah Ali ‘Imran 3:159',
      arabic: 'فَبِمَا رَحْمَةٍ مِنَ اللَّهِ لِنْتَ لَهُمْ ۖ وَلَوْ كُنْتَ فَظًّا غَلِيظَ الْقَلْبِ لَانْفَضُّوا مِنْ حَوْلِكَ ۖ فَاعْفُ عَنْهُمْ وَاسْتَغْفِرْ لَهُمْ وَشَاوِرْهُمْ فِي الْأَمْرِ ۖ فَإِذَا عَزَمْتَ فَتَوَكَّلْ عَلَى اللَّهِ ۚ إِنَّ اللَّهَ يُحِبُّ الْمُتَوَكِّلِينَ',
      english: 'It is out of Allah’s mercy that you (O Prophet) have been lenient with them. Had you been cruel or hard-hearted, they would have certainly abandoned you. So pardon them, ask Allah’s forgiveness for them, and consult with them in conducting matters. Once you make a decision, put your trust in Allah. Surely Allah loves those who trust in Him.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: 'அல்லாஹ்வுடைய ரஹ்மத்தின் காரணமாகவே நீர் அவர்களிடம் மென்மையாக (கனிவாக) நடந்து கொள்கிறீர்; (சொல்லில்) நீர் கடுகடுப்பானவராகவும், கடின சித்தமுடையவராகவும் இருந்திருப்பீரானால், அவர்கள் உம் சமூகத்தை விட்டும் ஓடிப்போயிருப்பார்கள்; எனவே அவர்களின் (பிழைகளை) அலட்சியப்படுத்திவிடுவீராக; அவ்வாறே அவர்களுக்காக மன்னிப்புத் தேடுவீராக; தவிர, சகல காரியங்களிலும் அவர்களுடன் கலந்தாலோசனை செய்யும்; பின்னர் (அவை பற்றி) நீர் முடிவு செய்து விட்டால் அல்லாஹ்வின் மீதே பொறுப்பேற்படுத்துவீராக! - நிச்சயமாக அல்லாஹ் தன் மீது பொறுப்பேற்படுத்துவோரை நேசிக்கின்றான்.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/ali-imran/159',
      tamilUrl: 'https://quran.com/ali-imran/159/translations/ta'
    },

    '94:5-6': {
      id: '94:5-6',
      surah: 'Surah Ash-Sharh',
      ayah: '94:5–6',
      reference: 'Surah Ash-Sharh 94:5–6',
      arabic: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ﴿٥﴾ إِنَّ مَعَ الْعُسْرِ يُسْرًا ﴿٦﴾',
      english: 'So, surely with hardship comes ease. Surely with that hardship comes more ease.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: 'நிச்சயமாக சிரமத்துடன் சௌகரியம் இருக்கிறது. நிச்சயமாக சிரமத்துடன் சௌகரியம் இருக்கிறது.',
      tamilAttribution: 'Jan Trust Foundation',
      url: 'https://quran.com/ash-sharh/5-6',
      tamilUrl: 'https://quran.com/ash-sharh/5/translations/ta'
    },

    '94:6': {
      id: '94:6',
      surah: 'Surah Ash-Sharh',
      ayah: '94:6',
      reference: 'Surah Ash-Sharh 94:6',
      arabic: 'إِنَّ مَعَ الْعُسْرِ يُسْرًا',
      english: 'Surely with that hardship comes more ease.',
      englishAttribution: 'Dr. Mustafa Khattab, The Clear Quran',
      tamil: 'நிச்சயமாக துன்பத்துடன் இன்பம் இருக்கிறது.',
      tamilAttribution: 'Tamil translation provided for this birthday reminder',
      url: 'https://quran.com/ash-sharh/6',
      tamilUrl: 'https://quran.com/ash-sharh/6/translations/ta'
    },

    '93:4': {
      id: '93:4',
      surah: 'Surah Ad-Duha',
      ayah: '93:4',
      reference: 'Surah Ad-Duha 93:4',
      arabic: 'وَلَلْآخِرَةُ خَيْرٌ لَّكَ مِنَ الْأُولَىٰ',
      english: 'And the Hereafter is better for you than the first [life].',
      englishAttribution: 'Saheeh International (Quran.com)',
      tamil: 'மேலும் பிந்தியது (மறுமை) முந்தியதை (இம்மையை) விட உமக்கு மேலானதாகும்.',
      tamilAttribution: 'Tamil translation provided for this birthday reminder',
      contextNote: 'This verse was revealed as comfort to Prophet Muhammad ﷺ and speaks specifically about the Hereafter being better than this worldly life — it is a timeless reminder of perspective, not a promise about a specific worldly year.',
      url: 'https://quran.com/ad-duhaa/4',
      tamilUrl: 'https://quran.com/ad-duhaa/4/translations/ta'
    }
  });

  window.GARDEN_QURAN_SOURCES = QURAN_SOURCES;
})();
