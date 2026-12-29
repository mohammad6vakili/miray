export type IranianBank = {
  id: string
  name: string
  aliases?: readonly string[]
  ibanCodes: readonly string[]
  cardPrefixes: readonly string[]
}

// The first IBAN code is the issuer's current code. Succeeding banks also
// recognize legacy codes. Digital brands share their issuer's identifiers.
// Sources and the SVG license are in apps/web/public/banks/NOTICE.txt.
export const iranianBanks: readonly IranianBank[] = [
  {
    id: 'melli',
    name: 'بانک ملی ایران',
    ibanCodes: ['017', '062', '080'],
    cardPrefixes: ['603799', '170019', '636214', '507677'],
    aliases: ['بانک ملی', 'بانک آینده', 'مؤسسه اعتباری نور', 'نور', 'بام'],
  },
  { id: 'mellat', name: 'بانک ملت', ibanCodes: ['012'], cardPrefixes: ['610433', '991975'] },
  { id: 'tejarat', name: 'بانک تجارت', ibanCodes: ['018'], cardPrefixes: ['627353', '585983'] },
  {
    id: 'saderat',
    name: 'بانک صادرات ایران',
    ibanCodes: ['019'],
    cardPrefixes: ['603769', '903769'],
    aliases: ['بانک صادرات', 'سپینو'],
  },
  {
    id: 'sepah',
    name: 'بانک سپه',
    ibanCodes: ['015', '063', '052', '065', '079', '073'],
    cardPrefixes: ['589210', '627381', '639599', '636949', '639370', '505801'],
    aliases: [
      'بانک انصار',
      'بانک قوامین',
      'بانک حکمت ایرانیان',
      'بانک مهر اقتصاد',
      'مؤسسه اعتباری کوثر',
      'کوثر',
      'امیدبانک',
    ],
  },
  { id: 'saman', name: 'بانک سامان', ibanCodes: ['056'], cardPrefixes: ['621986'] },
  {
    id: 'pasargad',
    name: 'بانک پاسارگاد',
    ibanCodes: ['057'],
    cardPrefixes: ['502229', '639347'],
    aliases: ['ویپاد', 'ویپاد پاسارگاد', 'ترابانک پاسارگاد'],
  },
  { id: 'parsian', name: 'بانک پارسیان', ibanCodes: ['054'], cardPrefixes: ['622106', '627884', '639194'] },
  { id: 'eghtesad-novin', name: 'بانک اقتصاد نوین', ibanCodes: ['055'], cardPrefixes: ['627412'] },
  { id: 'iran-zamin', name: 'بانک ایران زمین', ibanCodes: ['069'], cardPrefixes: ['505785'] },
  {
    id: 'postbank',
    name: 'پست بانک ایران',
    ibanCodes: ['021'],
    cardPrefixes: ['627760'],
    aliases: ['پست بانک'],
  },
  { id: 'tosee-taavon', name: 'بانک توسعه تعاون', ibanCodes: ['022'], cardPrefixes: ['502908'] },
  {
    id: 'edbi',
    name: 'بانک توسعه صادرات ایران',
    ibanCodes: ['020'],
    cardPrefixes: ['627648', '207177'],
    aliases: ['بانک توسعه صادرات'],
  },
  { id: 'khavarmianeh', name: 'بانک خاورمیانه', ibanCodes: ['078'], cardPrefixes: ['585947', '505809'] },
  { id: 'dey', name: 'بانک دی', ibanCodes: ['066'], cardPrefixes: ['502938'] },
  {
    id: 'refah',
    name: 'بانک رفاه کارگران',
    ibanCodes: ['013'],
    cardPrefixes: ['589463'],
    aliases: ['بانک رفاه'],
  },
  { id: 'sarmayeh', name: 'بانک سرمایه', ibanCodes: ['058'], cardPrefixes: ['639607'] },
  { id: 'sina', name: 'بانک سینا', ibanCodes: ['059'], cardPrefixes: ['639346'] },
  { id: 'shahr', name: 'بانک شهر', ibanCodes: ['061'], cardPrefixes: ['502806', '504706'] },
  { id: 'bim', name: 'بانک صنعت و معدن', ibanCodes: ['011'], cardPrefixes: ['627961'] },
  {
    id: 'resalat',
    name: 'بانک قرض‌الحسنه رسالت',
    ibanCodes: ['070'],
    cardPrefixes: ['504172'],
    aliases: ['بانک رسالت'],
  },
  {
    id: 'mehr-iran',
    name: 'بانک قرض‌الحسنه مهر ایران',
    ibanCodes: ['060'],
    cardPrefixes: ['606373'],
    aliases: ['بانک مهر ایران', 'بانکت'],
  },
  { id: 'karafarin', name: 'بانک کارآفرین', ibanCodes: ['053'], cardPrefixes: ['627488', '502910'] },
  { id: 'keshavarzi', name: 'بانک کشاورزی', ibanCodes: ['016'], cardPrefixes: ['603770', '639217'] },
  {
    id: 'gardeshgari',
    name: 'بانک گردشگری',
    ibanCodes: ['064'],
    cardPrefixes: ['505416', '505426'],
    aliases: ['توبانک'],
  },
  {
    id: 'markazi',
    name: 'بانک مرکزی',
    ibanCodes: ['010'],
    cardPrefixes: ['636795', '636797'],
    aliases: ['بانک مرکزی ایران', 'بانک مرکزی جمهوری اسلامی ایران'],
  },
  { id: 'maskan', name: 'بانک مسکن', ibanCodes: ['014'], cardPrefixes: ['628023'] },
  {
    id: 'iran-venezuela',
    name: 'بانک مشترک ایران و ونزوئلا',
    ibanCodes: ['095'],
    cardPrefixes: [],
    aliases: ['بانک ایران و ونزوئلا'],
  },
  {
    id: 'melal',
    name: 'مؤسسه اعتباری ملل',
    ibanCodes: ['075'],
    cardPrefixes: ['606256'],
    aliases: ['مؤسسه ملل', 'بانک ملل', 'ملل'],
  },
  {
    id: 'blubank',
    name: 'بلوبانک سامان',
    ibanCodes: ['056'],
    cardPrefixes: ['621986'],
    aliases: ['بلو', 'بلو بانک', 'بانک بلو', 'بلو سامان', 'blubank', 'blu'],
  },
  {
    id: 'bankino',
    name: 'بانکینو خاورمیانه',
    ibanCodes: ['078'],
    cardPrefixes: ['585947', '505809'],
    aliases: ['بانکینو', 'bankino'],
  },
]

function normalizeBankName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ؤ/g, 'و')
    .replace(/[آإأ]/g, 'ا')
    .replace(/^بانک\s+/, '')
    .replace(/[\s\u200c\u200dـ-]/gu, '')
}

export function findBank(name: string): IranianBank | undefined {
  const key = normalizeBankName(name)
  return iranianBanks.find(
    (bank) =>
      normalizeBankName(bank.name) === key || bank.aliases?.some((alias) => normalizeBankName(alias) === key),
  )
}
