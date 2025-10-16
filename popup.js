// Логика всплывающего окна расширения

class PopupManager {
  constructor() {
    this.contractsData = [];
    this.currentContractIndex = 0;
    this.init();
  }

  async init() {
    await this.loadSavedData();
    this.setupEventListeners();
    this.updateUI();
  }

  setupEventListeners() {
    document.getElementById('startParsing').addEventListener('click', () => this.startParsing());
    document.getElementById('applyFilters').addEventListener('click', () => this.applyFilters());
    document.getElementById('exportExcel').addEventListener('click', () => this.exportToExcel());
    document.getElementById('downloadFiles').addEventListener('click', () => this.downloadFiles());
    document.getElementById('clearData').addEventListener('click', () => this.clearData());
  }

  async startParsing() {
    this.setStatus('Парсинг начат...', 'loading');
    
    try {
      const filters = this.getFilters();
      
      const response = await chrome.runtime.sendMessage({
        action: 'parseCurrentPage',
        filters: filters
      });

      if (response.success) {
        this.contractsData = response.data;
        await this.saveData();
        this.setStatus(`Успешно! Найдено ${this.contractsData.length} контрактов`, 'success');
        this.updateUI();
      } else {
        throw new Error(response.error);
      }
    } catch (error) {
      this.setStatus(`Ошибка: ${error.message}`, 'error');
      console.error('Parsing error:', error);
    }
  }

  getFilters() {
    return {
      searchQuery: document.getElementById('searchQuery').value,
      customerName: document.getElementById('customerName').value,
      supplierInn: document.getElementById('supplierInn').value
    };
  }

  applyFilters() {
    this.updateUI();
  }

  updateUI() {
    this.updateContractsCount();
    
    if (this.contractsData.length > 0) {
      this.displayContractDetails(this.contractsData[this.currentContractIndex]);
    } else {
      this.clearDisplay();
    }
  }

  updateContractsCount() {
    document.getElementById('contractsCount').textContent = this.contractsData.length;
  }

  displayContractDetails(contract) {
    this.displayRequisites(contract.requisites);
    this.displaySupplier(contract.supplier);
    this.displayKTRU(contract.ktru);
    this.displayFiles(contract.files);
  }

  displayRequisites(requisites) {
    const container = document.getElementById('contractDetails');
    
    if (Object.keys(requisites).length === 0) {
      container.innerHTML = '<div class="empty-state">Данные не загружены</div>';
      return;
    }

    container.innerHTML = `
      <div class="contract-item">
        <strong>Номер:</strong> ${requisites.number || 'не указан'}<br>
        <strong>Дата:</strong> ${requisites.date || 'не указана'}<br>
        <strong>Статус:</strong> ${requisites.status || 'не указан'}<br>
        <strong>Заказчик:</strong> ${requisites.customer || 'не указан'}<br>
        <strong>Цена:</strong> ${requisites.price ? `${requisites.price} ${requisites.currency || 'руб.'}` : 'не указана'}
      </div>
    `;
  }

  displaySupplier(supplier) {
    const container = document.getElementById('supplierInfo');
    
    if (!supplier || Object.keys(supplier).length === 0) {
      container.innerHTML = '<div class="empty-state">Данные не загружены</div>';
      return;
    }

    container.innerHTML = `
      <div class="supplier-item">
        <strong>Наименование:</strong> ${supplier.name || 'не указано'}<br>
        <strong>ИНН:</strong> ${supplier.inn || 'не указан'}<br>
        <strong>КПП:</strong> ${supplier.kpp || 'не указан'}<br>
        <strong>Адрес:</strong> ${supplier.address || 'не указан'}<br>
        <strong>Телефон:</strong> ${supplier.contacts?.phone || 'не указан'}<br>
        <strong>Email:</strong> ${supplier.contacts?.email || 'не указан'}
      </div>
    `;
  }

  displayKTRU(ktruList) {
    const container = document.getElementById('ktruList');
    
    if (!ktruList || ktruList.length === 0) {
      container.innerHTML = '<div class="empty-state">Данные не загружены</div>';
      return;
    }

    let html = '';
    ktruList.forEach((item, index) => {
      html += `
        <div class="ktru-item">
          <div class="position-name">${item.name || 'не указано'}</div>
          <div class="unit-price">${item.unitPrice || '0'} руб.</div>
          <div class="quantity">${item.quantity || '0'} ${item.unit || 'шт'}</div>
          <div class="total-price">${item.totalPrice || '0'} руб.</div>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  displayFiles(files) {
    const container = document.getElementById('filesList');
    
    if (!files || files.length === 0) {
      container.innerHTML = '<div class="empty-state">Файлы не найдены</div>';
      return;
    }

    let html = '';
    files.forEach((file, index) => {
      html += `
        <div class="file-item">
          <span class="file-name">${file.fileName}</span>
          <span class="file-size">${file.fileSize || ''}</span>
          <button class="btn-secondary" onclick="popupManager.downloadSingleFile('${file.downloadUrl}', '${file.fileName}')">
            📥
          </button>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  clearDisplay() {
    document.getElementById('contractDetails').innerHTML = '<div class="empty-state">Данные не загружены</div>';
    document.getElementById('supplierInfo').innerHTML = '<div class="empty-state">Данные не загружены</div>';
    document.getElementById('ktruList').innerHTML = '<div class="empty-state">Данные не загружены</div>';
    document.getElementById('filesList').innerHTML = '<div class="empty-state">Файлы не найдены</div>';
  }

  setStatus(message, type = '') {
    const statusEl = document.getElementById('status');
    statusEl.textContent = message;
    statusEl.className = `status ${type}`;
  }

  async downloadSingleFile(url, filename) {
    try {
      await chrome.runtime.sendMessage({
        action: 'downloadFile',
        url: url,
        filename: filename
      });
    } catch (error) {
      console.error('Download error:', error);
    }
  }

  async downloadFiles() {
    if (!this.contractsData.length) return;
    
    this.setStatus('Скачивание файлов...', 'loading');
    
    try {
      for (const contract of this.contractsData) {
        for (const file of contract.files) {
          await this.downloadSingleFile(file.downloadUrl, file.fileName);
          // Задержка чтобы не перегружать сервер
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
      this.setStatus('Все файлы скачаны', 'success');
    } catch (error) {
      this.setStatus('Ошибка скачивания файлов', 'error');
    }
  }

  async exportToExcel() {
    if (!this.contractsData.length) {
      this.setStatus('Нет данных для экспорта', 'error');
      return;
    }

    // Здесь будет логика экспорта в Excel
    // Можно использовать библиотеку SheetJS или простой CSV
    this.exportToCSV();
  }

  exportToCSV() {
    let csvContent = "data:text/csv;charset=utf-8,";
    
    // Заголовки
    csvContent += "Номер контракта;Дата;Статус;Заказчик;Цена;Поставщик;ИНН;Адрес\n";
    
    // Данные
    this.contractsData.forEach(contract => {
      const row = [
        contract.requisites.number,
        contract.requisites.date,
        contract.requisites.status,
        contract.requisites.customer,
        contract.requisites.price,
        contract.supplier.name,
        contract.supplier.inn,
        contract.supplier.address
      ].map(field => `"${field || ''}"`).join(';');
      
      csvContent += row + "\n";
    });

    // Создаем ссылку для скачивания
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "contracts_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    this.setStatus('Данные экспортированы в CSV', 'success');
  }

  async clearData() {
    this.contractsData = [];
    await this.saveData();
    this.updateUI();
    this.setStatus('Данные очищены', 'success');
  }

  async loadSavedData() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'loadData'
      });
      
      if (response.success) {
        this.contractsData = response.data || [];
      }
    } catch (error) {
      console.error('Error loading data:', error);
    }
  }

  async saveData() {
    try {
      await chrome.runtime.sendMessage({
        action: 'saveData',
        data: this.contractsData
      });
    } catch (error) {
      console.error('Error saving data:', error);
    }
  }
}

// Инициализируем при загрузке popup
let popupManager;
document.addEventListener('DOMContentLoaded', () => {
  popupManager = new PopupManager();
});