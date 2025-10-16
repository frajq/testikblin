// Фоновый скрипт для обработки сообщений и API запросов

class BackgroundService {
  constructor() {
    this.setupListeners();
  }

  setupListeners() {
    // Обработчик сообщений от content script и popup
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Received message:', request);

      switch (request.action) {
        case 'parseCurrentPage':
          this.handleParseCurrentPage(request, sender, sendResponse);
          break;
        
        case 'fetchFromAPI':
          this.handleFetchFromAPI(request, sendResponse);
          break;
        
        case 'downloadFile':
          this.handleDownloadFile(request, sendResponse);
          break;
        
        case 'saveData':
          this.handleSaveData(request, sendResponse);
          break;
        
        case 'loadData':
          this.handleLoadData(request, sendResponse);
          break;
        
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }

      return true; // Показывает, что ответ будет асинхронным
    });
  }

  // Парсинг текущей страницы
  async handleParseCurrentPage(request, sender, sendResponse) {
    try {
      // Получаем активную вкладку
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Выполняем скрипт на странице для парсинга
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        function: parsePageContent,
        args: [request.filters]
      });

      sendResponse({ success: true, data: results[0].result });
    } catch (error) {
      console.error('Parse error:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Запрос к API ГосПлан
  async handleFetchFromAPI(request, sendResponse) {
    try {
      const apiUrl = 'https://v2test.gosplan.info/api/contracts/search';
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(request.filters)
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Обрабатываем данные API в нужный формат
      const processedData = this.processAPIData(data);
      sendResponse({ success: true, data: processedData });
      
    } catch (error) {
      console.error('API fetch error:', error);
      sendResponse({ success: false, error: error.message });
    }
  }

  // Обработка данных от API
  processAPIData(apiData) {
    return apiData.map(contract => ({
      requisites: {
        number: contract.registryNum || contract.contractNumber,
        date: contract.signDate || contract.createDate,
        status: contract.currentStage || contract.status,
        customer: contract.customer?.fullName,
        price: contract.price || contract.contractPrice,
        currency: contract.currency || 'RUB'
      },
      supplier: {
        name: contract.supplier?.fullName,
        inn: contract.supplier?.inn,
        kpp: contract.supplier?.kpp,
        address: contract.supplier?.postAddress || contract.supplier?.legalAddress,
        contacts: {
          phone: contract.supplier?.phone,
          email: contract.supplier?.email
        }
      },
      ktru: (contract.products || []).map(product => ({
        name: product.name,
        unitPrice: product.price,
        quantity: product.quantity,
        unit: product.okei?.name || product.unit,
        totalPrice: product.sum,
        okpd2: product.okpd2?.code
      })),
      files: (contract.documents || []).map(doc => ({
        fileName: doc.fileName,
        fileSize: doc.fileSize,
        downloadUrl: doc.url,
        uploadDate: doc.publishDate,
        type: this.getFileType(doc.fileName)
      }))
    }));
  }

  getFileType(fileName) {
    const ext = fileName.split('.').pop().toLowerCase();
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

  // Скачивание файлов
  async handleDownloadFile(request, sendResponse) {
    try {
      const { url, filename } = request;
      
      // Используем Chrome downloads API для скачивания
      const downloadId = await chrome.downloads.download({
        url: url,
        filename: `contracts/${filename}`,
        saveAs: false
      });

      sendResponse({ success: true, downloadId });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }

  // Сохранение данных в storage
  async handleSaveData(request, sendResponse) {
    try {
      await chrome.storage.local.set({
        'contractsData': request.data,
        'lastUpdate': new Date().toISOString()
      });
      sendResponse({ success: true });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }

  // Загрузка данных из storage
  async handleLoadData(request, sendResponse) {
    try {
      const result = await chrome.storage.local.get(['contractsData', 'lastUpdate']);
      sendResponse({ success: true, data: result.contractsData || [], lastUpdate: result.lastUpdate });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }
}

// Функция для выполнения на странице
function parsePageContent(filters) {
  // Эта функция выполняется в контексте страницы
  // Здесь будет логика парсинга DOM
  console.log('Parsing page with filters:', filters);
  
  // Заглушка - здесь будет реальный парсинг
  return {
    contracts: [],
    pageInfo: {
      url: window.location.href,
      title: document.title
    }
  };
}

// Инициализируем сервис
new BackgroundService();