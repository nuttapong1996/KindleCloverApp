export const BUSINESS_TIME_ZONE = "Asia/Bangkok";
export const BUSINESS_CURRENCY = "THB";

export const applications = {
  farm: { name: "Farm", description: "จัดการรอบปลูก งาน และผลผลิต" },
  pos: { name: "POS", description: "จัดการสินค้า สต๊อก และการขาย" },
} as const;

export type Application = keyof typeof applications;

export function formatDecimal(value: string, minimumFractionDigits = 0): string {
  const [integer, rawFraction = ""] = value.split(".");
  const fraction = rawFraction.replace(/0+$/, "").padEnd(minimumFractionDigits, "0");
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? `.${fraction}` : "");
}
