const App = {
    currentView: 'bookshelf',
    
    init() {
        Reader.init();
        this.bindEvents();
        this.loadBookshelf();
        this.loadHistory();
    },
    
    bindEvents() {
        document.getElementById('btn-library').addEventListener('click', () => {
            this.switchView('bookshelf');
        });
        
        document.getElementById('btn-history').addEventListener('click', () => {
            this.switchView('history');
        });
        
        document.getElementById('btn-settings').addEventListener('click', () => {
            this.showModal('settings-modal');
        });
        
        document.getElementById('btn-upload').addEventListener('click', () => {
            this.triggerUpload();
        });
        
        document.getElementById('btn-upload-empty').addEventListener('click', () => {
            this.triggerUpload();
        });
        
        document.getElementById('file-input').addEventListener('change', (e) => {
            this.handleFileUpload(e);
        });
        
        document.getElementById('btn-clear-history').addEventListener('click', () => {
            if (confirm('确定要清空所有阅读记录吗？')) {
                Storage.clearHistory();
                this.loadHistory();
            }
        });
        
        document.getElementById('btn-prev').addEventListener('click', () => {
            Reader.prevPage();
        });
        
        document.getElementById('btn-next').addEventListener('click', () => {
            Reader.nextPage();
        });
        
        document.getElementById('btn-play').addEventListener('click', () => {
            Reader.toggleAutoPlay();
        });
        
        document.getElementById('btn-chapters').addEventListener('click', () => {
            this.showChapterList();
        });
        
        document.getElementById('btn-reader-settings').addEventListener('click', () => {
            this.showModal('settings-modal');
        });
        
        document.getElementById('btn-back').addEventListener('click', () => {
            this.goBack();
        });
        
        document.getElementById('btn-back-library').addEventListener('click', () => {
            this.goBack();
        });
        
        document.getElementById('progress-slider').addEventListener('input', (e) => {
            const progress = parseFloat(e.target.value);
            Reader.goToProgress(progress);
        });
        
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', () => {
                this.hideAllModals();
            });
        });
        
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideAllModals();
                }
            });
        });
        
        document.getElementById('btn-font-increase').addEventListener('click', () => {
            const newSize = Math.min(Reader.settings.fontSize + 2, 32);
            Reader.updateSettings({ fontSize: newSize });
        });
        
        document.getElementById('btn-font-decrease').addEventListener('click', () => {
            const newSize = Math.max(Reader.settings.fontSize - 2, 12);
            Reader.updateSettings({ fontSize: newSize });
        });
        
        document.getElementById('font-size-slider').addEventListener('input', (e) => {
            Reader.updateSettings({ fontSize: parseInt(e.target.value) });
        });
        
        document.getElementById('line-height-slider').addEventListener('input', (e) => {
            Reader.updateSettings({ lineHeight: parseFloat(e.target.value) });
        });
        
        document.querySelectorAll('input[name="page-mode"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                Reader.updateSettings({ pageMode: e.target.value });
            });
        });
        
        document.getElementById('auto-play-speed').addEventListener('input', (e) => {
            const speed = parseInt(e.target.value);
            const display = document.getElementById('speed-display');
            display.textContent = `${speed / 1000}秒/页`;
            Reader.updateSettings({ autoPlaySpeed: speed });
        });
        
        document.querySelectorAll('.theme-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const theme = btn.dataset.theme;
                Reader.updateSettings({ theme: theme });
            });
        });
        
        document.addEventListener('keydown', (e) => {
            if (this.currentView === 'reader') {
                this.handleKeyboard(e);
            }
        });
        
        let touchStartX = 0;
        let touchStartY = 0;
        
        document.getElementById('reader-content').addEventListener('touchstart', (e) => {
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        });
        
        document.getElementById('reader-content').addEventListener('touchend', (e) => {
            const touchEndX = e.changedTouches[0].clientX;
            const touchEndY = e.changedTouches[0].clientY;
            
            const deltaX = touchStartX - touchEndX;
            const deltaY = touchStartY - touchEndY;
            
            if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
                if (deltaX > 0) {
                    Reader.nextPage();
                } else {
                    Reader.prevPage();
                }
            }
        });
    },
    
    handleKeyboard(e) {
        switch(e.key) {
            case 'ArrowRight':
            case ' ':
                e.preventDefault();
                Reader.nextPage();
                break;
            case 'ArrowLeft':
                e.preventDefault();
                Reader.prevPage();
                break;
            case 'ArrowDown':
                e.preventDefault();
                Reader.nextChapter();
                break;
            case 'ArrowUp':
                e.preventDefault();
                Reader.prevChapter();
                break;
            case ' ':
                e.preventDefault();
                Reader.toggleAutoPlay();
                break;
            case 'Escape':
                this.switchView('bookshelf');
                break;
        }
    },
    
    switchView(viewName) {
        if (this.currentView === 'reader' && viewName !== 'reader') {
            Reader.closeBook();
        }
        
        this.currentView = viewName;
        
        document.querySelectorAll('.view').forEach(view => {
            view.classList.remove('active');
        });
        
        const targetView = document.getElementById(`${viewName}-view`);
        if (targetView) {
            targetView.classList.add('active');
        }
        
        if (viewName === 'bookshelf') {
            this.loadBookshelf();
        } else if (viewName === 'history') {
            this.loadHistory();
        }
    },
    
    triggerUpload() {
        document.getElementById('file-input').click();
    },
    
    async handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            const book = await Parser.parseFile(file);
            
            const existingBooks = Storage.getBooks();
            const existing = existingBooks.find(b => 
                b.title === book.title && b.fileType === book.fileType
            );
            
            if (existing) {
                const overwrite = confirm(`"${book.title}" 已存在于书库中，是否覆盖？`);
                if (!overwrite) {
                    e.target.value = '';
                    return;
                }
                book.progress = existing.progress;
                book.currentChapter = existing.currentChapter;
                book.currentPage = existing.currentPage;
            }
            
            Storage.addBook(book);
            this.loadBookshelf();
            
            e.target.value = '';
            
            const openNow = confirm(`书籍 "${book.title}" 上传成功！是否立即打开？`);
            if (openNow) {
                this.openBook(book.id);
            }
            
        } catch (error) {
            alert(`上传失败: ${error.message}`);
            e.target.value = '';
        }
    },
    
    loadBookshelf() {
        const books = Storage.getBooks();
        const container = document.getElementById('bookshelf-list');
        
        if (books.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>书架空空如也，快去上传书籍吧！</p>
                    <button id="btn-upload-empty" class="btn-primary" onclick="App.triggerUpload()">📤 上传第一本书</button>
                </div>
            `;
            return;
        }
        
        let html = '';
        books.forEach(book => {
            const progress = book.progress || 0;
            html += `
                <div class="book-card" data-id="${book.id}">
                    <div class="book-cover">📖</div>
                    <div class="book-info">
                        <div class="book-title" title="${this.escapeHtml(book.title)}">${this.escapeHtml(book.title)}</div>
                        <div class="book-progress">
                            ${progress > 0 ? `进度: ${progress.toFixed(1)}%` : '未阅读'}
                            ${book.author ? ` | ${this.escapeHtml(book.author)}` : ''}
                        </div>
                    </div>
                    <div class="book-card-actions">
                        <button class="btn-icon" onclick="App.openBook('${book.id}')">打开</button>
                        <button class="btn-icon" onclick="App.deleteBook('${book.id}')">删除</button>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
    },
    
    goBack() {
        this.switchView('bookshelf');
        document.getElementById('header').style.display = '';
    },
    
    openBook(bookId) {
        const book = Storage.getBook(bookId);
        if (!book) {
            alert('书籍不存在');
            return;
        }
        
        this.switchView('reader');
        
        document.getElementById('reader-title').textContent = book.title || '';
        
        Reader.loadBook(book).then(() => {
            if (Reader.currentBook && Reader.currentBook.chapters && Reader.currentBook.chapters[Reader.currentChapterIndex]) {
                document.getElementById('reader-chapter').textContent = 
                    Reader.currentBook.chapters[Reader.currentChapterIndex].title || '';
            }
        });
    },
    
    deleteBook(bookId) {
        const book = Storage.getBook(bookId);
        if (!book) return;
        
        if (confirm(`确定要删除 "${book.title}" 吗？`)) {
            Storage.removeBook(bookId);
            this.loadBookshelf();
        }
    },
    
    loadHistory() {
        const history = Storage.getHistory();
        const container = document.getElementById('history-list');
        
        if (history.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>暂无阅读记录</p>
                </div>
            `;
            return;
        }
        
        let html = '';
        history.forEach(item => {
            const date = new Date(item.readAt);
            const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
            
            html += `
                <div class="history-item" onclick="App.openBook('${item.id}')">
                    <div class="book-icon">📖</div>
                    <div class="book-details">
                        <div class="book-name">${this.escapeHtml(item.title)}</div>
                        <div class="book-meta">
                            <span>进度: ${(item.progress || 0).toFixed(1)}%</span>
                            <span>阅读时间: ${dateStr}</span>
                        </div>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
    },
    
    showChapterList() {
        const chapters = Reader.getChapterList();
        const container = document.getElementById('chapter-list');
        
        if (chapters.length === 0) {
            container.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--text-secondary);">暂无章节</div>';
        } else {
            let html = '';
            chapters.forEach(chapter => {
                const active = chapter.isCurrent ? 'active' : '';
                html += `
                    <div class="chapter-item ${active}" onclick="App.goToChapter(${chapter.index})">
                        ${this.escapeHtml(chapter.title)}
                    </div>
                `;
            });
            container.innerHTML = html;
        }
        
        this.showModal('chapter-modal');
    },
    
    goToChapter(index) {
        Reader.goToChapter(index);
        this.hideAllModals();
    },
    
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add('active');
        }
    },
    
    hideAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.remove('active');
        });
    },
    
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
