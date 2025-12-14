/**
 * Loading Screen Controller with Self-Update Support
 */
const Loading = {
  progress: 0,
  steps: [
    { progress: 10, status: 'Проверка обновлений...' },
    { progress: 30, status: 'Загрузка настроек...' },
    { progress: 50, status: 'Проверка сетевых модулей...' },
    { progress: 70, status: 'Подключение к серверам...' },
    { progress: 90, status: 'Подготовка интерфейса...' },
    { progress: 100, status: 'Готово!' }
  ],
  currentStep: 0,
  updateAvailable: null,
  isUpdating: false,

  init() {
    this.progressBar = document.getElementById('loadingProgress');
    this.statusText = document.getElementById('loadingStatus');
    this.loadingScreen = document.getElementById('loadingScreen');
    this.launcher = document.getElementById('launcher');
    this.loadingContent = document.querySelector('.loading-content');
  },

  setProgress(percent, status) {
    if (this.progressBar) {
      this.progressBar.style.width = percent + '%';
    }
    if (this.statusText && status) {
      this.statusText.textContent = status;
    }
    this.progress = percent;
  },

  nextStep() {
    if (this.currentStep < this.steps.length) {
      const step = this.steps[this.currentStep];
      this.setProgress(step.progress, step.status);
      this.currentStep++;
    }
  },

  async start() {
    this.init();

    // Step 1: Check for launcher updates
    this.nextStep();
    await this.checkForUpdates();
    
    // If update is being applied, don't continue
    if (this.isUpdating) return;
    
    await this.delay(100);

    // Step 2: Load settings
    this.nextStep();
    await this.delay(150);

    // Step 3: Skip bypass download check - only launcher updates
    this.nextStep();
    await this.delay(150);

    // Step 4: Connect
    this.nextStep();
    if (window.electronAPI) {
      try {
        await window.electronAPI.getBypassStatus();
      } catch (e) {
        console.log('Network check error:', e);
      }
    }
    await this.delay(150);

    // Step 5: Prepare UI
    this.nextStep();
    await this.delay(100);

    // Step 6: Done
    this.nextStep();
    await this.delay(100);

    // Check Telegram verification before showing launcher
    await this.checkTelegramVerification();
  },

  /**
   * Check if user has verified Telegram channel membership
   */
  async checkTelegramVerification() {
    if (!window.electronAPI || !window.electronAPI.getTelegramVerified) {
      this.finish();
      return;
    }

    try {
      const verified = await window.electronAPI.getTelegramVerified();
      
      if (!verified) {
        // Show Telegram verification modal
        this.showTelegramModal();
      } else {
        // User already verified, continue
        this.finish();
      }
    } catch (e) {
      console.log('Telegram verification check error:', e);
      this.finish();
    }
  },

  /**
   * Show Telegram channel verification modal with bot code verification
   */
  showTelegramModal() {
    if (this.loadingContent) {
      this.loadingContent.innerHTML = `
        <div class="telegram-verification">
          <div class="telegram-logo">🤖</div>
          <div class="telegram-title">Верификация через Telegram</div>
          <div class="telegram-message">
            <p>Для использования лаунчера необходимо подтвердить подписку на канал через нашего бота.</p>
          </div>
          
          <div class="telegram-steps">
            <div class="telegram-step">
              <div class="step-number">1</div>
              <div class="step-content">
                <div class="step-title">Откройте бота и подпишитесь на канал</div>
                <div class="step-desc">Бот проверит подписку и выдаст код</div>
              </div>
            </div>
            <button class="telegram-btn" id="openBotBtn">
              <span class="telegram-icon">🤖</span>
              <span>Открыть бота</span>
            </button>
            
            <div class="telegram-step">
              <div class="step-number">2</div>
              <div class="step-content">
                <div class="step-title">Введите код из бота</div>
                <div class="step-desc">Скопируйте код, который вам выдал бот</div>
              </div>
            </div>
            <div class="telegram-code-input">
              <input type="text" id="verificationCode" placeholder="Введите код" maxlength="20" autocomplete="off">
            </div>
          </div>
          
          <button class="telegram-verify-btn" id="verifyCodeBtn">
            Подтвердить код →
          </button>
          <div class="telegram-error" id="verificationError" style="display: none;"></div>
        </div>
      `;
      
      // Add event listeners
      const openBotBtn = document.getElementById('openBotBtn');
      const verifyCodeBtn = document.getElementById('verifyCodeBtn');
      const codeInput = document.getElementById('verificationCode');
      
      if (openBotBtn) {
        openBotBtn.addEventListener('click', () => this.openTelegramBot());
      }
      
      if (verifyCodeBtn) {
        verifyCodeBtn.addEventListener('click', () => this.verifyCode());
      }
      
      // Allow Enter key to submit
      if (codeInput) {
        codeInput.addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            this.verifyCode();
          }
        });
      }
    }
  },

  /**
   * Open Telegram bot
   */
  async openTelegramBot() {
    if (window.electronAPI && window.electronAPI.openTelegramBot) {
      await window.electronAPI.openTelegramBot();
    }
  },

  /**
   * Open Telegram channel
   */
  async openTelegramChannel() {
    if (window.electronAPI && window.electronAPI.openTelegramChannel) {
      await window.electronAPI.openTelegramChannel();
    }
  },

  /**
   * Verify code through backend API
   */
  async verifyCode() {
    const codeInput = document.getElementById('verificationCode');
    const verifyBtn = document.getElementById('verifyCodeBtn');
    const errorDiv = document.getElementById('verificationError');
    
    const code = codeInput ? codeInput.value.trim() : '';
    
    if (!code) {
      this.showVerificationError('Введите код из бота');
      return;
    }
    
    // Disable button and show loading
    if (verifyBtn) {
      verifyBtn.textContent = 'Проверка...';
      verifyBtn.disabled = true;
    }
    if (codeInput) {
      codeInput.disabled = true;
    }
    if (errorDiv) {
      errorDiv.style.display = 'none';
    }

    try {
      // Call API to verify the code
      if (window.electronAPI && window.electronAPI.verifyTelegramCode) {
        const result = await window.electronAPI.verifyTelegramCode(code);
        
        if (result.success) {
          // Mark as verified
          await window.electronAPI.setTelegramVerified(true);
          
          // Show success message
          this.showVerificationSuccess();
        } else {
          // Show error
          this.showVerificationError(result.error || 'Неверный код. Попробуйте ещё раз.');
          
          // Re-enable inputs
          if (verifyBtn) {
            verifyBtn.textContent = 'Подтвердить код →';
            verifyBtn.disabled = false;
          }
          if (codeInput) {
            codeInput.disabled = false;
            codeInput.focus();
            codeInput.select();
          }
        }
      }
    } catch (e) {
      console.error('Verification error:', e);
      this.showVerificationError('Ошибка подключения. Попробуйте позже.');
      
      // Re-enable inputs
      if (verifyBtn) {
        verifyBtn.textContent = 'Подтвердить код →';
        verifyBtn.disabled = false;
      }
      if (codeInput) {
        codeInput.disabled = false;
      }
    }
  },

  /**
   * Show verification error message
   */
  showVerificationError(message) {
    const errorDiv = document.getElementById('verificationError');
    if (errorDiv) {
      errorDiv.textContent = message;
      errorDiv.style.display = 'block';
    }
  },

  /**
   * Show verification success and continue to launcher
   */
  async showVerificationSuccess() {
    if (this.loadingContent) {
      this.loadingContent.innerHTML = `
        <div class="telegram-verification">
          <div class="telegram-logo success">✓</div>
          <div class="telegram-title">Верификация успешна!</div>
          <div class="telegram-message">
            <p>Добро пожаловать в сообщество RobBob!</p>
          </div>
        </div>
      `;
    }
    
    await this.delay(1500);
    this.finish();
  },

  /**
   * Check for launcher updates - АВТОМАТИЧЕСКИ скачивает без вопросов
   */
  async checkForUpdates() {
    if (!window.electronAPI || !window.electronAPI.checkLauncherUpdate) {
      return;
    }

    try {
      const result = await window.electronAPI.checkLauncherUpdate();
      
      if (result && result.hasUpdate && result.downloadUrl) {
        this.updateAvailable = result;
        // Автоматически начинаем скачивание без вопросов
        this.startUpdate(result.downloadUrl);
        return; // Update is downloading
      }
    } catch (e) {
      console.log('Update check error:', e);
    }
  },

  /**
   * Start the update process - АВТОМАТИЧЕСКОЕ скачивание
   */
  async startUpdate(downloadUrl) {
    this.isUpdating = true;
    
    // Показываем экран автоматической загрузки обновления
    if (this.loadingContent) {
      const versionText = this.updateAvailable
        ? `${this.updateAvailable.currentVersion} → ${this.updateAvailable.latestVersion}`
        : '';
        
      this.loadingContent.innerHTML = `
        <div class="loading-logo">ROBBOB</div>
        <div class="loading-subtitle">Скачивание обновления...</div>
        ${versionText ? `<div class="update-version-info">${versionText}</div>` : ''}
        <div class="loading-bar">
          <div class="loading-progress" id="loadingProgress" style="width: 0%"></div>
        </div>
        <div class="loading-status" id="loadingStatus">Подключение к серверу...</div>
      `;
      
      this.progressBar = document.getElementById('loadingProgress');
      this.statusText = document.getElementById('loadingStatus');
    }

    // Listen for update progress
    if (window.electronAPI && window.electronAPI.onUpdateProgress) {
      window.electronAPI.onUpdateProgress((data) => {
        this.setProgress(data.percent, data.status);
      });
    }

    // Start download
    try {
      const result = await window.electronAPI.downloadLauncherUpdate(downloadUrl);
      
      if (!result.success) {
        this.showUpdateError(result.error || 'Ошибка обновления');
      }
      // If successful, app will restart automatically
    } catch (e) {
      this.showUpdateError(e.message);
    }
  },

  /**
   * Show update error
   */
  showUpdateError(message) {
    if (this.loadingContent) {
      // Обновление обязательно - только кнопка повторить
      this.loadingContent.innerHTML = `
        <div class="loading-logo">ROBBOB</div>
        <div class="update-error">
          <div class="error-icon">✕</div>
          <div class="error-message">${message}</div>
          <button class="update-btn primary" id="retryUpdateBtn">Попробовать снова</button>
        </div>
        <div class="update-notice">Обновление обязательно для продолжения работы</div>
      `;

      document.getElementById('retryUpdateBtn').addEventListener('click', () => {
        if (this.updateAvailable) {
          this.startUpdate(this.updateAvailable.downloadUrl);
        }
      });
    }
  },

  /**
   * Continue without updating
   */
  continueWithoutUpdate() {
    this.isUpdating = false;
    this.updateAvailable = null;
    
    // Reset UI
    if (this.loadingContent) {
      this.loadingContent.innerHTML = `
        <div class="loading-logo">ROBBOB</div>
        <div class="loading-subtitle">Запуск лаунчера...</div>
        <div class="loading-bar">
          <div class="loading-progress" id="loadingProgress" style="width: 0%"></div>
        </div>
        <div class="loading-status" id="loadingStatus">Загрузка...</div>
      `;
      
      this.progressBar = document.getElementById('loadingProgress');
      this.statusText = document.getElementById('loadingStatus');
    }
    
    // Continue loading
    this.currentStep = 1; // Skip update check
    this.continueLoading();
  },

  /**
   * Continue loading after update check
   */
  async continueLoading() {
    // Step 2: Load settings
    this.nextStep();
    await this.delay(150);

    // Step 3: Skip bypass download
    this.nextStep();
    await this.delay(150);

    // Step 4: Connect
    this.nextStep();
    await this.delay(150);

    // Step 5: Prepare UI
    this.nextStep();
    await this.delay(100);

    // Step 6: Done
    this.nextStep();
    await this.delay(100);

    // Check Telegram verification before showing launcher
    await this.checkTelegramVerification();
  },

  finish() {
    // Show launcher
    if (this.launcher) {
      this.launcher.style.display = 'flex';
    }

    // Hide loading screen with animation
    if (this.loadingScreen) {
      this.loadingScreen.classList.add('hidden');

      // Remove from DOM after animation
      setTimeout(() => {
        if (this.loadingScreen) {
          this.loadingScreen.remove();
        }
      }, 500);
    }
  },

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
};

// Start loading when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  Loading.start();
});
