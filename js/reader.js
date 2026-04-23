const Reader = {
    currentBook: null,
    currentChapterIndex: 0,
    currentPageIndex: 0,
    pages: [],
    isPlaying: false,
    playInterval: null,
    settings: {},
    
    init() {
        this.settings = Storage.getSettings();
        this.applySettings();
    },
    
    async loadBook(book) {
        this.currentBook = book;
        this.currentChapterIndex = book.currentChapter || 0;
        this.currentPageIndex = book.currentPage || 0;
        
        if (book.chapters && book.chapters.length > 0) {
            await this.loadChapter(this.currentChapterIndex);
        }
        
        Storage.addHistory(book);
        
        return true;
    },
    
    async loadChapter(chapterIndex) {
        if (!this.currentBook || !this.currentBook.chapters) {
            return false;
        }
        
        if (chapterIndex < 0 || chapterIndex >= this.currentBook.chapters.length) {
            return false;
        }
        
        this.currentChapterIndex = chapterIndex;
        this.currentPageIndex = 0;
        
        const chapter = this.currentBook.chapters[chapterIndex];
        this.pages = Parser.parseContentToPages(chapter.content, this.settings);
        
        this.updateReaderHeader(chapter.title);
        
        if (this.settings.pageMode === 'page') {
            this.renderPages();
        } else {
            this.renderScroll();
        }
        
        this.updateProgress();
        this.saveProgress();
        
        return true;
    },
    
    updateReaderHeader(chapterTitle) {
        const chapterElement = document.getElementById('reader-chapter');
        if (chapterElement) {
            chapterElement.textContent = chapterTitle || '';
        }
    },
    
    renderScroll() {
        const content = document.getElementById('reader-content');
        const chapter = this.currentBook.chapters[this.currentChapterIndex];
        
        let html = `<h2>${chapter.title}</h2>`;
        const paragraphs = Parser.splitContentToParagraphs(chapter.content);
        
        paragraphs.forEach(para => {
            html += `<p>${para}</p>`;
        });
        
        content.innerHTML = html;
        content.scrollTop = 0;
        
        content.onscroll = () => this.onScroll();
    },
    
    renderPages() {
        const content = document.getElementById('reader-content');
        
        if (this.pages.length === 0) {
            content.innerHTML = '<p>暂无内容</p>';
            return;
        }
        
        let html = '';
        this.pages.forEach((page, index) => {
            const active = index === this.currentPageIndex ? 'active' : '';
            html += `<div class="page ${active}" data-page="${index}">${page}</div>`;
        });
        
        content.innerHTML = html;
    },
    
    onScroll() {
        const content = document.getElementById('reader-content');
        const scrollTop = content.scrollTop;
        const scrollHeight = content.scrollHeight - content.clientHeight;
        
        if (scrollHeight > 0) {
            const progress = (scrollTop / scrollHeight) * 100;
            this.updateProgressUI(progress);
        }
    },
    
    nextPage() {
        if (this.settings.pageMode === 'page') {
            if (this.currentPageIndex < this.pages.length - 1) {
                this.currentPageIndex++;
                this.showCurrentPage();
                this.updateProgress();
                this.saveProgress();
                return true;
            } else {
                return this.nextChapter();
            }
        } else {
            const content = document.getElementById('reader-content');
            const viewHeight = content.clientHeight;
            content.scrollTop += viewHeight * 0.8;
            return true;
        }
    },
    
    prevPage() {
        if (this.settings.pageMode === 'page') {
            if (this.currentPageIndex > 0) {
                this.currentPageIndex--;
                this.showCurrentPage();
                this.updateProgress();
                this.saveProgress();
                return true;
            } else {
                return this.prevChapter();
            }
        } else {
            const content = document.getElementById('reader-content');
            const viewHeight = content.clientHeight;
            content.scrollTop -= viewHeight * 0.8;
            return true;
        }
    },
    
    showCurrentPage() {
        const pages = document.querySelectorAll('.page');
        pages.forEach((page, index) => {
            if (index === this.currentPageIndex) {
                page.classList.add('active');
            } else {
                page.classList.remove('active');
            }
        });
    },
    
    nextChapter() {
        if (this.currentChapterIndex < this.currentBook.totalChapters - 1) {
            return this.loadChapter(this.currentChapterIndex + 1);
        }
        return false;
    },
    
    prevChapter() {
        if (this.currentChapterIndex > 0) {
            return this.loadChapter(this.currentChapterIndex - 1);
        }
        return false;
    },
    
    goToChapter(chapterIndex) {
        return this.loadChapter(chapterIndex);
    },
    
    goToProgress(progress) {
        if (this.settings.pageMode === 'page') {
            const totalPages = this.pages.length;
            const targetPage = Math.floor((progress / 100) * (totalPages - 1));
            this.currentPageIndex = targetPage;
            this.showCurrentPage();
        } else {
            const content = document.getElementById('reader-content');
            const scrollHeight = content.scrollHeight - content.clientHeight;
            content.scrollTop = (progress / 100) * scrollHeight;
        }
        
        this.saveProgress();
    },
    
    updateProgress() {
        let progress = 0;
        
        if (this.settings.pageMode === 'page') {
            const totalPages = this.pages.length;
            if (totalPages > 0) {
                progress = ((this.currentPageIndex + 1) / totalPages) * 100;
            }
        } else {
            const content = document.getElementById('reader-content');
            const scrollHeight = content.scrollHeight - content.clientHeight;
            if (scrollHeight > 0) {
                progress = (content.scrollTop / scrollHeight) * 100;
            }
        }
        
        this.updateProgressUI(progress);
    },
    
    updateProgressUI(progress) {
        const slider = document.getElementById('progress-slider');
        const text = document.getElementById('progress-text');
        
        if (slider) slider.value = progress.toFixed(2);
        if (text) text.textContent = `${progress.toFixed(1)}%`;
    },
    
    saveProgress() {
        if (!this.currentBook) return;
        
        let progress = 0;
        
        if (this.settings.pageMode === 'page') {
            const totalPages = this.pages.length;
            if (totalPages > 0) {
                progress = (this.currentPageIndex / totalPages) * 100;
            }
        }
        
        Storage.updateBookProgress(
            this.currentBook.id,
            progress,
            this.currentChapterIndex,
            this.currentPageIndex
        );
    },
    
    startAutoPlay() {
        if (this.isPlaying) return;
        
        this.isPlaying = true;
        const btn = document.getElementById('btn-play');
        if (btn) btn.textContent = '⏸️';
        
        this.playInterval = setInterval(() => {
            const hasNext = this.nextPage();
            if (!hasNext) {
                this.stopAutoPlay();
            }
        }, this.settings.autoPlaySpeed);
    },
    
    stopAutoPlay() {
        if (!this.isPlaying) return;
        
        this.isPlaying = false;
        const btn = document.getElementById('btn-play');
        if (btn) btn.textContent = '▶️';
        
        if (this.playInterval) {
            clearInterval(this.playInterval);
            this.playInterval = null;
        }
    },
    
    toggleAutoPlay() {
        if (this.isPlaying) {
            this.stopAutoPlay();
        } else {
            this.startAutoPlay();
        }
    },
    
    updateSettings(newSettings) {
        this.settings = { ...this.settings, ...newSettings };
        Storage.saveSettings(this.settings);
        this.applySettings();
        
        if (this.currentBook) {
            this.loadChapter(this.currentChapterIndex);
        }
    },
    
    applySettings() {
        document.documentElement.setAttribute('data-theme', this.settings.theme);
        
        const readerContent = document.getElementById('reader-content');
        if (readerContent) {
            readerContent.style.fontSize = `${this.settings.fontSize}px`;
            readerContent.style.lineHeight = this.settings.lineHeight;
        }
        
        const readerContainer = document.getElementById('reader-container');
        if (readerContainer) {
            if (this.settings.pageMode === 'page') {
                readerContainer.parentElement.classList.add('page-mode-page');
            } else {
                readerContainer.parentElement.classList.remove('page-mode-page');
            }
        }
        
        this.updateSettingsUI();
    },
    
    updateSettingsUI() {
        const fontSizeSlider = document.getElementById('font-size-slider');
        const fontSizeDisplay = document.getElementById('font-size-display');
        const lineHeightSlider = document.getElementById('line-height-slider');
        const speedSlider = document.getElementById('auto-play-speed');
        const speedDisplay = document.getElementById('speed-display');
        const themeBtns = document.querySelectorAll('.theme-btn');
        const pageModeRadios = document.querySelectorAll('input[name="page-mode"]');
        
        if (fontSizeSlider) fontSizeSlider.value = this.settings.fontSize;
        if (fontSizeDisplay) fontSizeDisplay.textContent = `${this.settings.fontSize}px`;
        if (lineHeightSlider) lineHeightSlider.value = this.settings.lineHeight;
        if (speedSlider) speedSlider.value = this.settings.autoPlaySpeed;
        if (speedDisplay) speedDisplay.textContent = `${this.settings.autoPlaySpeed / 1000}秒/页`;
        
        themeBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.theme === this.settings.theme);
        });
        
        pageModeRadios.forEach(radio => {
            radio.checked = radio.value === this.settings.pageMode;
        });
    },
    
    getChapterList() {
        if (!this.currentBook || !this.currentBook.chapters) {
            return [];
        }
        
        return this.currentBook.chapters.map(chapter => ({
            index: chapter.index,
            title: chapter.title,
            isCurrent: chapter.index === this.currentChapterIndex
        }));
    },
    
    closeBook() {
        this.stopAutoPlay();
        this.saveProgress();
        this.currentBook = null;
        this.currentChapterIndex = 0;
        this.currentPageIndex = 0;
        this.pages = [];
    }
};
