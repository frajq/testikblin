// Content script - работает на страницах zakupki.gov.ru

class ContentParser {
  constructor() {
    this.init();
  }

  init() {
    console.log('Contract Parser content script loaded');
    this.injectUI();
    this.setupListeners();
  }

  // Внедряем UI элементы на страницу
  injectUI() {
    // Добавляем кнопку парсинга в шапку страницы
    const parserButton = document.createElement('button');
    parserButton.id = 'contract-parser-btn';
    parserButton.innerHTML = '📋 Парсить контракты';
    parserButton.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      z-index: 10000;
      background: #007cba;
      color: white;
      border: none;
      padding: 10px 15px;
      border-radius: 5px;
      cursor: pointer;
      font-size: 14px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    `;

    parserButton.addEventListener('click', () => {
      this.parseCurrentPage();
    });

    document.body.appendChild(parserButton);
  }

  setupListeners() {
    // Слушаем сообщения от background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'parsePage') {
        this.parseCurrentPage().then(data => {
          sendResponse({ success: true, data });
        }).catch(error => {
          sendResponse({ success: false, error: error.message });
        });
        return true;
      }
    });
  }

  // Основная функция парсинга
  async parseCurrentPage() {
    console.log('Starting page parsing...');
    
    const contracts = [];
    
    // Определяем тип страницы и парсим соответственно
    if (window.location.href.includes('/results.html')) {
      // Страница результатов поиска
      contracts.push(...this.parseSearchResults());
    } else if (window.location.href.includes('/view/')) {
      // Страница конкретного контракта
      const contract = this.parseContractDetails();
      if (contract) contracts.push(contract);
    }

    // Сохраняем данные
    await this.saveData(contracts);
    
    return contracts;
  }

  // Парсинг страницы результатов
  parseSearchResults() {
    const contracts = [];
    
    // Ищем блоки с контрактами (селекторы нужно уточнить)
    const contractBlocks = document.querySelectorAll('.search-registry-entry-block, .registry-entry__body');
    
    contractBlocks.forEach((block, index) => {
      try {
        const contract = this.parseContractBlock(block);
        if (contract) {
          contracts.push(contract);
        }
      } catch (error) {
        console.error(`Error parsing contract block ${index}:`, error);
      }
    });

    return contracts;
  }

  // Парсинг блока контракта
  parseContractBlock(block) {
    // Эти селекторы нужно адаптировать под реальную структуру сайта
    return {
      requisites: {
        number: this.extractText(block, '.registry-entry__header-mid__number, .contract-number'),
        date: this.extractText(block, '.registry-entry__body-value, .contract-date'),
        status: this.extractText(block, '.registry-entry__header-mid__title, .contract-status'),
        customer: this.extractText(block, '.registry-entry__body-title, .customer-name'),
        price: this.extractPrice(block, '.price-block, .contract-price')
      },
      // Остальные данные обычно на отдельных страницах
      supplier: {},
      ktru: [],
      files: []
    };
  }

  // Парсинг детальной страницы контракта
  parseContractDetails() {
    return {
      requisites: this.parseRequisites(),
      supplier: this.parseSupplier(),
      ktru: this.parseKTRU(),
      files: this.parseFiles()
    };
  }

  parseRequisites() {
    return {
      number: this.extractText(document, '.cardMainInfo__contractNumber, .contract-number'),
      date: this.extractText(document, '.cardMainInfo__contractDate, .contract-date'),
      status: this.extractText(document, '.cardMainInfo__contractStatus, .contract-status'),
      customer: this.extractText(document, '.customerInfo__name, .customer-name'),
      price: this.extractPrice(document, '.priceInfo__price, .contract-price'),
      currency: this.extractText(document, '.priceInfo__currency, .contract-currency')
    };
  }

  parseSupplier() {
    return {
      name: this.extractText(document, '.supplierInfo__name, .supplier-name'),
      inn: this.extractText(document, '.supplierInfo__inn, .supplier-inn'),
      kpp: this.extractText(document, '.supplierInfo__kpp, .supplier-kpp'),
      address: this.extractText(document, '.supplierInfo__address, .supplier-address'),
      contacts: {
        phone: this.extractText(document, '.supplierInfo__phone, .supplier-phone'),
        email: this.extractText(document, '.supplierInfo__email, .supplier-email')
      }
    };
  }

  parseKTRU() {
    const positions = [];
    const rows = document.querySelectorAll('.ktruTable tr, .positions-table tr');
    
    rows.forEach(row => {
      if (row.cells.length >= 4) {
        positions.push({
          name: row.cells[0]?.textContent?.trim(),
          unitPrice: this.extractPriceFromText(row.cells[1]?.textContent),
          quantity: row.cells[2]?.textContent?.trim(),
          unit: row.cells[3]?.textContent?.trim(),
          totalPrice: this.extractPriceFromText(row.cells[4]?.textContent)
        });
      }
    });

    return positions;
  }

  parseFiles() {
    const files = [];
    const fileLinks = document.querySelectorAll('.documents-list a, .files-list a');
    
    fileLinks.forEach(link => {
      files.push({
        fileName: link.textContent?.trim(),
        downloadUrl: link.href,
        fileSize: this.extractFileSize(link),
        type: this.getFileType(link.href)
      });
    });

    return files;
  }

  // Вспомогательные методы
  extractText(element, selectors) {
    const selectorArray = selectors.split(', ');
    for (const selector of selectorArray) {
      const el = element.querySelector(selector);
      if (el) return el.textContent?.trim() || '';
    }
    return '';
  }

  extractPrice(element, selectors) {
    const text = this.extractText(element, selectors);
    return this.extractPriceFromText(text);
  }

  extractPriceFromText(text) {
    if (!text) return '';
    const match = text.replace(/\s/g, '').match(/(\d+[.,]\d+)/);
    return match ? match[1].replace(',', '.') : '';
  }

  extractFileSize(element) {
    const text = element.textContent || '';
    const match = text.match(/(\d+[\.,]\d+)\s*(MB|KB|ГБ|МБ|КБ)/i);
    return match ? match[0] : '';
  }

  getFileType(url) {
    const ext = url.split('.').pop()?.toLowerCase() || '';
    const types = {
      'pdf': 'PDF',
      'doc': 'DOC', 
      'docx': 'DOCX',
      'xls': 'XLS',
      'xlsx': 'XLSX',
      'zip': 'ZIP',
      'rar': 'RAR'
    };
    return types[ext] || ext.toUpperCase();
  }

  async saveData(contracts) {
    try {
      await chrome.runtime.sendMessage({
        action: 'saveData',
        data: contracts
      });
    } catch (error) {
      console.error('Error saving data:', error);
    }
  }
}

// Инициализируем парсер когда DOM готов
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new ContentParser());
} else {
  new ContentParser();
}