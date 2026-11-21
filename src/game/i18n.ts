import { ControlSlotId } from './controlsLayout';
import { RuneType, SpellAugment, SpellShape } from './types';

export type Language = 'en' | 'ar';

const LANG_STORAGE_KEY = 'sanctum_lang_v1';

export function loadLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

export function saveLanguage(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  applyDocumentLanguage(lang);
}

export function applyDocumentLanguage(lang: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export const STRINGS = {
  en: {
    // Title Screen
    appTitleUpper: 'SHATTERED',
    appTitleLower: 'SANCTUM',
    subtitle: 'First-Person Spellweaving PvP · Destructible Stone · Offline Wi-Fi LAN',
    enterDuel: 'Enter Duel',
    lanArena: 'Wi-Fi LAN Arena',
    grimoireForge: 'Grimoire Forge',
    controls: 'Controls',
    languageToggle: 'العربية',
    touchHint: 'Drag anywhere to aim · Hold Cast to charge & aim · Tap Controls above to customize',
    desktopHint:
      'WASD Move · LMB Cast (Hold Charge) · RMB / F Parry · Shift Blink · 1–3 Spells · Q/E Weave · Esc Pause',
    muteAudio: 'Mute audio',
    unmuteAudio: 'Unmute audio',

    // HUD
    you: 'YOU',
    roundShort: 'R',
    roundLabel: 'ROUND',
    hpShort: 'HP',
    mpShort: 'MP',
    vitality: 'Vitality',
    arcaneMana: 'Arcane Mana',
    ruinsShattered: 'RUINS SHATTERED',
    roomLabel: 'ROOM',
    rmbParry: 'RMB Parry',
    shiftBlink: 'Shift Blink',
    liveWeave: 'Live Weave',
    waitingForFriend: 'Waiting for player on local Wi-Fi',
    roomCodeTag: 'Room',
    hostAddressTag: 'Wi-Fi Host',
    copyInvite: 'Copy Invite Link',
    copied: 'Copied!',
    perfectParryBanner: 'PERFECT PARRY · DEFLECTED',
    clickToLock: 'Click arena to lock aim · Drag also supported',
    castLabel: 'CAST',
    parryLabel: 'PARRY',

    // Pause / Round / Match
    sanctumPaused: 'Sanctum Paused',
    pauseSubtitle: 'Adjust touch layout, camera sensitivity, language, or reforge spells.',
    resumeDuel: 'Resume Duel',
    customizeControls: 'Customize Controls & Camera',
    touchOn: 'Touch: On',
    touchOff: 'Touch: Off',
    titleShort: 'Title',
    returnToTitle: 'Return to Title',
    roundComplete: 'Round {n} Complete',
    sanctumClaimed: 'Sanctum Claimed',
    banished: 'Banished',
    stalemate: 'Stalemate',
    restoringPillars: 'Restoring shattered stone pillars for next round...',
    lanMatchComplete: 'Wi-Fi LAN Match Complete',
    duelComplete: 'Duel Complete',
    archmageVictorious: 'Archmage Victorious',
    defeated: 'Defeated',
    perfectParries: 'Perfect Parries',
    stoneShattered: 'Stone Shattered',
    rematch: 'Rematch',

    // Layout & Camera Editor
    touchLayoutTab: 'Touch Layout',
    cameraHudTab: 'Camera & HUD',
    reset: 'Reset',
    save: 'Save',
    cancel: 'Cancel',
    selected: 'Selected:',
    size: 'Size',
    opacity: 'Opacity',
    presets: 'Presets:',
    presetDefault: 'Default',
    presetCompact: 'Compact',
    presetClaw: '4-Finger Claw',
    cameraSensitivity: 'Camera Sensitivity',
    cameraDeadzone: 'Camera Deadzone',
    cameraSmoothing: 'Cam Smoothing',
    hudSize: 'HUD Size',
    invertY: 'Invert Look Y-Axis',
    languageLabel: 'Language',
    editorHint: 'Drag any button to reposition · Tap to resize or fade · Saved automatically to device',
    pxUnit: 'px',

    // LAN Wi-Fi Modal
    lanModalTitle: 'Local Wi-Fi LAN Arena',
    offlineWifiBadge: 'Offline Wi-Fi UDP Discovery · No Internet Needed',
    localDeviceIp: 'Your Wi-Fi IP',
    scanningWifi: 'Scanning local Wi-Fi (UDP 41234)...',
    wizardTitle: 'Wizard Name',
    wizardPlaceholder: 'Archmage',
    hostLocalWifi: 'Host Local Wi-Fi Arena',
    hostLocalDesc: 'Broadcasts IP & port over UDP so nearby players auto-discover you offline',
    hostServerRoom: 'Host New Sanctum',
    hostServerDesc: 'Creates a LAN room & broadcasts on local Wi-Fi',
    discoveredHostsTitle: 'Nearby Wi-Fi Arenas (UDP Auto-Discovery)',
    refresh: 'Refresh',
    wizardsCount: '{p}/{max} Wizards · Round {r}',
    full: 'Full',
    joinDuel: 'Join Duel',
    noUdpHostsApk:
      'No nearby Wi-Fi hosts detected yet. Make sure both phones are on the same Wi-Fi or Hotspot, then tap Host Local Wi-Fi Arena on one phone.',
    noUdpHostsWeb:
      'No open LAN rooms found yet. Tap Host New Sanctum or connect to a friend’s IP below.',
    manualConnectToggle: 'Manual IP : Port / Custom Server',
    manualConnectHint:
      'If a router blocks UDP broadcasts, enter the host’s IP & port (e.g. 192.168.1.42:38420 or 192.168.1.42:3000) and optional room code.',
    serverIpPlaceholder: '192.168.1.42:38420',
    roomCodePlaceholder: 'Room Code (optional)',
    connectManual: 'Connect Direct',
    joinByCode: 'Join By Room Code',
    joinBtn: 'Join',
    copyLink: 'Copy Link',
    hostingStartError: 'Could not start local Wi-Fi host.',

    // Grimoire Forge
    forgeTitle: 'Grimoire Spell Forge',
    loadoutSlots: 'Loadout Slots (Keys 1–3)',
    slotLabel: 'SLOT',
    restoreDefaults: 'Restore Defaults',
    manaUnit: 'MANA',
    wizardDmg: 'Wizard Dmg',
    stoneSiege: 'Stone Siege',
    velocity: 'Velocity',
    cooldown: 'Cooldown',
    leftHandRune: 'Left Hand Rune (Key Q)',
    rightHandRune: 'Right Hand Rune (Key E)',
    deliveryForm: 'Delivery Form',
    arcaneAugment: 'Arcane Augment',
    inscribeGrimoire: 'Inscribe Grimoire',

    // Offline & PWA
    offlineBanner: 'Offline Mode — Solo Duel & Local Wi-Fi LAN work without internet',
    installAndroidApp: 'Install Android App',
    installOnIos: 'Install on iOS',
    installOnAndroid: 'Install on Android',
    gotIt: 'Got It',
  },
  ar: {
    // Title Screen
    appTitleUpper: 'الملاذ',
    appTitleLower: 'المُحطَّم',
    subtitle: 'قتال سحرة منظور أول · حجارة قابلة للتدمير · شبكة واي فاي محلية بدون إنترنت',
    enterDuel: 'بدء المبارزة',
    lanArena: 'ساحة الواي فاي المحلية',
    grimoireForge: 'مصنع التعاويذ',
    controls: 'التحكم',
    languageToggle: 'English',
    touchHint: 'اسحب في أي مكان للتصويب · اضغط مطولاً على الإلقاء للشحن · خصص الأزرار من التحكم',
    desktopHint:
      'WASD حركة · زر الفأرة الأيسر إلقاء · الأيمن/F صد · Shift انتقال · 1–3 تعاويذ · Q/E نسج · Esc إيقاف',
    muteAudio: 'كتم الصوت',
    unmuteAudio: 'تشغيل الصوت',

    // HUD
    you: 'أنت',
    roundShort: 'ج',
    roundLabel: 'الجولة',
    hpShort: 'صحة',
    mpShort: 'طاقة',
    vitality: 'الحيوية',
    arcaneMana: 'الطاقة السحرية',
    ruinsShattered: 'الحجارة المحطمة',
    roomLabel: 'غرفة',
    rmbParry: 'صد (أيمَن)',
    shiftBlink: 'انتقال (Shift)',
    liveWeave: 'نسج مباشر',
    waitingForFriend: 'بانتظار انضمام لاعب على نفس الواي فاي',
    roomCodeTag: 'الغرفة',
    hostAddressTag: 'عنوان المضيف',
    copyInvite: 'نسخ رابط الدعوة',
    copied: 'تم النسخ!',
    perfectParryBanner: 'صد مثالي · تم عكس التعويذة',
    clickToLock: 'انقر على الساحة لقفل التصويب · يمكنك السحب أيضاً',
    castLabel: 'إلقاء',
    parryLabel: 'صد',

    // Pause / Round / Match
    sanctumPaused: 'إيقاف مؤقت',
    pauseSubtitle: 'خصص أزرار اللمس أو حساسية الكاميرا أو اللغة أو أعد صياغة التعاويذ.',
    resumeDuel: 'استئناف المبارزة',
    customizeControls: 'تخصيص التحكم والكاميرا',
    touchOn: 'اللمس: مفعل',
    touchOff: 'اللمس: متوقف',
    titleShort: 'الرئيسية',
    returnToTitle: 'العودة للقائمة',
    roundComplete: 'انتهت الجولة {n}',
    sanctumClaimed: 'انتصار في الجولة',
    banished: 'تم نفيك',
    stalemate: 'تعادل',
    restoringPillars: 'جاري ترميم الأعمدة الحجرية للجولة التالية...',
    lanMatchComplete: 'انتهت مبارزة الواي فاي',
    duelComplete: 'انتهت المبارزة',
    archmageVictorious: 'انتصار الساحر الأعظم',
    defeated: 'هزيمة',
    perfectParries: 'الصد المثالي',
    stoneShattered: 'الحجارة المحطمة',
    rematch: 'إعادة المباراة',

    // Layout & Camera Editor
    touchLayoutTab: 'تخطيط اللمس',
    cameraHudTab: 'الكاميرا والواجهة',
    reset: 'إعادة ضبط',
    save: 'حفظ',
    cancel: 'إلغاء',
    selected: 'المحدد:',
    size: 'الحجم',
    opacity: 'الشفافية',
    presets: 'قوالب:',
    presetDefault: 'افتراضي',
    presetCompact: 'مضغوط',
    presetClaw: '4 أصابع',
    cameraSensitivity: 'حساسية الكاميرا',
    cameraDeadzone: 'المنطقة الميتة',
    cameraSmoothing: 'نعومة الكاميرا',
    hudSize: 'حجم الواجهة',
    invertY: 'عكس المحور الرأسي',
    languageLabel: 'اللغة',
    editorHint: 'اسحب أي زر لتغيير مكانه · اضغط عليه لتغيير الحجم أو الشفافية · يتم الحفظ تلقائياً',
    pxUnit: 'بكسل',

    // LAN Wi-Fi Modal
    lanModalTitle: 'ساحة الواي فاي المحلية (LAN)',
    offlineWifiBadge: 'اكتشاف تلقائي عبر UDP · يعمل بدون إنترنت تماماً',
    localDeviceIp: 'عنوان جهازك',
    scanningWifi: 'جاري البحث عن لاعبين على نفس الشبكة (UDP 41234)...',
    wizardTitle: 'اسم الساحر',
    wizardPlaceholder: 'الساحر الأعظم',
    hostLocalWifi: 'استضافة ساحة واي فاي محلية',
    hostLocalDesc: 'يبث عنوان IP والمنفذ عبر UDP ليجدك اللاعبون تلقائياً بدون إنترنت',
    hostServerRoom: 'إنشاء ساحة محلية جديدة',
    hostServerDesc: 'ينشئ غرفة ويبثها عبر الشبكة المحلية',
    discoveredHostsTitle: 'الساحات القريبة على الشبكة (اكتشاف UDP)',
    refresh: 'تحديث',
    wizardsCount: '{p}/{max} سحرة · الجولة {r}',
    full: 'ممتلئة',
    joinDuel: 'انضمام للمبارزة',
    noUdpHostsApk:
      'لم يتم العثور على ساحات قريبة بعد. تأكد من اتصال الهاتفين بنفس شبكة الواي فاي أو نقطة الاتصال، ثم اضغط على استضافة ساحة واي فاي محلية على أحد الهاتفين.',
    noUdpHostsWeb:
      'لا توجد غرف مفتوحة حالياً. اضغط إنشاء ساحة جديدة أو اتصل بعنوان IP المضيف بالأسفل.',
    manualConnectToggle: 'اتصال يدوي عبر IP والمنفذ',
    manualConnectHint:
      'إذا حظر الراوتر بث UDP، أدخل عنوان IP والمنفذ للمضيف (مثال: 192.168.1.42:38420 أو 192.168.1.42:3000).',
    serverIpPlaceholder: '192.168.1.42:38420',
    roomCodePlaceholder: 'رمز الغرفة (اختياري)',
    connectManual: 'اتصال مباشر',
    joinByCode: 'الانضمام برمز الغرفة',
    joinBtn: 'انضمام',
    copyLink: 'نسخ الرابط',
    hostingStartError: 'تعذر بدء استضافة الساحة المحلية.',

    // Grimoire Forge
    forgeTitle: 'مصنع التعاويذ السحرية',
    loadoutSlots: 'فتحات التعاويذ (1–3)',
    slotLabel: 'الفتحة',
    restoreDefaults: 'استعادة الافتراضي',
    manaUnit: 'طاقة',
    wizardDmg: 'ضرر الساحر',
    stoneSiege: 'تدمير الحجارة',
    velocity: 'السرعة',
    cooldown: 'التهدئة',
    leftHandRune: 'رون اليد اليسرى (Q)',
    rightHandRune: 'رون اليد اليمنى (E)',
    deliveryForm: 'شكل الإطلاق',
    arcaneAugment: 'التعزيز السحري',
    inscribeGrimoire: 'حفظ كتاب التعاويذ',

    // Offline & PWA
    offlineBanner: 'وضع بدون إنترنت — المبارزة الفردية وساحة الواي فاي المحلية تعملان بدون إنترنت',
    installAndroidApp: 'تثبيت تطبيق أندرويد',
    installOnIos: 'تثبيت على آيفون',
    installOnAndroid: 'تثبيت على أندرويد',
    gotIt: 'حسناً',
  },
} as const;

export type TranslationDict = (typeof STRINGS)[Language];

export const CONTROL_LABELS_I18N: Record<Language, Record<ControlSlotId, string>> = {
  en: {
    joystick: 'Move Joystick',
    cast: 'Cast / Charge',
    ward: 'Parry Ward',
    blink: 'Blink Dash',
    jump: 'Jump',
    spells: 'Spell Slots',
    weave: 'Quick Weave',
  },
  ar: {
    joystick: 'عصا الحركة',
    cast: 'إلقاء / شحن',
    ward: 'درع الصد',
    blink: 'انتقال خاطف',
    jump: 'قفز',
    spells: 'التعاويذ',
    weave: 'نسج سريع',
  },
};

export const RUNE_LABELS_I18N: Record<Language, Record<RuneType, string>> = {
  en: {
    ignis: 'Ignis',
    glacies: 'Glacies',
    fulgur: 'Fulgur',
    terra: 'Terra',
  },
  ar: {
    ignis: 'النار',
    glacies: 'الجليد',
    fulgur: 'البرق',
    terra: 'الأرض',
  },
};

export const SHAPE_I18N: Record<Language, Record<SpellShape, { label: string; desc: string }>> = {
  en: {
    orb: { label: 'Arcane Orb', desc: 'Balanced velocity & splash impact.' },
    lance: { label: 'Piercing Lance', desc: 'Ultra-fast sniper bolt for pinpoint duels.' },
    mortar: { label: 'Siege Mortar', desc: 'Arcing artillery that shatters stone cover.' },
  },
  ar: {
    orb: { label: 'كرة سحرية', desc: 'سرعة متوازنة وانفجار متوسط.' },
    lance: { label: 'رمح خارق', desc: 'طلقة فائقة السرعة للتصويب الدقيق.' },
    mortar: { label: 'قذيفة حصار', desc: 'قذيفة مقوسة تدمر الحجارة والتحصينات.' },
  },
};

export const AUGMENT_I18N: Record<
  Language,
  Record<SpellAugment, { label: string; desc: string }>
> = {
  en: {
    overcharge: { label: 'Overcharge', desc: '+28% wizard damage & stronger knockback.' },
    swiftcast: { label: 'Swiftcast', desc: '-28% cooldown & -18% mana cost.' },
    siege: { label: 'Breaker', desc: '+65% damage against stone pillars & walls.' },
  },
  ar: {
    overcharge: { label: 'شحن فائق', desc: '+28% ضرر للسحرة ودفع أقوى.' },
    swiftcast: { label: 'إلقاء سريع', desc: '-28% وقت تهدئة و -18% تكلفة طاقة.' },
    siege: { label: 'محطّم الحجارة', desc: '+65% ضرر ضد الأعمدة والجدران الحجرية.' },
  },
};
