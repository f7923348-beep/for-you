(() => {
  'use strict';

  const GARDEN_CONTENT = Object.freeze({
    intro: {
      title: 'A Garden of Little Reminders',
      subtitle: 'For every feeling, a gentle reminder.',
      supporting: 'A little space to breathe.',
      cta: 'ENTER THE GARDEN'
    },

    feelings: [
      {
        id: 'heavy-heart',
        label: 'Heavy Heart',
        icon: '❀',
        quranId: '64:11',
        reflection: 'When life feels unusually heavy, trust that nothing arrives without permission, and Allah can steady a tired heart even inside hard days.',
        poetry: {
          title: 'Quiet Weight',
          en: 'Some days arrive without a sound,\nand carry more than words can hold.\nStill, underneath the quiet ground,\nthe smallest seeds begin to fold\ntheir way toward a softer light\nthat waits beyond the longest night.',
          ta: 'சில நாட்கள் ஓசையின்றி வருகின்றன,\nவார்த்தைகள் தாங்க முடியாத பாரத்துடன்.\nஆனாலும் அமைதியான மண்ணுக்குக் கீழே,\nசிறிய விதைகளும் மென்மையான\nவெளிச்சத்தைத் தேடி வளர்கின்றன.'
        },
        motivation: {
          title: 'One Breath at a Time',
          en: 'You do not have to carry everything at once. Take one honest breath, do the next small good thing, and let the rest rest in Allah’s care.',
          ta: 'எல்லாவற்றையும் ஒரே நேரத்தில் சுமக்கத் தேவையில்லை. ஒரு அமைதியான மூச்சு எடுங்கள்; அடுத்த சிறிய நல்ல செயலைச் செய்யுங்கள்; மீதியை அல்லாஹ்விடம் விட்டுவிடுங்கள்.'
        }
      },
      {
        id: 'worried-mind',
        label: 'Worried Mind',
        icon: '✿',
        quranId: '13:28',
        reflection: 'A racing mind rarely settles through more worry. Even a few quiet moments of remembrance can soften the noise inside.',
        poetry: {
          title: 'After the Storm of Thought',
          en: 'Thoughts run fast like evening wind,\nchasing doors not opened yet.\nPause a while and look within—\npeace is not a race to win,\nit is a quiet lamp you light\nwhen questions crowd a restless night.',
          ta: 'எண்ணங்கள் மாலைக் காற்றைப் போல ஓடுகின்றன,\nஇன்னும் திறக்காத கதவுகளைத் தேடி.\nஒரு கணம் நின்று அமைதியாக இருங்கள்—\nஅமைதி என்பது ஓடி வெல்லும் பந்தயமல்ல,\nஅது இதயத்தில் ஏற்றும் ஒரு அமைதியான விளக்கு.'
        },
        motivation: {
          title: 'Let Tomorrow Wait',
          en: 'Most of what worries you tonight is asking for strength you only receive on the day it actually arrives. Stay gentle with today.',
          ta: 'இன்றிரவு உங்களைக் கவலைப்படுத்தும் பல விஷயங்களுக்கு, அவை வரும் நாளில் உங்களுக்குத் தேவையான வலிமை கிடைக்கும். இன்றைய நாளில் அமைதியாக இருங்கள்.'
        }
      },
      {
        id: 'lonely-heart',
        label: 'Lonely Heart',
        icon: '✾',
        quranId: '2:186',
        reflection: 'Even in rooms where no one notices what you feel, you are never unheard. Every sincere whisper reaches closer than we realize.',
        poetry: {
          title: 'Unheard Whispers',
          en: 'Not every ache can find a friend\nwho knows the way it feels to stay.\nYet even where the hallways end,\nyour quiet prayers are never stray—\nspoken low or held inside,\nnot a single word can hide.',
          ta: 'எல்லா வலிகளையும் புரிந்துகொள்ள\nஎப்போதும் அருகில் ஒருவர் இருப்பதில்லை.\nஆனாலும் உங்கள் அமைதியான பிரார்த்தனைகள்\nஎப்போதும் வீணாவதில்லை—\nமனதில் இருந்தாலும் சரி, உதட்டில் வந்தாலும் சரி,\nஅவை கேட்கப்படுகின்றன.'
        },
        motivation: {
          title: 'You Are Seen',
          en: 'Being alone for a moment does not mean being forgotten. Make a small dua right where you are, even if it is only two words.',
          ta: 'ஒரு கணம் தனிமையாக இருப்பது மறக்கப்பட்டதாக அர்த்தமல்ல. நீங்கள் இருக்கும் இடத்திலிருந்தே ஒரு சிறிய துஆ கேளுங்கள்.'
        }
      },
      {
        id: 'hopeful-soul',
        label: 'Hopeful Soul',
        icon: '❁',
        quranId: '39:53-54',
        reflection: 'Hope is never foolish when it leans on Allah’s mercy. No past mistake closes the door to turning back and beginning again.',
        poetry: {
          title: 'Morning Door',
          en: 'The sky remembers how to clear\nno matter how the clouds have stayed.\nNew mornings never disappear,\nthey wait until the shadows fade—\nand mercy opens wider still\nthan every doubt upon the hill.',
          ta: 'மேகங்கள் எவ்வளவு நேரம் நின்றாலும்,\nவானம் தெளிவாகத் திரும்பும்.\nபுதிய காலைகள் எப்போதும் மறைவதில்லை,\nநிழல்கள் மறையும் வரை காத்திருக்கின்றன—\nகருணையின் கதவு எப்போதும் திறந்தே இருக்கிறது.'
        },
        motivation: {
          title: 'Begin Again Gently',
          en: 'You are allowed to start fresh without dragging yesterday’s regret behind you. Keep your hope grounded in good intentions and mercy.',
          ta: 'நேற்றைய வருத்தங்களை சுமக்காமல் மீண்டும் புதிதாகத் தொடங்கலாம். நல்ல எண்ணத்திலும் கருணையிலும் உங்கள் நம்பிக்கையை வைத்திருங்கள்.'
        }
      },
      {
        id: 'patient-heart',
        label: 'Patient Heart',
        icon: '❃',
        quranId: '2:153',
        reflection: 'Patience is not pretending nothing hurts. It is staying steady and leaning on prayer while trusting that you are never walking through it alone.',
        poetry: {
          title: 'Quiet Roots',
          en: 'No flower rushes into spring,\nno river skips its winding bend.\nThe quiet days are practicing\nthe steady strength you’ll need again—\nfor roots grow deepest out of sight\nbefore a bloom can greet the light.',
          ta: 'எந்தப் பூவும் வசந்தத்தை அவசரமாக அழைப்பதில்லை,\nஎந்த நதியும் தன் வளைவுகளைத் தவிர்ப்பதில்லை.\nஅமைதியான நாட்கள் உங்களுக்குத் தேவையான\nவலிமையை உள்ளுக்குள் வளர்க்கின்றன.'
        },
        motivation: {
          title: 'Strength in Stillness',
          en: 'Slow progress is still progress. Take care of your prayers, protect your peace, and trust the pace at which things are unfolding.',
          ta: 'மெதுவான முன்னேற்றமும் முன்னேற்றம்தான். உங்கள் தொழுகையையும் மன அமைதியையும் பாதுகாத்துக் கொள்ளுங்கள்.'
        }
      },
      {
        id: 'grateful-heart',
        label: 'Grateful Heart',
        icon: '❋',
        quranId: '14:7',
        reflection: 'Gratitude notices the quiet blessings that are easy to walk past—warm tea, good health, kind memories, and another morning given.',
        poetry: {
          title: 'Small Mercies',
          en: 'We often look for something grand\nto count as joy along the way,\nforgetting gifts within our hand:\na gentle breeze, a quiet day,\na laugh that stayed inside the heart\nand made the ordinary bright.',
          ta: 'மகிழ்ச்சியை எப்போதும் பெரிய விஷயங்களில்\nதேடுகிறோம் நாம்.\nஆனால் கையில் இருக்கும் சிறிய அருட்கொடைகள்—\nஒரு மென்மையான காற்று, ஒரு அமைதியான நாள்,\nமனதில் தங்கிய ஒரு சிரிப்பு—\nஇவைதான் வாழ்வை ஒளிரச் செய்கின்றன.'
        },
        motivation: {
          title: 'Count the Good',
          en: 'Pause and name three small good things from today. Gratitude turns what is already here into enough—and opens the heart to more.',
          ta: 'இன்றைய மூன்று சிறிய நல்ல விஷயங்களை நினைத்து நன்றி சொல்லுங்கள். நன்றி உள்ளம் இருப்பதை போதுமானதாக்கி, மேலும் நன்மையைத் திறக்கும்.'
        }
      }
    ],

    chapters: [
      {
        id: 'past',
        title: 'Past',
        icon: '⧗',
        theme: 'Memories, lessons, growth and gratitude.',
        quranId: '39:53-54',
        reflection: 'Every season behind you shaped something wiser and kinder in you. Leave regret behind, keep the lessons, and trust in Allah’s mercy.'
      },
      {
        id: 'present',
        title: 'Present',
        icon: '☀',
        theme: 'Remembrance, patience and gratitude.',
        quranId: '13:28',
        reflection: 'This moment right here is where your peace lives. Slow down, remember Allah, and honour the small blessings sitting right in front of you.'
      },
      {
        id: 'future',
        title: 'Future',
        icon: '✦',
        theme: 'Hope, good intentions and tawakkul.',
        quranId: '3:159',
        reflection: 'Step forward with gentle effort and honest intentions. Once you decide and do your best, place your full trust in Allah.'
      }
    ],

    alwaysReminders: [
      {
        id: 'peace',
        title: 'Finding Peace',
        quranId: '13:28',
        reflection: 'Whenever the world gets loud, return to remembrance—peace starts inside the heart.'
      },
      {
        id: 'ease',
        title: 'Ease With Hardship',
        quranId: '94:5-6',
        reflection: 'Hardship never owns the whole story; ease is woven right alongside it.'
      },
      {
        id: 'dua',
        title: 'Making Dua',
        quranId: '2:186',
        reflection: 'No dua is too small or too late. Ask honestly and leave the answer with Him.'
      },
      {
        id: 'patience',
        title: 'Patience',
        quranId: '2:153',
        reflection: 'Steady patience and sincere prayer keep you anchored through every waiting season.'
      },
      {
        id: 'hope',
        title: 'Hope and Mercy',
        quranId: '39:53-54',
        reflection: 'Mercy is always wider than any mistake. Never close the door on turning back.'
      },
      {
        id: 'gratitude',
        title: 'Gratitude',
        quranId: '14:7',
        reflection: 'A thankful heart sees light even in ordinary days and invites quiet increase.'
      }
    ],

    // Easily editable personal birthday letter (exact approved copy)
    birthdayLetter: {
      heading: 'A Little Journey Through Memories',
      sealLabel: 'Open the Letter',
      salutation: 'A note for your birthday',
      paragraphs: [
        'Sometimes, I feel like life is a long train journey...',
        'People come aboard and sit beside us for a while. We talk, we laugh, we share little things, and before we realise it, those moments slowly become memories.',
        'But not everyone travels with us all the way.',
        'One day, our stations may be different. I don’t know where life will take each of us or how long our journeys will continue side by side.',
        'And that’s why I made this little website — as a way of saying a few things I don’t always say out loud.',
        'Thank you for everything. Don’t ask why. :)',
        'I’m glad our paths crossed, and I’ll always be grateful for the memories.',
        'May this year bring you the good things you dream of — and even more.',
        'Once again, wishing you the happiest birthday, Ayesha! 🌼'
      ]
    },

    birthdayReminders: [
      { id: 'bday-ease', title: 'A Reminder of Ease', quranId: '94:6', showContext: false },
      { id: 'bday-hereafter', title: 'A Reminder of Perspective', quranId: '93:4', showContext: true }
    ],

    journal: {
      heading: 'A Page Just for You',
      subtitle: 'Not every thought needs to be shared. Some just need a place to rest.',
      intro: [
        'This is your own little journal.',
        'You can write about your day, something that made you smile, a worry you want to let go of, a dua, or a hope for tomorrow.',
        'You do not have to write anything. This page is optional and belongs to you.'
      ],
      prompts: [
        'Something I’m thankful for today...',
        'Something I wish to make dua for...',
        'Today, something made me smile...',
        'One thing I want to remember...',
        'A hope I have for tomorrow...'
      ],
      privacy: [
        'Your notes are stored in this browser on this device. They are not sent to your friend or uploaded to a server.',
        'Anyone with access to this browser profile may be able to read them. Clearing browser data may remove them.',
        'This is not encrypted storage.'
      ],
      openButton: 'I understand — Open my journal.'
    },

    closing: {
      mainLine: 'May you always find light,\neven on your quietest days.',
      subLine: 'May Allah bless your journey with goodness, guidance, patience and barakah.'
    }
  });

  window.GARDEN_CONTENT = GARDEN_CONTENT;
})();
