import classifierModel from "../../assets/models/skinscan_classifier.tflite";
import temperatureConfig from "../../assets/models/temperature.json";
import unetModel from "../../assets/models/skinscan_unet.tflite";

export const CLASS_NAMES = [
  "akiec",
  "bcc",
  "bkl",
  "df",
  "mel",
  "nv",
  "vasc",
] as const satisfies readonly string[];

export type SkinClassName = (typeof CLASS_NAMES)[number];
export type SupportedLanguage = "en" | "si" | "ta";
type LabelsByClass = Readonly<Record<SkinClassName, string>>;

export const CLASS_LABELS = {
  en: {
    akiec: "Sun-damaged skin changes",
    bcc: "Basal cell skin cancer",
    bkl: "Benign keratosis",
    df: "Benign skin bump",
    mel: "Melanoma",
    nv: "Common mole",
    vasc: "Blood-vessel skin spot",
  },
  si: {
    akiec: "හිරු එළියෙන් ඇති වූ සමේ වෙනස්කම්",
    bcc: "බාසල් සෛල සමේ පිළිකාව",
    bkl: "හානිකර නොවන සමේ වර්ධනයක්",
    df: "හානිකර නොවන සමේ ගැටිත්තක්",
    mel: "මෙලනෝමා (සමේ පිළිකාවක්)",
    nv: "සාමාන්‍ය සමේ මවුලයක්",
    vasc: "රුධිර නාල ආශ්‍රිත සමේ ලපයක්",
  },
  ta: {
    akiec: "சூரிய ஒளியால் ஏற்பட்ட தோல் மாற்றம்",
    bcc: "அடித்தோல் உயிரணுப் புற்றுநோய்",
    bkl: "தீங்கற்ற தோல் வளர்ச்சி",
    df: "தீங்கற்ற தோல் கட்டி",
    mel: "மெலனோமா (தோல் புற்றுநோய்)",
    nv: "பொதுவான மச்சம்",
    vasc: "இரத்த நாளத் தோல் புள்ளி",
  },
} as const satisfies Readonly<Record<SupportedLanguage, LabelsByClass>>;

export const MODEL_CONFIG = {
  classifierInputSize: 224,
  unetInputSize: 256,
  numClasses: 7,
} as const;

export const MODEL_ASSETS = {
  classifier: classifierModel,
  unet: unetModel,
} as const;

const temperatureValue: unknown = temperatureConfig.temperature;

export const TEMPERATURE =
  typeof temperatureValue === "number" &&
  Number.isFinite(temperatureValue) &&
  temperatureValue > 0
    ? temperatureValue
    : 1.0;

export type ReferenceObject =
  | {
      id: string;
      label: string;
      kind: "coin";
      diameterMm: number;
    }
  | {
      id: string;
      label: string;
      kind: "ruler-card";
      widthMm: number;
      heightMm: number;
    };

export const REFERENCE_OBJECTS = [
  {
    id: "lkr-5-coin",
    label: "LKR 5 coin",
    kind: "coin",
    diameterMm: 23.0,
  },
  {
    id: "custom-20mm-coin",
    label: "Custom 20 mm coin",
    kind: "coin",
    diameterMm: 20.0,
  },
  {
    id: "ruler-card-50mm",
    label: "Ruler card (50 mm)",
    kind: "ruler-card",
    widthMm: 50.0,
    heightMm: 15.0,
  },
] as const satisfies readonly ReferenceObject[];

export const REFERENCE_OBJECT: ReferenceObject = REFERENCE_OBJECTS[0];

function isSkinClassName(className: string): className is SkinClassName {
  return CLASS_NAMES.some((knownClass) => knownClass === className);
}

export function getClassLabel(
  className: string,
  language: SupportedLanguage,
): string {
  if (!isSkinClassName(className)) {
    return className;
  }

  return (
    CLASS_LABELS[language][className] || CLASS_LABELS.en[className] || className
  );
}
