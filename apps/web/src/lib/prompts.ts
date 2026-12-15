export interface TopicPromptDeck {
  topic: string;
  label: string;
  prompts: Array<{ en: string; ml: string }>;
  eitherOr: [string, string];
}

export const TOPIC_DECKS: TopicPromptDeck[] = [
  {
    topic: 'Chill Talk',
    label: 'Chill chat',
    prompts: [
      {
        en: 'What made your day today — even something tiny?',
        ml: 'ഇന്ന് നിങ്ങളെ സന്തോഷിപ്പിച്ച ഒരു ചെറിയ കാര്യം എന്താണ്?',
      },
      {
        en: 'Would you choose a rainy train ride or a sunny beach walk?',
        ml: 'മഴയത്തൊരു ട്രെയിൻ യാത്രയോ വെയിലുള്ളപ്പോൾ കടൽത്തീരത്ത് നടക്കുന്നതോ?',
      },
      {
        en: 'You have a completely free afternoon. What do you do first?',
        ml: 'ഒരു ഉച്ചയ്ക്ക് ചെയ്യാൻ ഒന്നുമില്ലെങ്കിൽ ആദ്യം എന്ത് ചെയ്യും?',
      },
      {
        en: 'What Kerala snack would you defend in a friendly debate?',
        ml: 'ഏത് പലഹാരത്തിന് വേണ്ടിയും നിങ്ങൾ സൗഹൃദപരമായി വാദിക്കും?',
      },
    ],
    eitherOr: ['Monsoon train', 'Beach walk'],
  },
  {
    topic: 'Films',
    label: 'Films',
    prompts: [
      {
        en: 'Describe a Malayalam or Indian film in three clues. Can they guess it?',
        ml: 'മൂന്ന് സൂചനകളിൽ ഒരു സിനിമ വിവരിക്കൂ. മറ്റേയാൾക്ക് ഊഹിക്കാമോ?',
      },
      {
        en: 'Which movie deserves a completely different ending?',
        ml: 'ഏത് സിനിമയുടെ അവസാനം മാറ്റാൻ നിങ്ങൾ ആഗ്രഹിക്കും?',
      },
      {
        en: 'Pick a comfort comedy for a rainy night. Why that one?',
        ml: 'മഴയുള്ള രാത്രിയിൽ കാണാൻ ഒരു തമാശപ്പടം പറയൂ. അതെന്തുകൊണ്ട്?',
      },
      {
        en: 'Would you rather direct a film or compose its background score?',
        ml: 'സിനിമ സംവിധാനം ചെയ്യണോ അതോ പാട്ടുകൾ ചിട്ടപ്പെടുത്തണോ?',
      },
    ],
    eitherOr: ['Direct a film', 'Write its music'],
  },
  {
    topic: 'Football',
    label: 'Football',
    prompts: [
      {
        en: 'Your team needs one last-minute goal. Who takes the kick?',
        ml: 'നിങ്ങളുടെ ടീമിന് അവസാന മിനിറ്റിൽ ഒരു ഗോൾ വേണം. ആര് കിക്ക് എടുക്കും?',
      },
      {
        en: 'Build a five-a-side turf team around one legendary player.',
        ml: 'ഒരു കളിക്കാരനെ കേന്ദ്രീകരിച്ച് അഞ്ചംഗ ടർഫ് ടീം തിരഞ്ഞെടുക്കൂ.',
      },
      {
        en: 'Would you rather score an injury-time winner or save a penalty?',
        ml: 'വിജയഗോൾ അടിക്കണോ അതോ പെനാൽറ്റി തടയണോ?',
      },
      {
        en: 'Which classic football jersey is your all-time favourite?',
        ml: 'നിങ്ങൾക്ക് ഏറ്റവും ഇഷ്ടപ്പെട്ട ഫുട്ബോൾ ജേഴ്സി ഏതാണ്?',
      },
    ],
    eitherOr: ['Score the winner', 'Save a penalty'],
  },
  {
    topic: 'Music',
    label: 'Music',
    prompts: [
      {
        en: 'What song would you put on first for a midnight bus ride?',
        ml: 'രാത്രി ബസ് യാത്രയിൽ ഏത് പാട്ട് കേൾക്കാനാണ് ഇഷ്ടം?',
      },
      {
        en: 'Choose the ideal song for the first heavy monsoon rain.',
        ml: 'ആദ്യ മഴയ്ക്ക് ചേരുന്ന ഒരു പാട്ട് തിരഞ്ഞെടുക്കൂ.',
      },
      {
        en: 'Would you rather catch an unplugged live band or a DJ night?',
        ml: 'ഒരു ബാൻഡിന്റെ ലൈവ് പരിപാടിയോ ഡിജെ നൈറ്റോ കൂടുതൽ ഇഷ്ടം?',
      },
      {
        en: 'What is one track on your playlist that you never skip?',
        ml: 'ഒരിക്കലും സ്കിപ്പ് ചെയ്യാത്ത നിങ്ങളുടെ ഇഷ്ട പാട്ട് ഏതാണ്?',
      },
    ],
    eitherOr: ['Live acoustic band', 'DJ night'],
  },
  {
    topic: 'English practice',
    label: 'English practice',
    prompts: [
      {
        en: 'Role-play ordering chai and snacks at a café in English, then swap!',
        ml: 'ഒരു കഫേയിൽ ഇംഗ്ലീഷിൽ ഓർഡർ ചെയ്യുന്നതായി അഭിനയിക്കാം, എന്നിട്ട് റോൾ മാറാം!',
      },
      {
        en: 'Describe your favourite street food in English without saying its name.',
        ml: 'പേര് പറയാതെ ഇഷ്ടപ്പെട്ട ഭക്ഷണം ഇംഗ്ലീഷിൽ വിവരിക്കൂ.',
      },
      {
        en: 'Describe your ideal Sunday in three crisp English sentences.',
        ml: 'മനോഹരമായ ഒരു ഞായറാഴ്ച മൂന്ന് ഇംഗ്ലീഷ് വാക്യങ്ങളിൽ വിവരിക്കൂ.',
      },
      {
        en: 'Teach each other one warm greeting or idiom from a language you love.',
        ml: 'നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ഭാഷയിലെ ഒരു പ്രയോഗം പരസ്പരം പഠിപ്പിക്കൂ.',
      },
    ],
    eitherOr: ['Café role-play', 'Word guessing'],
  },
];

export const GENERATED_ALIASES = [
  'Violet Fox',
  'Mango Sky',
  'Blue Kite',
  'Tiny Comet',
  'Mint Cloud',
  'Sunny Finch',
  'Kochi Owl',
  'Monsoon Breeze',
];

export function containsRestrictedContactInfo(text: string): boolean {
  const compact = text.normalize('NFKC').replace(/[\s()+-]/g, '');
  return /[0-9]{5}|@|https?:|www\.|\.(com|in|org|net)\b|whatsapp|telegram|instagram|\bupi\b/i.test(compact);
}

export function getTopicDeck(topicName: string): TopicPromptDeck {
  const normalized = topicName.toLowerCase();
  if (normalized.includes('film') || normalized.includes('movie')) return TOPIC_DECKS[1];
  if (normalized.includes('foot')) return TOPIC_DECKS[2];
  if (normalized.includes('music')) return TOPIC_DECKS[3];
  if (normalized.includes('english') || normalized.includes('language')) return TOPIC_DECKS[4];
  return TOPIC_DECKS[0];
}
