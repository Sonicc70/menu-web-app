import type { MenuData, MenuDataV2 } from '../types';

export type ExportSource =
  | {
      kind: 'v1';
      label: 'JSON';
      slug: 'menu';
      jsonText: string;
      csvText: string;
    }
  | {
      kind: 'v2';
      label: 'JSON V2';
      slug: 'menu-v2';
      jsonText: string;
      csvText: string;
    };

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  const escaped = text.replace(/"/g, '""');
  return /[",\r\n]/.test(text) ? `"${escaped}"` : escaped;
}

function buildCsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function menuToCsv(menu: MenuData): string {
  const rows: Array<Array<string | number | null | undefined>> = [
    ['category', 'item', 'description', 'price', 'category_position', 'item_position'],
  ];

  menu.forEach((category, categoryIndex) => {
    category.entries.forEach((entry, itemIndex) => {
      rows.push([
        category.title,
        entry.title,
        entry.description,
        entry.price,
        categoryIndex,
        itemIndex,
      ]);
    });
  });

  return buildCsv(rows);
}

export function menuV2ToCsv(menuV2: MenuDataV2): string {
  const rows: Array<Array<string | number | null | undefined>> = [
    ['category', 'item', 'description', 'price', 'category_position', 'item_position'],
  ];

  menuV2.forEach((category) => {
    category.menuItems.forEach((item) => {
      rows.push([
        category.name,
        item.title,
        item.description,
        item.price,
        category.position,
        item.position,
      ]);
    });
  });

  return buildCsv(rows);
}

export function sanitizeFileStem(fileName: string): string {
  const withoutExtension = fileName.replace(/\.[^./\\]+$/, '').trim();
  const slug = withoutExtension
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

  return slug || 'menu';
}

export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
