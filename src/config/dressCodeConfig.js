/**
 * ============================================================================
 * EVENT-SPECIFIC DRESS CODE CONFIGURATION ENGINE
 * ============================================================================
 * - Every event type has its own independent dress code options, palettes,
 *   labels, and notes.
 * - Wedding dress code settings are NEVER automatically reused for other event types.
 * - For Wedding, supports selecting the ladies' permitted solid brown shade
 *   from curated options with hex color previews.
 * - Stored compatibly under `dressCode.byEventType[eventType]` in `weddingConfig`
 *   and Firestore `config/wedding`.
 * ============================================================================
 */

import { DEFAULT_EVENT_TYPE_ID } from './eventTypesConfig.js';

export const DEFAULT_WEDDING_BROWN_SHADE_ID = 'mocha-brown';

/**
 * Permitted solid brown shade options for Wedding ladies' attire.
 * Each option carries a solid hex color preview, bilingual labels, and descriptions.
 */
export const WEDDING_LADIES_BROWN_SHADES = [
  {
    id: 'espresso-brown',
    hex: '#3B2314',
    nameEn: 'Espresso Brown',
    nameAr: 'بني إسبريسو داكن',
    descEn: 'Deep rich solid espresso brown',
    descAr: 'بني إسبريسو داكن سادة وفخم',
  },
  {
    id: 'dark-chocolate',
    hex: '#4E3122',
    nameEn: 'Dark Chocolate',
    nameAr: 'شوكولاتة داكنة',
    descEn: 'Classic solid dark chocolate brown',
    descAr: 'بني شوكولاتة داكنة سادة كلاسيكي',
  },
  {
    id: 'chestnut-brown',
    hex: '#6B3E26',
    nameEn: 'Chestnut Brown',
    nameAr: 'بني كستنائي',
    descEn: 'Warm solid chestnut brown',
    descAr: 'بني كستنائي دافئ سادة',
  },
  {
    id: 'mocha-brown',
    hex: '#7B543C',
    nameEn: 'Mocha Brown',
    nameAr: 'بني موكا',
    descEn: 'Refined solid mocha brown',
    descAr: 'بني موكا ناعم سادة',
  },
  {
    id: 'cocoa-brown',
    hex: '#8C6248',
    nameEn: 'Warm Cocoa',
    nameAr: 'بني كاكاو دافئ',
    descEn: 'Soft solid cocoa brown',
    descAr: 'بني كاكاو دافئ سادة',
  },
  {
    id: 'cinnamon-taupe',
    hex: '#967259',
    nameEn: 'Cinnamon Brown',
    nameAr: 'بني قرفة هادئ',
    descEn: 'Muted solid cinnamon brown',
    descAr: 'بني قرفة هادئ سادة',
  },
  {
    id: 'caramel-brown',
    hex: '#A47148',
    nameEn: 'Caramel Brown',
    nameAr: 'بني كراميل',
    descEn: 'Golden-undertone solid caramel brown',
    descAr: 'بني كراميل سادة بلمسة ذهبية',
  },
  {
    id: 'almond-sand',
    hex: '#B38B6D',
    nameEn: 'Almond Brown',
    nameAr: 'بني لوزي فاتح',
    descEn: 'Light warm solid almond brown',
    descAr: 'بني لوزي فاتح سادة',
  },
];

export const isValidWeddingBrownShadeId = (shadeId) => {
  if (!shadeId || typeof shadeId !== 'string') return false;
  return WEDDING_LADIES_BROWN_SHADES.some((s) => s.id === shadeId);
};

export const getWeddingBrownShadeById = (shadeId) => {
  return (
    WEDDING_LADIES_BROWN_SHADES.find((s) => s.id === shadeId) ||
    WEDDING_LADIES_BROWN_SHADES.find((s) => s.id === DEFAULT_WEDDING_BROWN_SHADE_ID) ||
    WEDDING_LADIES_BROWN_SHADES[0]
  );
};

const WEDDING_MEN_COLORS = [
  { hex: '#1C1C1E', nameAr: 'أسود', nameEn: 'Black' },
  { hex: '#1B2A4A', nameAr: 'كحلي', nameEn: 'Navy Blue' },
  { hex: '#3A3D40', nameAr: 'رمادي داكن', nameEn: 'Charcoal' },
  { hex: '#A88B68', nameAr: 'لاتيه', nameEn: 'Latte / Taupe' },
  { hex: '#D6C5B3', nameAr: 'بيج دافئ', nameEn: 'Warm Beige' },
];

/**
 * Independent dress code presets & configurable options for every supported event type.
 * Each event type owns its own palette, wording, and selectable options.
 */
export const EVENT_DRESS_CODE_PRESETS = {
  wedding: {
    eventTypeId: 'wedding',
    supportsLadiesBrownShade: true,
    defaultStyleOption: 'classic-formal-brown',
    styleOptions: [],
    defaults: {
      enabled: true,
      ladiesBrownShade: DEFAULT_WEDDING_BROWN_SHADE_ID,
      titleAr: 'دليل الأناقة والألوان',
      titleEn: 'Wedding Dress Code & Palette',
      subtitleAr: 'دليل استرشادي لألوان وإطلالات حفل الزفاف',
      subtitleEn: 'A friendly guide to our wedding attire and permitted color palette',
      gentlemenTitleAr: 'إطلالة الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بدلة أنيقة ومريحة بالألوان الكلاسيكية أو الترابية (أسود، كحلي، رمادي داكن، لاتيه، بيج)',
      gentlemenDescEn: 'Classic formal suit in dark or warm earthy tones (Black, Navy, Charcoal, Latte, Beige)',
      ladiesTitleAr: 'إطلالة السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فساتين أنيقة بدرجة اللون البني السادة المسموحة الموضحة أدناه',
      ladiesDescEn: 'Elegant solid dresses in the permitted solid brown shade shown below',
      noteTitleAr: 'ملاحظة لطيفة',
      noteTitleEn: 'Kindly Note',
      noteDescAr: 'نرجو لطفاً الالتزام بدرجة البني السادة المحددة وتجنب اللون الأبيض الناصع أو الأوف وايت لإبراز إطلالة العروس.',
      noteDescEn: 'We kindly ask ladies to follow the selected solid brown shade and avoid pure white or ivory dresses to let the bride shine.',
      menColors: WEDDING_MEN_COLORS,
      womenColors: [],
    },
  },

  engagement: {
    eventTypeId: 'engagement',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'romantic-pastels',
    styleOptions: [
      {
        id: 'romantic-pastels',
        nameAr: 'باستيل رومانسي ناعم',
        nameEn: 'Romantic Soft Pastels',
        descAr: 'ألوان هادئة ناعمة لحفل الخطوبة',
        descEn: 'Soft blush, dusty rose, sage, and champagne tones',
        previewColors: ['#F2C4CE', '#D4A5A5', '#C8D5C0', '#F5E2CE'],
        menColors: [
          { hex: '#1B2A4A', nameAr: 'كحلي', nameEn: 'Navy' },
          { hex: '#5A6169', nameAr: 'رمادي ناعم', nameEn: 'Slate Gray' },
          { hex: '#D6C5B3', nameAr: 'بيج', nameEn: 'Beige' },
        ],
        womenColors: [
          { hex: '#F2C4CE', nameAr: 'وردي باستيل', nameEn: 'Blush Pink' },
          { hex: '#D4A5A5', nameAr: 'روز هادئ', nameEn: 'Dusty Rose' },
          { hex: '#C8D5C0', nameAr: 'ميرمية', nameEn: 'Soft Sage' },
          { hex: '#F5E2CE', nameAr: 'شامبين', nameEn: 'Champagne' },
        ],
      },
      {
        id: 'garden-chic',
        nameAr: 'أناقة الحدائق (Garden Chic)',
        nameEn: 'Garden Cocktail Chic',
        descAr: 'إطلالة نهارية/مسائية مريحة بدرجات الطبيعة واللافندر',
        descEn: 'Fresh botanical greens, lavender, and airy neutrals',
        previewColors: ['#8FA89B', '#DCD0E6', '#E9DFD3', '#B8C9E0'],
        menColors: [
          { hex: '#4A5D52', nameAr: 'زيتوني', nameEn: 'Olive' },
          { hex: '#C7B8A1', nameAr: 'رملي', nameEn: 'Sand' },
          { hex: '#2B3A4A', nameAr: 'أزرق كلاسيكي', nameEn: 'Classic Blue' },
        ],
        womenColors: [
          { hex: '#8FA89B', nameAr: 'أخضر هادئ', nameEn: 'Sage Green' },
          { hex: '#DCD0E6', nameAr: 'لافندر', nameEn: 'Lavender' },
          { hex: '#B8C9E0', nameAr: 'سماوي', nameEn: 'Sky Blue' },
          { hex: '#E9DFD3', nameAr: 'كريمي دافئ', nameEn: 'Warm Sand' },
        ],
      },
      {
        id: 'evening-emerald',
        nameAr: 'كوكتيل مسائي فاخر',
        nameEn: 'Evening Jewel Cocktail',
        descAr: 'ألوان المساء الجذابة كالزمردي والبرغندي والكحلي',
        descEn: 'Rich evening jewel tones in emerald, burgundy, and navy',
        previewColors: ['#0F4C3A', '#6E1D2F', '#1B2A4A', '#C9A96E'],
        menColors: [
          { hex: '#1C1C1E', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#1B2A4A', nameAr: 'كحلي', nameEn: 'Midnight Navy' },
          { hex: '#3A3D40', nameAr: 'رمادي فحمي', nameEn: 'Charcoal' },
        ],
        womenColors: [
          { hex: '#0F4C3A', nameAr: 'زمردي', nameEn: 'Emerald' },
          { hex: '#6E1D2F', nameAr: 'برغندي', nameEn: 'Burgundy' },
          { hex: '#1B2A4A', nameAr: 'كحلي ملكي', nameEn: 'Royal Navy' },
          { hex: '#C9A96E', nameAr: 'ذهبي ناعم', nameEn: 'Soft Gold' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'romantic-pastels',
      titleAr: 'دليل أناقة حفل الخطوبة',
      titleEn: 'Engagement Dress Code',
      subtitleAr: 'اقتراحات الألوان والإطلالات المناسبة لأجواء حفل الخطوبة',
      subtitleEn: 'Recommended attire and color palette for our engagement celebration',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بدلة كوكتيل أو سمارت فورمال بألوان الكحلي أو الرمادي أو البيج',
      gentlemenDescEn: 'Cocktail or smart formal attire in navy, slate gray, or warm beige',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فساتين سهرة ناعمة أو كوكتيل متناسقة مع ألوان حفل الخطوبة',
      ladiesDescEn: 'Chic cocktail or evening dresses harmonized with the engagement palette',
      noteTitleAr: 'ملاحظة للضيوف',
      noteTitleEn: 'Guest Note',
      noteDescAr: 'نرحب بكل إطلالة مريحة وأنيقة تليق بأجواء الفرحة.',
      noteDescEn: 'Feel free to wear comfortable, polished attire suited for celebrating together.',
    },
  },

  birthday: {
    eventTypeId: 'birthday',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'festive-smart-casual',
    styleOptions: [
      {
        id: 'festive-smart-casual',
        nameAr: 'سمارت كاجوال احتفالي',
        nameEn: 'Festive Smart Casual',
        descAr: 'ألوان حيوية ومبهجة مريحة للحفل',
        descEn: 'Vibrant, upbeat smart-casual colors',
        previewColors: ['#E67E5A', '#F2C14E', '#3A7CA5', '#2A9D8F'],
        menColors: [
          { hex: '#264653', nameAr: 'بترولي', nameEn: 'Deep Teal' },
          { hex: '#3A7CA5', nameAr: 'أزرق سماوي', nameEn: 'Steel Blue' },
          { hex: '#E9C46A', nameAr: 'رملي دافئ', nameEn: 'Warm Sand' },
        ],
        womenColors: [
          { hex: '#E67E5A', nameAr: 'مرجاني', nameEn: 'Coral' },
          { hex: '#F2C14E', nameAr: 'أصفر دافئ', nameEn: 'Marigold' },
          { hex: '#2A9D8F', nameAr: 'فيروزي', nameEn: 'Teal' },
          { hex: '#E76F51', nameAr: 'برتقالي هادئ', nameEn: 'Terracotta' },
        ],
      },
      {
        id: 'glam-night',
        nameAr: 'سهرة لامعة (Glam Night)',
        nameEn: 'Birthday Glam Night',
        descAr: 'الأسود والذهبي والفضي لأجواء السهرة',
        descEn: 'Sleek black, metallic gold, and silver accents',
        previewColors: ['#1C1C1E', '#D4AF37', '#C0C0C0', '#721121'],
        menColors: [
          { hex: '#1C1C1E', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#2F3640', nameAr: 'فحمي', nameEn: 'Charcoal' },
          { hex: '#D4AF37', nameAr: 'لمسة ذهبية', nameEn: 'Gold Accent' },
        ],
        womenColors: [
          { hex: '#1C1C1E', nameAr: 'أسود أنيق', nameEn: 'Chic Black' },
          { hex: '#D4AF37', nameAr: 'ذهبي', nameEn: 'Gold' },
          { hex: '#C0C0C0', nameAr: 'فضي', nameEn: 'Silver' },
          { hex: '#721121', nameAr: 'أحمر مخملي', nameEn: 'Velvet Red' },
        ],
      },
      {
        id: 'all-white-chic',
        nameAr: 'الأبيض والبيج (All-White Chic)',
        nameEn: 'All-White & Ivory Chic',
        descAr: 'إطلالة صيفية عصرية بالأبيض والكريمي',
        descEn: 'Crisp white, cream, and light linen tones',
        previewColors: ['#FFFFFF', '#F7F3EB', '#E6DAC6', '#C9A96E'],
        menColors: [
          { hex: '#FFFFFF', nameAr: 'أبيض', nameEn: 'White' },
          { hex: '#E6DAC6', nameAr: 'كتاني فاتح', nameEn: 'Light Linen' },
        ],
        womenColors: [
          { hex: '#FFFFFF', nameAr: 'أبيض ناصع', nameEn: 'Crisp White' },
          { hex: '#F7F3EB', nameAr: 'عاجي', nameEn: 'Ivory' },
          { hex: '#E6DAC6', nameAr: 'كريمي', nameEn: 'Cream' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'festive-smart-casual',
      titleAr: 'إطلالة حفل عيد الميلاد',
      titleEn: 'Birthday Party Dress Code',
      subtitleAr: 'ارتدِ ما يجعلك مرتاحاً وجاهزاً للاحتفال!',
      subtitleEn: 'Dress comfortably and ready to celebrate!',
      gentlemenTitleAr: 'للشباب والرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'ملابس سمارت كاجوال أنيقة ومريحة للحفل',
      gentlemenDescEn: 'Stylish, relaxed smart-casual outfits',
      ladiesTitleAr: 'للسيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'إطلالة احتفالية عصرية بألوان مبهجة',
      ladiesDescEn: 'Chic festive outfits in cheerful tones',
      noteTitleAr: 'ملاحظة الحفل',
      noteTitleEn: 'Party Tip',
      noteDescAr: 'الأهم هو راحتكم وابتسامتكم ومشاركتنا أجمل اللحظات.',
      noteDescEn: 'Comfort comes first—bring your best energy and smile!',
    },
  },

  private_party: {
    eventTypeId: 'private_party',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'evening-chic',
    styleOptions: [
      {
        id: 'evening-chic',
        nameAr: 'سهرة عصرية (Evening Chic)',
        nameEn: 'Evening Cocktail Chic',
        descAr: 'ألوان السهرة الراقية مع لمسات معدنية',
        descEn: 'Sleek evening palette with metallic accents',
        previewColors: ['#18181B', '#312E81', '#881337', '#D4AF37'],
        menColors: [
          { hex: '#18181B', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#312E81', nameAr: 'أزرق ليلي', nameEn: 'Midnight Indigo' },
          { hex: '#52525B', nameAr: 'رمادي داكن', nameEn: 'Graphite' },
        ],
        womenColors: [
          { hex: '#18181B', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#881337', nameAr: 'نبيذي', nameEn: 'Wine' },
          { hex: '#D4AF37', nameAr: 'ذهبي', nameEn: 'Gold' },
          { hex: '#312E81', nameAr: 'كحلي ليلي', nameEn: 'Midnight' },
        ],
      },
      {
        id: 'resort-upscale',
        nameAr: 'أنيق مريح (Upscale Resort)',
        nameEn: 'Upscale Resort Casual',
        descAr: 'إطلالات كتان وألوان بحرية دافئة',
        descEn: 'Relaxed linen and coastal evening neutrals',
        previewColors: ['#E5D8C5', '#4F6D7A', '#C0D6DF', '#D9A05B'],
        menColors: [
          { hex: '#E5D8C5', nameAr: 'كتاني', nameEn: 'Linen' },
          { hex: '#4F6D7A', nameAr: 'أزرق بحري', nameEn: 'Coastal Slate' },
        ],
        womenColors: [
          { hex: '#C0D6DF', nameAr: 'أزرق فاتح', nameEn: 'Mist Blue' },
          { hex: '#E5D8C5', nameAr: 'رملي', nameEn: 'Sand' },
          { hex: '#D9A05B', nameAr: 'عنبر دافئ', nameEn: 'Warm Amber' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'evening-chic',
      titleAr: 'دليل إطلالة السهرة',
      titleEn: 'Soirée Dress Code',
      subtitleAr: 'أجواء مسائية راقية بإطلالات متناسقة',
      subtitleEn: 'Elevated evening attire for an unforgettable night',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بليزر أنيق أو بدلة كوكتيل مسائية',
      gentlemenDescEn: 'Tailored blazer or sharp evening cocktail attire',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فستان كوكتيل أو جمبسوت مسائي أنيق',
      ladiesDescEn: 'Cocktail dress or chic evening jumpsuit',
      noteTitleAr: 'ملاحظة',
      noteTitleEn: 'Note',
      noteDescAr: 'يُفضل تجنب الملابس الرياضية لضمان تناسق طابع الأمسية.',
      noteDescEn: 'Please avoid athletic wear to match the soirée ambiance.',
    },
  },

  graduation: {
    eventTypeId: 'graduation',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'academic-semi-formal',
    styleOptions: [
      {
        id: 'academic-semi-formal',
        nameAr: 'شبه رسمي للتخرج (Semi-Formal)',
        nameEn: 'Graduation Semi-Formal',
        descAr: 'كحلي، ذهبي، وعاجي يتناغم مع صور التخرج',
        descEn: 'Navy, gold, and ivory tones ideal for graduation photos',
        previewColors: ['#1B2A4A', '#C9A96E', '#F5EFE6', '#5C2C35'],
        menColors: [
          { hex: '#1B2A4A', nameAr: 'كحلي', nameEn: 'Navy' },
          { hex: '#3A3D40', nameAr: 'رمادي', nameEn: 'Charcoal' },
          { hex: '#C9A96E', nameAr: 'لمسة ذهبية', nameEn: 'Gold Accent' },
        ],
        womenColors: [
          { hex: '#1B2A4A', nameAr: 'كحلي', nameEn: 'Navy' },
          { hex: '#5C2C35', nameAr: 'عنابي', nameEn: 'Burgundy' },
          { hex: '#C9A96E', nameAr: 'ذهبي', nameEn: 'Gold' },
          { hex: '#F5EFE6', nameAr: 'عاجي', nameEn: 'Ivory' },
        ],
      },
      {
        id: 'smart-daytime',
        nameAr: 'نهاري أنيق (Smart Daytime)',
        nameEn: 'Smart Daytime Celebration',
        descAr: 'ألوان مشرقة ومريحة للاحتفال العائلي',
        descEn: 'Bright polished tones for daytime family photos',
        previewColors: ['#4A6FA5', '#8DB38B', '#E8C5B0', '#F4F1DE'],
        menColors: [
          { hex: '#4A6FA5', nameAr: 'أزرق متوسط', nameEn: 'Classic Blue' },
          { hex: '#D6C5B3', nameAr: 'بيج', nameEn: 'Beige' },
        ],
        womenColors: [
          { hex: '#8DB38B', nameAr: 'أخضر ناعم', nameEn: 'Soft Green' },
          { hex: '#E8C5B0', nameAr: 'خوخي فاتح', nameEn: 'Soft Peach' },
          { hex: '#4A6FA5', nameAr: 'أزرق سماوي', nameEn: 'Sky Blue' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'academic-semi-formal',
      titleAr: 'دليل إطلالة حفل التخرج',
      titleEn: 'Graduation Dress Code',
      subtitleAr: 'ملابس شبه رسمية أنيقة لصور تذكارية مميزة',
      subtitleEn: 'Polished semi-formal attire for memorable graduation photos',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بدلة أنيقة أو قميص وبليزر بألوان متناسقة',
      gentlemenDescEn: 'Suit or tailored shirt and blazer',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فستان أنيق أو إطلالة شبه رسمية مريحة',
      ladiesDescEn: 'Elegant dress or smart semi-formal ensemble',
      noteTitleAr: 'ملاحظة',
      noteTitleEn: 'Photo Note',
      noteDescAr: 'الألوان المتناسقة تضفي لمسة رائعة في الصور الجماعية.',
      noteDescEn: 'Coordinated solid tones photograph wonderfully in group portraits.',
    },
  },

  baby_shower: {
    eventTypeId: 'baby_shower',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'soft-nursery-pastels',
    styleOptions: [
      {
        id: 'soft-nursery-pastels',
        nameAr: 'باستيل هادئ للمولود',
        nameEn: 'Soft Nursery Pastels',
        descAr: 'ألوان هادئة ناعمة من السماوي والوردي والنعناعي',
        descEn: 'Gentle baby blue, blush pink, buttercream, and mint',
        previewColors: ['#BFD7EA', '#F4D1DC', '#D8EAD8', '#FBF3D5'],
        menColors: [
          { hex: '#BFD7EA', nameAr: 'سماوي فاتح', nameEn: 'Baby Blue' },
          { hex: '#E5DCCB', nameAr: 'بيج فاتح', nameEn: 'Light Beige' },
          { hex: '#FFFFFF', nameAr: 'أبيض', nameEn: 'White' },
        ],
        womenColors: [
          { hex: '#F4D1DC', nameAr: 'وردي ناعم', nameEn: 'Soft Pink' },
          { hex: '#BFD7EA', nameAr: 'أزرق سماوي', nameEn: 'Baby Blue' },
          { hex: '#D8EAD8', nameAr: 'نعناعي', nameEn: 'Mint' },
          { hex: '#FBF3D5', nameAr: 'أصفر كريمي', nameEn: 'Buttercream' },
        ],
      },
      {
        id: 'neutral-linen',
        nameAr: 'محايد دافئ (Neutral Linen)',
        nameEn: 'Warm Neutral Linen',
        descAr: 'درجات الكريمي والأوف وايت والأخضر الميرمي',
        descEn: 'Gender-neutral oatmeal, cream, and sage tones',
        previewColors: ['#F5EFE6', '#DFD3C3', '#C7D3BF', '#C9B39B'],
        menColors: [
          { hex: '#DFD3C3', nameAr: 'رملي', nameEn: 'Oatmeal' },
          { hex: '#C7D3BF', nameAr: 'ميرمي', nameEn: 'Sage' },
        ],
        womenColors: [
          { hex: '#F5EFE6', nameAr: 'كريمي', nameEn: 'Cream' },
          { hex: '#C7D3BF', nameAr: 'ميرمي ناعم', nameEn: 'Soft Sage' },
          { hex: '#C9B39B', nameAr: 'بيج دافئ', nameEn: 'Warm Beige' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'soft-nursery-pastels',
      titleAr: 'إطلالة استقبال المولود',
      titleEn: 'Baby Shower Dress Code',
      subtitleAr: 'ألوان رقيقة ومشرقة ترحيباً بمولودنا الجديد',
      subtitleEn: 'Light, cheerful tones to welcome our little one',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'قميص فاتح وملابس سمارت كاجوال مريحة',
      gentlemenDescEn: 'Light shirt and comfortable smart-casual attire',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فساتين ناعمة أو إطلالات باستيل مريحة',
      ladiesDescEn: 'Flowy daytime dresses or soft pastel outfits',
      noteTitleAr: 'ملاحظة لطيفة',
      noteTitleEn: 'Sweet Note',
      noteDescAr: 'نفضل الألوان الفاتحة والمبهجة لأجواء استقبال المولود.',
      noteDescEn: 'Bright and gentle colors complement our daytime celebration.',
    },
  },

  anniversary: {
    eventTypeId: 'anniversary',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'gold-champagne-gala',
    styleOptions: [
      {
        id: 'gold-champagne-gala',
        nameAr: 'ذهبي وشامبين فاخر',
        nameEn: 'Gold & Champagne Gala',
        descAr: 'تدرجات الذهبي والأسود والشامبين للذكرى السنوية',
        descEn: 'Timeless gold, champagne, and black gala attire',
        previewColors: ['#1C1C1E', '#D4AF37', '#EFE0C6', '#6E1D2F'],
        menColors: [
          { hex: '#1C1C1E', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#1B2A4A', nameAr: 'كحلي داكن', nameEn: 'Midnight Navy' },
          { hex: '#D4AF37', nameAr: 'لمسة ذهبية', nameEn: 'Gold Tie/Accent' },
        ],
        womenColors: [
          { hex: '#D4AF37', nameAr: 'ذهبي', nameEn: 'Gold' },
          { hex: '#EFE0C6', nameAr: 'شامبين', nameEn: 'Champagne' },
          { hex: '#6E1D2F', nameAr: 'نبيذي فاخر', nameEn: 'Ruby Wine' },
          { hex: '#1C1C1E', nameAr: 'أسود كلاسيكي', nameEn: 'Classic Black' },
        ],
      },
      {
        id: 'silver-sapphire',
        nameAr: 'فضي وياقوتي',
        nameEn: 'Silver & Sapphire Evening',
        descAr: 'إطلالات الفضي والأزرق الملكي',
        descEn: 'Refined silver, sapphire, and charcoal tones',
        previewColors: ['#1E3A5F', '#BFC5CE', '#3A3D40', '#E2E8F0'],
        menColors: [
          { hex: '#1E3A5F', nameAr: 'أزرق ياقوتي', nameEn: 'Sapphire' },
          { hex: '#3A3D40', nameAr: 'رمادي داكن', nameEn: 'Charcoal' },
        ],
        womenColors: [
          { hex: '#BFC5CE', nameAr: 'فضي', nameEn: 'Silver' },
          { hex: '#1E3A5F', nameAr: 'أزرق ملكي', nameEn: 'Sapphire Blue' },
          { hex: '#E2E8F0', nameAr: 'لؤلؤي', nameEn: 'Pearl' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'gold-champagne-gala',
      titleAr: 'إطلالة حفل الذكرى السنوية',
      titleEn: 'Anniversary Dress Code',
      subtitleAr: 'إطلالة مسائية أنيقة احتفاءً بمسيرتنا معاً',
      subtitleEn: 'Timeless evening attire to celebrate our milestone together',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بدلة رسمية أو توكسيدو أنيق',
      gentlemenDescEn: 'Formal dark suit or tuxedo',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'فستان سهرة أنيق بدرجات الذهبي أو الشامبين أو الأسود',
      ladiesDescEn: 'Evening gown or formal dress in gold, champagne, or classic dark tones',
      noteTitleAr: 'ملاحظة',
      noteTitleEn: 'Note',
      noteDescAr: 'يسعدنا حضوركم بأجمل إطلالة مسائية لمشاركتنا هذه الذكرى.',
      noteDescEn: 'Formal evening wear is encouraged for our anniversary dinner.',
    },
  },

  corporate: {
    eventTypeId: 'corporate',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'business-formal',
    styleOptions: [
      {
        id: 'business-formal',
        nameAr: 'رسمي للأعمال (Business Formal)',
        nameEn: 'Business Formal / Executive',
        descAr: 'البدلات الرسمية بالألوان الاحترافية الكلاسيكية',
        descEn: 'Executive tailoring in charcoal, navy, black, and crisp white',
        previewColors: ['#0F172A', '#1E293B', '#475569', '#F8FAFC'],
        menColors: [
          { hex: '#0F172A', nameAr: 'كحلي داكن', nameEn: 'Executive Navy' },
          { hex: '#1E293B', nameAr: 'فحمي', nameEn: 'Charcoal' },
          { hex: '#000000', nameAr: 'أسود', nameEn: 'Black' },
        ],
        womenColors: [
          { hex: '#0F172A', nameAr: 'كحلي رسمي', nameEn: 'Navy' },
          { hex: '#475569', nameAr: 'رمادي احترافي', nameEn: 'Slate' },
          { hex: '#7F1D1D', nameAr: 'عنابي داكن', nameEn: 'Deep Burgundy' },
          { hex: '#F8FAFC', nameAr: 'أبيض كلاسيكي', nameEn: 'Crisp White' },
        ],
      },
      {
        id: 'business-casual',
        nameAr: 'سمارت بيزنس (Business Casual)',
        nameEn: 'Smart Business Casual',
        descAr: 'بليزر أنيق بدون ربطة عنق لفعالية تواصل مريحة',
        descEn: 'Polished blazers and smart separates for networking',
        previewColors: ['#1E3A5F', '#64748B', '#CBD5E1', '#B08968'],
        menColors: [
          { hex: '#1E3A5F', nameAr: 'أزرق رسمي', nameEn: 'Classic Navy' },
          { hex: '#64748B', nameAr: 'رمادي', nameEn: 'Medium Gray' },
          { hex: '#B08968', nameAr: 'بيج أنيق', nameEn: 'Camel' },
        ],
        womenColors: [
          { hex: '#1E3A5F', nameAr: 'كحلي', nameEn: 'Navy' },
          { hex: '#CBD5E1', nameAr: 'رمادي فاتح', nameEn: 'Mist Gray' },
          { hex: '#B08968', nameAr: 'كاميل', nameEn: 'Camel' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'business-formal',
      titleAr: 'قواعد الزي الرسمي للفعالية',
      titleEn: 'Corporate Attire Guidelines',
      subtitleAr: 'إرشادات اللباس الاحترافي للمدعوين والشركاء',
      subtitleEn: 'Recommended professional attire for executives and guests',
      gentlemenTitleAr: 'الحضور — الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'بدلة عمل رسمية بألوان الكحلي أو الفحمي أو الأسود',
      gentlemenDescEn: 'Tailored business suit in navy, charcoal, or black',
      ladiesTitleAr: 'الحضور — السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'بدلة عمل نسائية أو فستان رسمي احترافي',
      ladiesDescEn: 'Executive suit, tailored separates, or formal business dress',
      noteTitleAr: 'ملاحظة تنظيمية',
      noteTitleEn: 'Event Protocol',
      noteDescAr: 'يرجى إحضار بطاقة التعريف أو دعوة الحضور عند التسجيل.',
      noteDescEn: 'Business attire is requested throughout the gala and keynote sessions.',
    },
  },

  conference: {
    eventTypeId: 'conference',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'smart-professional',
    styleOptions: [
      {
        id: 'smart-professional',
        nameAr: 'مهني أنيق (Smart Professional)',
        nameEn: 'Smart Professional',
        descAr: 'زي مهني مريح يناسب جلسات المؤتمر وورش العمل',
        descEn: 'Comfortable professional attire for sessions and panels',
        previewColors: ['#1E3A8A', '#334155', '#94A3B8', '#0D9488'],
        menColors: [
          { hex: '#1E3A8A', nameAr: 'كحلي', nameEn: 'Navy' },
          { hex: '#334155', nameAr: 'رمادي داكن', nameEn: 'Slate' },
          { hex: '#94A3B8', nameAr: 'رمادي فاتح', nameEn: 'Light Gray' },
        ],
        womenColors: [
          { hex: '#1E3A8A', nameAr: 'أزرق رسمي', nameEn: 'Royal Navy' },
          { hex: '#0D9488', nameAr: 'تركواز احترافي', nameEn: 'Teal' },
          { hex: '#334155', nameAr: 'رمادي', nameEn: 'Charcoal' },
        ],
      },
      {
        id: 'tech-casual',
        nameAr: 'كاجوال عصري (Tech Casual)',
        nameEn: 'Modern Tech Casual',
        descAr: 'ملابس مريحة وأنيقة لمؤتمرات التكنولوجيا والابتكار',
        descEn: 'Clean, modern casual layers suited for tech summits',
        previewColors: ['#111827', '#3B82F6', '#6B7280', '#E5E7EB'],
        menColors: [
          { hex: '#111827', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#3B82F6', nameAr: 'أزرق عصري', nameEn: 'Cobalt' },
        ],
        womenColors: [
          { hex: '#111827', nameAr: 'أسود', nameEn: 'Black' },
          { hex: '#6B7280', nameAr: 'رمادي', nameEn: 'Neutral Gray' },
          { hex: '#E5E7EB', nameAr: 'أبيض رمادي', nameEn: 'Off White' },
        ],
      },
    ],
    defaults: {
      enabled: true,
      styleOption: 'smart-professional',
      titleAr: 'إرشادات الزي للمؤتمر',
      titleEn: 'Conference Dress Code',
      subtitleAr: 'زي عملي ومريح لجلسات المؤتمر والتواصل المهني',
      subtitleEn: 'Practical, polished attire for keynote sessions and networking',
      gentlemenTitleAr: 'المشاركون',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'سمارت بيزنس أو قميص وبليزر مريح ليوم المؤتمر',
      gentlemenDescEn: 'Smart business attire or blazer with comfortable footwear',
      ladiesTitleAr: 'المشاركات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'ملابس مهنية أنيقة ومريحة لحضور الجلسات',
      ladiesDescEn: 'Smart professional separates or business-casual dress',
      noteTitleAr: 'نصيحة للحضور',
      noteTitleEn: 'Attendee Tip',
      noteDescAr: 'القاعات مكيفة؛ يُنصح بارتداء سترة خفيفة لراحتكم.',
      noteDescEn: 'Conference halls are air-conditioned; a light jacket is recommended.',
    },
  },

  family_reunion: {
    eventTypeId: 'family_reunion',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'casual-comfortable',
    styleOptions: [
      {
        id: 'casual-comfortable',
        nameAr: 'كاجوال مريح للعائلة (Casual & Comfortable)',
        nameEn: 'Casual & Comfortable',
        descAr: 'ملابس مريحة مناسبة للأنشطة العائلية والصور الجماعية',
        descEn: 'Relaxed everyday attire ideal for family activities and outdoor games',
        previewColors: ['#4A7C59', '#E0A458', '#3D5A80', '#F4F1DE'],
        menColors: [
          { hex: '#3D5A80', nameAr: 'أزرق مريح', nameEn: 'Denim Blue' },
          { hex: '#4A7C59', nameAr: 'أخضر طبيعي', nameEn: 'Forest Green' },
          { hex: '#E0A458', nameAr: 'رملي دافئ', nameEn: 'Warm Khaki' },
        ],
        womenColors: [
          { hex: '#F4F1DE', nameAr: 'كريمي', nameEn: 'Cream' },
          { hex: '#4A7C59', nameAr: 'أخضر هادئ', nameEn: 'Sage' },
          { hex: '#E0A458', nameAr: 'عسلي دافئ', nameEn: 'Honey' },
        ],
      },
      {
        id: 'matching-family-tees',
        nameAr: 'ألوان موحدة لصور العائلة (Coordinated Family Colors)',
        nameEn: 'Coordinated Family Photo Colors',
        descAr: 'درجات الأبيض والأزرق والبيج لصورة العائلة الجماعية',
        descEn: 'Coordinated denim, crisp white, and khaki for the group portrait',
        previewColors: ['#FFFFFF', '#2B4C7E', '#D6C5B3', '#84A59D'],
        menColors: [
          { hex: '#FFFFFF', nameAr: 'أبيض', nameEn: 'White' },
          { hex: '#2B4C7E', nameAr: 'أزرق كلاسيكي', nameEn: 'Classic Blue' },
          { hex: '#D6C5B3', nameAr: 'بيج', nameEn: 'Khaki' },
        ],
        womenColors: [
          { hex: '#FFFFFF', nameAr: 'أبيض', nameEn: 'White' },
          { hex: '#2B4C7E', nameAr: 'أزرق سماوي', nameEn: 'Blue' },
          { hex: '#84A59D', nameAr: 'أخضر ناعم', nameEn: 'Soft Sage' },
        ],
      },
    ],
    defaults: {
      enabled: false,
      styleOption: 'casual-comfortable',
      titleAr: 'إطلالة لقاء العائلة',
      titleEn: 'Reunion Attire Guide',
      subtitleAr: 'ملابس مريحة ومناسبة لأجواء لمّ الشمل والأنشطة',
      subtitleEn: 'Comfortable attire suited for outdoor games and family photos',
      gentlemenTitleAr: 'للرجال والأطفال',
      gentlemenTitleEn: 'Gentlemen & Kids',
      gentlemenDescAr: 'ملابس كاجوال مريحة وأحذية مناسبة للأنشطة',
      gentlemenDescEn: 'Casual comfortable wear and outdoor-friendly shoes',
      ladiesTitleAr: 'للسيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'ملابس مريحة وألوان متناسقة لصور العائلة',
      ladiesDescEn: 'Relaxed daytime attire coordinated for family portraits',
      noteTitleAr: 'نصيحة للصور',
      noteTitleEn: 'Group Photo Tip',
      noteDescAr: 'يُفضل إحضار قطعة خفيفة للمساء إذا كانت الفعالية في الهواء الطلق.',
      noteDescEn: 'Bring a light layer for evening gatherings and outdoor photos.',
    },
  },

  custom: {
    eventTypeId: 'custom',
    supportsLadiesBrownShade: false,
    defaultStyleOption: 'flexible-elegant',
    styleOptions: [
      {
        id: 'flexible-elegant',
        nameAr: 'أنيق ومرن (Smart Elegant)',
        nameEn: 'Smart Elegant',
        descAr: 'إطلالة أنيقة مناسبة لمختلف المناسبات الخاصة',
        descEn: 'Versatile polished attire suited for bespoke gatherings',
        previewColors: ['#2D3142', '#4F5D75', '#BFC0C0', '#C9A96E'],
        menColors: [
          { hex: '#2D3142', nameAr: 'كحلي رمادي', nameEn: 'Slate Navy' },
          { hex: '#4F5D75', nameAr: 'رمادي أزرق', nameEn: 'Steel Gray' },
          { hex: '#C9A96E', nameAr: 'رملي دافئ', nameEn: 'Warm Sand' },
        ],
        womenColors: [
          { hex: '#2D3142', nameAr: 'كحلي', nameEn: 'Deep Slate' },
          { hex: '#C9A96E', nameAr: 'ذهبي هادئ', nameEn: 'Soft Gold' },
          { hex: '#BFC0C0', nameAr: 'فضي ناعم', nameEn: 'Silver Mist' },
        ],
      },
      {
        id: 'casual-relaxed',
        nameAr: 'كاجوال مريح (Relaxed Casual)',
        nameEn: 'Relaxed Casual',
        descAr: 'ملابس مريحة وبسيطة للقاءات الودية',
        descEn: 'Comfortable casual outfits for relaxed gatherings',
        previewColors: ['#606C38', '#DDA15E', '#FEFAE0', '#283618'],
        menColors: [
          { hex: '#606C38', nameAr: 'زيتوني', nameEn: 'Olive' },
          { hex: '#DDA15E', nameAr: 'رملي', nameEn: 'Sand' },
        ],
        womenColors: [
          { hex: '#FEFAE0', nameAr: 'كريمي', nameEn: 'Cream' },
          { hex: '#DDA15E', nameAr: 'دافئ', nameEn: 'Warm Ochre' },
          { hex: '#606C38', nameAr: 'زيتوني ناعم', nameEn: 'Soft Olive' },
        ],
      },
    ],
    defaults: {
      enabled: false,
      styleOption: 'flexible-elegant',
      titleAr: 'دليل إطلالة المناسبة',
      titleEn: 'Event Dress Code',
      subtitleAr: 'إرشادات اللباس المقترحة لضيوفنا الكرام',
      subtitleEn: 'Suggested attire guidelines for our special gathering',
      gentlemenTitleAr: 'الرجال',
      gentlemenTitleEn: 'Gentlemen',
      gentlemenDescAr: 'ملابس أنيقة ومريحة تناسب طابع المناسبة',
      gentlemenDescEn: 'Smart, comfortable attire suited to the occasion',
      ladiesTitleAr: 'السيدات',
      ladiesTitleEn: 'Ladies',
      ladiesDescAr: 'إطلالة أنيقة ومريحة تناسب أجواء الاحتفال',
      ladiesDescEn: 'Polished, comfortable attire suited to the celebration',
      noteTitleAr: 'ملاحظة',
      noteTitleEn: 'Note',
      noteDescAr: 'حضوركم هو أجمل ما يزين مناسبتنا.',
      noteDescEn: 'Your presence is what makes our gathering truly special.',
    },
  },
};

export const getDressCodePresetForEventType = (eventTypeId) => {
  return EVENT_DRESS_CODE_PRESETS[eventTypeId] || EVENT_DRESS_CODE_PRESETS.custom;
};

/**
 * Resolves the effective dress code settings for a specific eventType.
 *
 * ISOLATION GUARANTEE:
 * - Settings for `eventType` are read strictly from `config.dressCode.byEventType[eventType]`
 *   and `EVENT_DRESS_CODE_PRESETS[eventType]`.
 * - Wedding settings (including `ladiesBrownShade` and legacy top-level `dressCode.*` strings)
 *   are NEVER reused automatically for any other event type.
 */
export const resolveDressCodeForEvent = (config = {}, eventTypeOverride = null) => {
  const eventType = eventTypeOverride || config?.eventType || DEFAULT_EVENT_TYPE_ID;
  const preset = getDressCodePresetForEventType(eventType);
  const topDc = config?.dressCode || {};
  const byEventMap = topDc.byEventType && typeof topDc.byEventType === 'object' ? topDc.byEventType : {};
  const eventEntry = byEventMap[eventType] && typeof byEventMap[eventType] === 'object' ? byEventMap[eventType] : {};

  // Backward compatibility ONLY when eventType is 'wedding'
  const isWedding = eventType === 'wedding';
  const legacyWeddingField = (key) => (isWedding ? topDc[key] : undefined);

  const pickText = (key) => {
    const val = eventEntry[key];
    if (typeof val === 'string' && val.trim().length > 0) return val;
    const legacy = legacyWeddingField(key);
    if (typeof legacy === 'string' && legacy.trim().length > 0) return legacy;
    return preset.defaults[key] || '';
  };

  // Enabled state: event-specific override -> global section/dressCode enabled flag -> preset default
  const globalDisabled =
    topDc.enabled === false || config?.sections?.dressCode?.enabled === false;
  const enabled =
    eventEntry.enabled !== undefined
      ? Boolean(eventEntry.enabled) && !globalDisabled
      : !globalDisabled && preset.defaults.enabled !== false;

  // Wedding-specific Ladies' Permitted Solid Brown Shade
  let selectedBrownShade = null;
  let ladiesBrownShade = null;
  if (preset.supportsLadiesBrownShade) {
    const candidateShadeId =
      eventEntry.ladiesBrownShade ||
      legacyWeddingField('ladiesBrownShade') ||
      preset.defaults.ladiesBrownShade ||
      DEFAULT_WEDDING_BROWN_SHADE_ID;
    selectedBrownShade = getWeddingBrownShadeById(candidateShadeId);
    ladiesBrownShade = selectedBrownShade.id;
  }

  // Non-wedding event-specific style option
  let selectedStyleOption = null;
  let styleOption = null;
  if (!preset.supportsLadiesBrownShade && Array.isArray(preset.styleOptions) && preset.styleOptions.length > 0) {
    const candidateStyleId = eventEntry.styleOption || preset.defaultStyleOption;
    selectedStyleOption =
      preset.styleOptions.find((opt) => opt.id === candidateStyleId) || preset.styleOptions[0];
    styleOption = selectedStyleOption.id;
  }

  // Resolve color palettes independently per event type
  const menColors =
    Array.isArray(eventEntry.menColors) && eventEntry.menColors.length > 0
      ? eventEntry.menColors
      : isWedding && Array.isArray(topDc.menColors) && topDc.menColors.length > 0
        ? topDc.menColors
        : selectedStyleOption?.menColors || preset.defaults.menColors || [];

  const womenColors = preset.supportsLadiesBrownShade
    ? selectedBrownShade
      ? [
          {
            hex: selectedBrownShade.hex,
            nameAr: selectedBrownShade.nameAr,
            nameEn: selectedBrownShade.nameEn,
            isSolidBrownShade: true,
          },
        ]
      : []
    : Array.isArray(eventEntry.womenColors) && eventEntry.womenColors.length > 0
      ? eventEntry.womenColors
      : selectedStyleOption?.womenColors || preset.defaults.womenColors || [];

  return {
    eventType,
    enabled,
    supportsLadiesBrownShade: Boolean(preset.supportsLadiesBrownShade),
    ladiesBrownShade,
    selectedBrownShade,
    ladiesBrownShadeOptions: preset.supportsLadiesBrownShade ? WEDDING_LADIES_BROWN_SHADES : [],
    styleOption,
    selectedStyleOption,
    styleOptions: preset.styleOptions || [],
    titleAr: pickText('titleAr'),
    titleEn: pickText('titleEn'),
    subtitleAr: pickText('subtitleAr'),
    subtitleEn: pickText('subtitleEn'),
    gentlemenTitleAr: pickText('gentlemenTitleAr'),
    gentlemenTitleEn: pickText('gentlemenTitleEn'),
    gentlemenDescAr: pickText('gentlemenDescAr'),
    gentlemenDescEn: pickText('gentlemenDescEn'),
    ladiesTitleAr: pickText('ladiesTitleAr'),
    ladiesTitleEn: pickText('ladiesTitleEn'),
    ladiesDescAr: pickText('ladiesDescAr'),
    ladiesDescEn: pickText('ladiesDescEn'),
    noteTitleAr: pickText('noteTitleAr'),
    noteTitleEn: pickText('noteTitleEn'),
    noteDescAr: pickText('noteDescAr'),
    noteDescEn: pickText('noteDescEn'),
    menColors,
    womenColors,
  };
};
