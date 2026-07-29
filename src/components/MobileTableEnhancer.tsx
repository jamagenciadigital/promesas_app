import { useEffect } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';
const INITIAL_ROWS = 12;
const ROW_STEP = 8;

function cleanLabel(value: string | null | undefined) {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function getHeaderLabels(table: HTMLTableElement) {
  const headerCells = Array.from(table.querySelectorAll<HTMLTableCellElement>('thead th'));
  return headerCells.map((cell) => cleanLabel(cell.textContent));
}

function getBodyRows(table: HTMLTableElement) {
  return Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
}

function ensureLoadMore(table: HTMLTableElement) {
  const existing = table.nextElementSibling;
  if (existing?.classList.contains('mobile-table-load-more')) {
    return existing as HTMLButtonElement;
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mobile-table-load-more';
  button.textContent = 'Cargar mas';
  table.insertAdjacentElement('afterend', button);
  return button;
}

function updateRows(table: HTMLTableElement) {
  const rows = getBodyRows(table);
  const visibleLimit = Number(table.dataset.mobileVisibleRows || INITIAL_ROWS);
  let dataRows = 0;
  let hiddenRows = 0;

  rows.forEach((row) => {
    const cells = Array.from(row.children).filter((cell) => cell.tagName === 'TD') as HTMLTableCellElement[];
    const isStateRow = cells.length === 1 && Number(cells[0].colSpan || 1) > 1;

    row.dataset.mobileStateRow = isStateRow ? 'true' : 'false';

    if (isStateRow) {
      row.dataset.mobileHidden = 'false';
      return;
    }

    dataRows += 1;
    const shouldHide = dataRows > visibleLimit;
    row.dataset.mobileHidden = String(shouldHide);
    if (shouldHide) hiddenRows += 1;
  });

  const button = ensureLoadMore(table);
  button.dataset.mobileVisible = hiddenRows > 0 ? 'true' : 'false';
  button.onclick = () => {
    table.dataset.mobileVisibleRows = String(visibleLimit + ROW_STEP);
    updateRows(table);
  };
}

function enhanceTable(table: HTMLTableElement) {
  if (table.dataset.mobileEnhanced === 'true') {
    updateRows(table);
    return;
  }

  const labels = getHeaderLabels(table);
  const rows = getBodyRows(table);

  rows.forEach((row) => {
    const cells = Array.from(row.children).filter((cell) => cell.tagName === 'TD') as HTMLTableCellElement[];
    cells.forEach((cell, index) => {
      if (!cell.dataset.label) {
        cell.dataset.label = labels[index] || '';
      }
    });
  });

  table.dataset.mobileEnhanced = 'true';
  table.dataset.mobileVisibleRows = table.dataset.mobileVisibleRows || String(INITIAL_ROWS);
  table.classList.add('mobile-table-enhanced');
  updateRows(table);
}

function enhanceAllTables() {
  document.querySelectorAll<HTMLTableElement>('table').forEach(enhanceTable);
}

export default function MobileTableEnhancer() {
  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    let ticking = false;

    const run = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        enhanceAllTables();
      });
    };

    const handleScroll = () => {
      if (!media.matches) return;

      document.querySelectorAll<HTMLTableElement>('table.mobile-table-enhanced').forEach((table) => {
        const button = table.nextElementSibling as HTMLElement | null;
        if (!button?.classList.contains('mobile-table-load-more') || button.dataset.mobileVisible !== 'true') return;

        const rect = button.getBoundingClientRect();
        if (rect.top < window.innerHeight + 240) {
          const current = Number(table.dataset.mobileVisibleRows || INITIAL_ROWS);
          table.dataset.mobileVisibleRows = String(current + ROW_STEP);
          updateRows(table);
        }
      });
    };

    run();

    const observer = new MutationObserver(run);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', run);
    media.addEventListener?.('change', run);

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', run);
      media.removeEventListener?.('change', run);
    };
  }, []);

  return null;
}
