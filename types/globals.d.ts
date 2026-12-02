/* ชนิดข้อมูลเสริมสำหรับตรวจ src/js เท่านั้น */
export {};
declare global {
  /** supabase-js จาก CDN */
  const supabase: { createClient(url: string, key: string): any };
  /** SheetJS (xlsx) จาก CDN */
  const XLSX: any;
  interface Window {
    [k: string]: any;
  }
  /* DOM แบบหลวม: โค้ดหาอิลิเมนต์ด้วย id แล้วใช้ value / checked / valueAsDate ตรง ๆ */
  type LooseEl = HTMLInputElement & HTMLFormElement & HTMLSelectElement & { [k: string]: any };
  interface Document { getElementById(elementId: string): LooseEl | null; }
  interface ParentNode {
    querySelector(selectors: string): LooseEl | null;
    querySelectorAll(selectors: string): NodeListOf<LooseEl>;
  }
  interface Element { closest(selectors: string): LooseEl | null; }
}
