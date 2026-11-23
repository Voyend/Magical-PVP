import { ControlSlotId } from './controlsLayout';
import {
  ArenaEventKind,
  ArenaId,
  GraphicsQuality,
  LanMatchMode,
  PowerUpKind,
  RuneType,
  SpellAugment,
  SpellShape,
} from './types';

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
    subtitle: '4-Player Spellweaving PvP · 3 Destructible Arenas · Offline Wi-Fi LAN',
    enterDuel: 'Enter Duel',
    lanArena: 'Wi-Fi LAN Arena',
    grimoireForge: 'Grimoire Forge',
    controls: 'Controls',
    languageToggle: 'العربية',
    arenaSelectLabel: 'Select Arena',
    touchHint: 'Drag empty area to aim · Hold Cast to charge · Tap Controls above to customize',
    desktopHint:
      'WASD Move · LMB Cast · RMB/F Parry · Shift Blink · R Volley · C Bulwark · V 3rd-Person · 1–3 Spells · Q/E Weave',
    muteAudio: 'Mute audio',
    unmuteAudio: 'Unmute audio',

    // Async Resource Loading
    loadingTitle: 'Entering Sanctum',
    loadingArena: 'Loading {arena}',
    loadingStageInit: 'Awakening Arcane Renderer...',
    loadingStageTextures: 'Forging Stone & Rune Textures...',
    loadingStageEnvironment: 'Sculpting Floating Architecture...',
    loadingStageArenaData: 'Mapping Destructible Cover...',
    loadingStageDestructibles: 'Raising Sanctum Pillars...',
    loadingStageShaders: 'Igniting Spell Shaders...',

    // HUD
    you: 'YOU',
    roundShort: 'R',
    roundLabel: 'ROUND',
    hpShort: 'HP',
    mpShort: 'MP',
    shShort: 'SH',
    vitality: 'Vitality',
    arcaneMana: 'Arcane Mana',
    arcaneShield: 'Shield',
    ruinsShattered: 'RUINS SHATTERED',
    roomLabel: 'ROOM',
    rmbParry: 'RMB Parry',
    shiftBlink: 'Shift Blink',
    skill1Key: 'R Volley',
    skill2Key: 'C Bulwark',
    skill1Short: 'VOLLEY',
    skill2Short: 'BULWARK',
    skill1Name: 'Starfall Volley',
    skill2Name: 'Runic Bulwark',
    view1pShort: '1P',
    view3pShort: '3P',
    cameraViewLabel: 'Camera View',
    firstPerson: '1st Person',
    thirdPerson: '3rd Person',
    toggleViewTitle: 'Switch 1st / 3rd Person (V)',
    liveWeave: 'Live Weave',
    waitingForFriend: 'Waiting for wizards on local Wi-Fi (up to 4)',
    roomCodeTag: 'Room',
    hostAddressTag: 'Wi-Fi Host',
    copyInvite: 'Copy Invite',
    copied: 'Copied!',
    perfectParryBanner: 'PERFECT PARRY · DEFLECTED',
    clickToLock: 'Click arena to lock aim · Drag also supported',
    castLabel: 'CAST',
    parryLabel: 'PARRY',
    spectatingTitle: 'SPECTATING ROUND',
    spectatingSub: 'Awaiting round conclusion — pillars restore next round',
    teamSolar: 'Solar Vanguard',
    teamAstral: 'Astral Covenant',
    teamSolarShort: 'SOLAR',
    teamAstralShort: 'ASTRAL',
    modeFfa: 'FFA',
    modeTeams: '2v2',
    modeFfaFull: 'Free-for-All (Up to 4)',
    modeTeamsFull: '2v2 Teams',
    swapTeam: 'Swap Team',
    startMatchBtn: 'Start / Reset',
    eventsLabel: 'Events & Relics',
    eventsOn: 'Events: On',
    eventsOff: 'Events: Off',
    aliveTag: 'ALIVE',
    outTag: 'OUT',

    // Pause / Round / Match Results
    sanctumPaused: 'Sanctum Paused',
    pauseSubtitle: 'Adjust touch layout, camera, gyro, graphics, language, or reforge spells.',
    resumeDuel: 'Resume Duel',
    customizeControls: 'Controls, Gyro & Graphics',
    touchOn: 'Touch: On',
    touchOff: 'Touch: Off',
    titleShort: 'Title',
    returnToTitle: 'Return to Title',
    roundComplete: 'Round {n} Complete',
    sanctumClaimed: 'Sanctum Claimed',
    banished: 'Banished',
    stalemate: 'Stalemate',
    winnerBanner: '{name} Wins Round',
    restoringPillars: 'Restoring shattered cover for next round...',
    lanMatchComplete: 'Wi-Fi LAN Match Complete',
    duelComplete: 'Duel Complete',
    matchResultsTitle: 'Match Results',
    archmageVictorious: 'Archmage Victorious',
    defeated: 'Defeated',
    matchChampion: '{name} Claims the Sanctum',
    perfectParries: 'Perfect Parries',
    stoneShattered: 'Stone Shattered',
    playerCol: 'Wizard',
    roundsCol: 'Rounds',
    killsCol: 'Kills',
    accuracyCol: 'Accuracy',
    parriesCol: 'Parries',
    blocksCol: 'Blocks',
    damageCol: 'Damage',
    mvpBadge: 'MVP',
    topAccuracy: 'Top Accuracy',
    topDestroyer: 'Siege Breaker',
    parryMaster: 'Parry Master',
    totalBlocksDestroyed: 'Total Blocks Destroyed',
    rematch: 'Rematch',

    // Layout, Camera, Gyro & Graphics Editor
    touchLayoutTab: 'Touch Layout',
    cameraHudTab: 'Camera & Device',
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
    hapticsLabel: 'Haptic Feedback',
    gyroLabel: 'Gyroscope Aim',
    gyroSensitivity: 'Gyro Sensitivity',
    graphicsLabel: 'Graphics Quality',
    languageLabel: 'Language',
    editorHint: 'Drag any button to reposition · Tap to resize or fade · Saved automatically to device',
    pxUnit: 'px',

    // LAN Wi-Fi Modal
    lanModalTitle: 'Local Wi-Fi LAN Arena (Up to 4 Players)',
    offlineWifiBadge: 'Offline Wi-Fi UDP Discovery · Up to 4 Wizards · No Internet Needed',
    localDeviceIp: 'Your Wi-Fi IP',
    scanningWifi: 'Scanning local Wi-Fi (UDP 41234)...',
    wizardTitle: 'Wizard Name',
    wizardPlaceholder: 'Archmage',
    matchModeLabel: 'Match Mode',
    arenaLabel: 'Arena',
    randomEventsToggle: 'Random Events & Power-Up Relics',
    hostLocalWifi: 'Host Local Wi-Fi Arena',
    hostLocalDesc: 'Broadcasts IP & port over UDP for up to 4 nearby players offline',
    hostServerRoom: 'Host New Sanctum',
    hostServerDesc: 'Creates a 4-player LAN room & broadcasts on local Wi-Fi',
    discoveredHostsTitle: 'Nearby Wi-Fi Arenas (UDP Auto-Discovery)',
    refresh: 'Refresh',
    wizardsCount: '{p}/{max} Wizards · Round {r}',
    full: 'Full',
    joinDuel: 'Join Arena',
    noUdpHostsApk:
      'No nearby Wi-Fi hosts detected yet. Make sure all phones are on the same Wi-Fi or Hotspot, then tap Host Local Wi-Fi Arena on one phone.',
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
    offlineBanner: 'Offline Mode — Solo Duel & 4-Player Local Wi-Fi LAN work without internet',
    installAndroidApp: 'Install Android App',
    installOnIos: 'Install on iOS',
    installOnAndroid: 'Install on Android',
    gotIt: 'Got It',
  },
  ar: {
    // Title Screen
    appTitleUpper: 'الملاذ',
    appTitleLower: 'المُحطَّم',
    subtitle: 'قتال 4 سحرة منظور أول وثالث · 3 ساحات قابلة للتدمير · واي فاي محلي بدون إنترنت',
    enterDuel: 'بدء المبارزة',
    lanArena: 'ساحة الواي فاي المحلية',
    grimoireForge: 'مصنع التعاويذ',
    controls: 'التحكم',
    languageToggle: 'English',
    arenaSelectLabel: 'اختر الساحة',
    touchHint: 'اسحب المساحة الفارغة للتصويب · اضغط مطولاً على الإلقاء للشحن · خصص الأزرار من التحكم',
    desktopHint:
      'WASD حركة · الأيسر إلقاء · الأيمن/F صد · Shift انتقال · R وابل · C حصن · V منظور ثالث · 1–3 تعاويذ',
    muteAudio: 'كتم الصوت',
    unmuteAudio: 'تشغيل الصوت',

    // Async Resource Loading
    loadingTitle: 'جاري دخول الملاذ',
    loadingArena: 'جاري تحميل {arena}',
    loadingStageInit: 'تجهيز محرك الرسوميات...',
    loadingStageTextures: 'توليد خامات الحجر والرون...',
    loadingStageEnvironment: 'بناء الساحة العائمة...',
    loadingStageArenaData: 'تخطيط الأعمدة والتحصينات...',
    loadingStageDestructibles: 'رفع الأعمدة القابلة للتدمير...',
    loadingStageShaders: 'تجهيز مؤثرات التعاويذ...',

    // HUD
    you: 'أنت',
    roundShort: 'ج',
    roundLabel: 'الجولة',
    hpShort: 'صحة',
    mpShort: 'طاقة',
    shShort: 'درع',
    vitality: 'الحيوية',
    arcaneMana: 'الطاقة السحرية',
    arcaneShield: 'الدرع',
    ruinsShattered: 'الحجارة المحطمة',
    roomLabel: 'غرفة',
    rmbParry: 'صد (أيمَن)',
    shiftBlink: 'انتقال (Shift)',
    skill1Key: 'وابل (R)',
    skill2Key: 'حصن (C)',
    skill1Short: 'وابل',
    skill2Short: 'حصن',
    skill1Name: 'وابل النجوم',
    skill2Name: 'حصن الرون',
    view1pShort: 'أول',
    view3pShort: 'ثالث',
    cameraViewLabel: 'منظور الكاميرا',
    firstPerson: 'منظور أول',
    thirdPerson: 'منظور ثالث',
    toggleViewTitle: 'تبديل المنظور الأول / الثالث (V)',
    liveWeave: 'نسج مباشر',
    waitingForFriend: 'بانتظار انضمام سحرة على نفس الواي فاي (حتى 4)',
    roomCodeTag: 'الغرفة',
    hostAddressTag: 'عنوان المضيف',
    copyInvite: 'نسخ الدعوة',
    copied: 'تم النسخ!',
    perfectParryBanner: 'صد مثالي · تم عكس التعويذة',
    clickToLock: 'انقر على الساحة لقفل التصويب · يمكنك السحب أيضاً',
    castLabel: 'إلقاء',
    parryLabel: 'صد',
    spectatingTitle: 'وضع المشاهدة',
    spectatingSub: 'بانتظار انتهاء الجولة — ستعود للقتال في الجولة التالية',
    teamSolar: 'طليعة الشمس',
    teamAstral: 'ميثاق النجوم',
    teamSolarShort: 'الشمس',
    teamAstralShort: 'النجوم',
    modeFfa: 'الكل ضد الكل',
    modeTeams: '2 ضد 2',
    modeFfaFull: 'الكل ضد الكل (حتى 4)',
    modeTeamsFull: 'فرق 2 ضد 2',
    swapTeam: 'تبديل الفريق',
    startMatchBtn: 'بدء / إعادة',
    eventsLabel: 'الأحداث والآثار',
    eventsOn: 'الأحداث: مفعلة',
    eventsOff: 'الأحداث: متوقفة',
    aliveTag: 'حي',
    outTag: 'خارج',

    // Pause / Round / Match Results
    sanctumPaused: 'إيقاف مؤقت',
    pauseSubtitle: 'خصص أزرار اللمس والكاميرا والجيروسكوب والرسوميات واللغة أو أعد صياغة التعاويذ.',
    resumeDuel: 'استئناف المبارزة',
    customizeControls: 'التحكم والجيروسكوب والرسوميات',
    touchOn: 'اللمس: مفعل',
    touchOff: 'اللمس: متوقف',
    titleShort: 'الرئيسية',
    returnToTitle: 'العودة للقائمة',
    roundComplete: 'انتهت الجولة {n}',
    sanctumClaimed: 'انتصار في الجولة',
    banished: 'تم نفيك',
    stalemate: 'تعادل',
    winnerBanner: 'فوز {name} بالجولة',
    restoringPillars: 'جاري ترميم الحجارة والتحصينات للجولة التالية...',
    lanMatchComplete: 'انتهت مبارزة الواي فاي',
    duelComplete: 'انتهت المبارزة',
    matchResultsTitle: 'نتائج المباراة',
    archmageVictorious: 'انتصار الساحر الأعظم',
    defeated: 'هزيمة',
    matchChampion: '{name} يسيطر على الملاذ',
    perfectParries: 'الصد المثالي',
    stoneShattered: 'الحجارة المحطمة',
    playerCol: 'الساحر',
    roundsCol: 'الجولات',
    killsCol: 'الإقصاء',
    accuracyCol: 'الدقة',
    parriesCol: 'الصد',
    blocksCol: 'الحجارة',
    damageCol: 'الضرر',
    mvpBadge: 'الأفضل',
    topAccuracy: 'أعلى دقة',
    topDestroyer: 'محطم الحجارة',
    parryMaster: 'سيد الصد',
    totalBlocksDestroyed: 'إجمالي الحجارة المحطمة',
    rematch: 'إعادة المباراة',

    // Layout, Camera, Gyro & Graphics Editor
    touchLayoutTab: 'تخطيط اللمس',
    cameraHudTab: 'الكاميرا والجهاز',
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
    hapticsLabel: 'الاهتزاز اللمسي',
    gyroLabel: 'تصويب الجيروسكوب',
    gyroSensitivity: 'حساسية الجيروسكوب',
    graphicsLabel: 'جودة الرسوميات',
    languageLabel: 'اللغة',
    editorHint: 'اسحب أي زر لتغيير مكانه · اضغط عليه لتغيير الحجم أو الشفافية · يتم الحفظ تلقائياً',
    pxUnit: 'بكسل',

    // LAN Wi-Fi Modal
    lanModalTitle: 'ساحة الواي فاي المحلية (حتى 4 لاعبين)',
    offlineWifiBadge: 'اكتشاف تلقائي عبر UDP · حتى 4 سحرة · بدون إنترنت',
    localDeviceIp: 'عنوان جهازك',
    scanningWifi: 'جاري البحث عن لاعبين على نفس الشبكة (UDP 41234)...',
    wizardTitle: 'اسم الساحر',
    wizardPlaceholder: 'الساحر الأعظم',
    matchModeLabel: 'نمط اللعب',
    arenaLabel: 'الساحة',
    randomEventsToggle: 'الأحداث العشوائية وآثار القوة',
    hostLocalWifi: 'استضافة ساحة واي فاي محلية',
    hostLocalDesc: 'يبث عنوان IP والمنفذ عبر UDP ليجدك حتى 4 لاعبين تلقائياً بدون إنترنت',
    hostServerRoom: 'إنشاء ساحة محلية جديدة',
    hostServerDesc: 'ينشئ غرفة لـ 4 لاعبين ويبثها عبر الشبكة المحلية',
    discoveredHostsTitle: 'الساحات القريبة على الشبكة (اكتشاف UDP)',
    refresh: 'تحديث',
    wizardsCount: '{p}/{max} سحرة · الجولة {r}',
    full: 'ممتلئة',
    joinDuel: 'انضمام للساحة',
    noUdpHostsApk:
      'لم يتم العثور على ساحات قريبة بعد. تأكد من اتصال جميع الهواتف بنفس شبكة الواي فاي أو نقطة الاتصال، ثم اضغط استضافة ساحة واي فاي محلية على أحد الهواتف.',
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
    offlineBanner: 'وضع بدون إنترنت — المبارزة الفردية وساحة 4 لاعبين على الواي فاي تعملان بدون إنترنت',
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
    skill1: 'Starfall Volley',
    skill2: 'Runic Bulwark',
    spells: 'Spell Slots',
    weave: 'Quick Weave',
  },
  ar: {
    joystick: 'عصا الحركة',
    cast: 'إلقاء / شحن',
    ward: 'درع الصد',
    blink: 'انتقال خاطف',
    jump: 'قفز',
    skill1: 'وابل النجوم',
    skill2: 'حصن الرون',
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
    umbra: 'Umbra',
  },
  ar: {
    ignis: 'النار',
    glacies: 'الجليد',
    fulgur: 'البرق',
    terra: 'الأرض',
    umbra: 'الفراغ',
  },
};

export const SHAPE_I18N: Record<Language, Record<SpellShape, { label: string; desc: string }>> = {
  en: {
    orb: { label: 'Arcane Orb', desc: 'Balanced velocity & splash impact.' },
    lance: { label: 'Piercing Lance', desc: 'Ultra-fast sniper bolt for pinpoint duels.' },
    mortar: { label: 'Siege Mortar', desc: 'Arcing artillery that shatters stone cover.' },
    nova: { label: 'Arcane Nova', desc: '360° shockwave ring blasting nearby wizards.' },
  },
  ar: {
    orb: { label: 'كرة سحرية', desc: 'سرعة متوازنة وانفجار متوسط.' },
    lance: { label: 'رمح خارق', desc: 'طلقة فائقة السرعة للتصويب الدقيق.' },
    mortar: { label: 'قذيفة حصار', desc: 'قذيفة مقوسة تدمر الحجارة والتحصينات.' },
    nova: { label: 'موجة نوفا', desc: 'موجة صدمة دائرية تدمر القريبين حولك.' },
  },
};

export const AUGMENT_I18N: Record<
  Language,
  Record<SpellAugment, { label: string; desc: string }>
> = {
  en: {
    overcharge: { label: 'Overcharge', desc: '+28% wizard damage & stronger knockback.' },
    swiftcast: { label: 'Swiftcast', desc: '-26% cooldown & +22% projectile speed.' },
    siege: { label: 'Breaker', desc: '+85% damage against stone pillars & walls.' },
  },
  ar: {
    overcharge: { label: 'شحن فائق', desc: '+28% ضرر للسحرة ودفع أقوى.' },
    swiftcast: { label: 'إلقاء سريع', desc: '-26% وقت تهدئة و +22% سرعة.' },
    siege: { label: 'محطّم الحجارة', desc: '+85% ضرر ضد الأعمدة والجدران الحجرية.' },
  },
};

export const ARENA_I18N: Record<
  Language,
  Record<ArenaId, { name: string; trait: string }>
> = {
  en: {
    sanctum: { name: 'Sky Sanctum', trait: 'Balanced floating marble temple' },
    foundry: { name: 'Obsidian Foundry', trait: 'Volcanic forge bridges & heavy battlements' },
    glacier: { name: 'Glacier Spire', trait: 'Elevated frost ridges & crystalline pillars' },
  },
  ar: {
    sanctum: { name: 'الملاذ السماوي', trait: 'معبد رخامي طائر متوازن' },
    foundry: { name: 'مسبك الأوبسيديان', trait: 'جسور بركانية وحصون حجرية ثقيلة' },
    glacier: { name: 'برج الجليد', trait: 'مرتفعات ثلجية وأعمدة بلورية' },
  },
};

export const POWERUP_I18N: Record<
  Language,
  Record<PowerUpKind, { name: string; desc: string }>
> = {
  en: {
    overdrive: { name: 'Overdrive Crystal', desc: '+35% Spell Damage' },
    aegis: { name: 'Aegis Core', desc: '+40 Shield & +25 HP' },
    aether: { name: 'Aether Font', desc: '2.5x Mana & Haste' },
    zephyr: { name: 'Zephyr Sigil', desc: '+35% Speed & Jump' },
  },
  ar: {
    overdrive: { name: 'بلورة الاندفاع', desc: '+35% ضرر التعاويذ' },
    aegis: { name: 'نواة الإيجيس', desc: '+40 درع و +25 صحة' },
    aether: { name: 'ينبوع الأثير', desc: 'طاقة سريعة وتهدئة أسرع' },
    zephyr: { name: 'ختم النسيم', desc: '+35% سرعة وقفز أعلى' },
  },
};

export const EVENT_I18N: Record<
  Language,
  Record<ArenaEventKind, { name: string; desc: string }>
> = {
  en: {
    low_gravity: { name: 'Low-Gravity Rift', desc: 'Soaring arcane leaps & floating arcs' },
    meteor_storm: { name: 'Arcane Meteor Storm', desc: 'Dodge crimson impact rings from the sky!' },
    mana_overcharge: { name: 'Mana Overcharge', desc: '2.2x Mana regen & rapid spellweaving' },
    sanctum_quake: { name: 'Sanctum Quake', desc: 'Tremors crack cover & spawn bonus relics!' },
  },
  ar: {
    low_gravity: { name: 'صدع انعدام الجاذبية', desc: 'قفزات سحرية شاهقة وقذائف طائرة' },
    meteor_storm: { name: 'عاصفة النيازك السحرية', desc: 'تجنب حلقات السقوط الحمراء من السماء!' },
    mana_overcharge: { name: 'شحن الطاقة الفائق', desc: 'تجدد طاقة مضاعف وإلقاء أسرع' },
    sanctum_quake: { name: 'زلزال الملاذ', desc: 'هزات تشقق الحجارة وتستدعي آثار القوة!' },
  },
};

export const GRAPHICS_I18N: Record<Language, Record<GraphicsQuality, string>> = {
  en: {
    low: 'Low (Max FPS)',
    medium: 'Medium',
    high: 'High',
  },
  ar: {
    low: 'منخفضة (أعلى أداء)',
    medium: 'متوسطة',
    high: 'عالية',
  },
};

export const LAN_MODE_I18N: Record<Language, Record<LanMatchMode, string>> = {
  en: {
    ffa: 'FFA (4P)',
    teams: '2v2 Teams',
  },
  ar: {
    ffa: 'الكل ضد الكل',
    teams: 'فرق 2 ضد 2',
  },
};
