const Parser = {
    async parseFile(file) {
        const extension = file.name.split('.').pop().toLowerCase();
        
        if (extension === 'txt') {
            return this.parseTxt(file);
        } else if (extension === 'epub') {
            return this.parseEpub(file);
        } else {
            throw new Error('不支持的文件格式，请上传txt或epub文件');
        }
    },

    async parseTxt(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            
            reader.onload = (e) => {
                const content = e.target.result;
                const book = this.parseTxtContent(content, file.name);
                resolve(book);
            };
            
            reader.onerror = () => {
                reject(new Error('文件读取失败'));
            };
            
            reader.readAsText(file, 'UTF-8');
        });
    },

    parseTxtContent(content, fileName) {
        const title = fileName.replace(/\.[^/.]+$/, '');
        const chapters = this.extractChapters(content);
        
        return {
            id: this.generateId(title),
            title: title,
            chapters: chapters,
            totalChapters: chapters.length,
            rawContent: content,
            fileType: 'txt',
            addedAt: Date.now()
        };
    },

    extractChapters(content) {
        const chapterPatterns = [
            /^\s*第\s*([一二三四五六七八九十百千万零\d]+)\s*[章节回]\s*.+$/gm,
            /^\s*Chapter\s*\d+.*$/gim,
            /^\s*[一二三四五六七八九十百千万]+\s*[、.\s].+$/gm,
            /^\s*\d+\s*[、.\s].+$/gm
        ];

        let chapterMatches = [];
        
        for (const pattern of chapterPatterns) {
            const matches = this.findChapterMatches(content, pattern);
            if (matches.length > chapterMatches.length) {
                chapterMatches = matches;
            }
        }

        if (chapterMatches.length === 0) {
            return [{
                index: 0,
                title: '正文',
                content: content
            }];
        }

        const chapters = [];
        
        for (let i = 0; i < chapterMatches.length; i++) {
            const match = chapterMatches[i];
            const nextMatch = chapterMatches[i + 1];
            
            const chapterContent = content.slice(
                match.index,
                nextMatch ? nextMatch.index : content.length
            );

            chapters.push({
                index: i,
                title: match.title.trim(),
                content: chapterContent
            });
        }

        const beforeFirst = content.slice(0, chapterMatches[0].index).trim();
        if (beforeFirst.length > 0) {
            chapters.unshift({
                index: 0,
                title: '前言/序章',
                content: beforeFirst
            });
            
            chapters.forEach((chapter, index) => {
                chapter.index = index;
            });
        }

        return chapters;
    },

    findChapterMatches(content, pattern) {
        const matches = [];
        let match;
        
        const regex = new RegExp(pattern.source, pattern.flags);
        
        while ((match = regex.exec(content)) !== null) {
            matches.push({
                title: match[0],
                index: match.index
            });
        }
        
        return matches;
    },

    parseContentToPages(content, settings) {
        const paragraphs = this.splitContentToParagraphs(content);
        return this.groupParagraphsToPages(paragraphs, settings);
    },

    splitContentToParagraphs(content) {
        const lines = content.split(/\r?\n/);
        const paragraphs = [];
        let currentParagraph = '';

        for (const line of lines) {
            const trimmed = line.trim();
            
            if (trimmed.length === 0) {
                if (currentParagraph.length > 0) {
                    paragraphs.push(this.formatParagraph(currentParagraph));
                    currentParagraph = '';
                }
            } else {
                if (currentParagraph.length > 0) {
                    currentParagraph += ' ';
                }
                currentParagraph += trimmed;
            }
        }

        if (currentParagraph.length > 0) {
            paragraphs.push(this.formatParagraph(currentParagraph));
        }

        return paragraphs;
    },

    formatParagraph(text) {
        return text.replace(/\s+/g, ' ');
    },

    groupParagraphsToPages(paragraphs, settings) {
        const pages = [];
        const charLimit = this.calculateCharLimit(settings);
        let currentPage = '';
        let currentPageChars = 0;

        for (const paragraph of paragraphs) {
            const paraLength = paragraph.length + 2;

            if (currentPageChars + paraLength > charLimit && currentPageChars > 0) {
                pages.push(currentPage);
                currentPage = `<p>${paragraph}</p>`;
                currentPageChars = paraLength;
            } else {
                if (currentPage.length > 0) {
                    currentPage += `<p>${paragraph}</p>`;
                } else {
                    currentPage = `<p>${paragraph}</p>`;
                }
                currentPageChars += paraLength;
            }
        }

        if (currentPage.length > 0) {
            pages.push(currentPage);
        }

        return pages;
    },

    calculateCharLimit(settings) {
        const fontSize = settings.fontSize || 16;
        const lineHeight = settings.lineHeight || 1.8;
        
        const baseLimit = 800;
        const adjustment = (fontSize - 16) * 20;
        
        return Math.max(300, baseLimit - adjustment);
    },

    async parseEpub(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            
            reader.onload = async (e) => {
                try {
                    const content = e.target.result;
                    const book = await this.parseEpubContent(content, file.name);
                    resolve(book);
                } catch (err) {
                    reject(err);
                }
            };
            
            reader.onerror = () => {
                reject(new Error('EPUB文件读取失败'));
            };
            
            reader.readAsArrayBuffer(file);
        });
    },

    async parseEpubContent(arrayBuffer, fileName) {
        try {
            const JSZip = window.JSZip || (await this.loadJSZip());
            const zip = await JSZip.loadAsync(arrayBuffer);
            
            const opfPath = await this.findOpfPath(zip);
            const opfContent = await zip.file(opfPath).async('string');
            const opfDir = opfPath.substring(0, opfPath.lastIndexOf('/') + 1);
            
            const metadata = this.parseOpfMetadata(opfContent);
            const manifest = this.parseOpfManifest(opfContent);
            const spine = this.parseOpfSpine(opfContent);
            
            const chapters = [];
            for (let i = 0; i < spine.length; i++) {
                const itemId = spine[i];
                const item = manifest[itemId];
                
                if (item && item.href) {
                    const fullPath = opfDir + item.href;
                    const file = zip.file(fullPath);
                    
                    if (file) {
                        const htmlContent = await file.async('string');
                        const textContent = this.extractTextFromHtml(htmlContent);
                        
                        chapters.push({
                            index: i,
                            title: this.sanitizeTitle(metadata.toc[i] || `第${i + 1}章`),
                            content: textContent
                        });
                    }
                }
            }
            
            return {
                id: this.generateId(metadata.title || fileName),
                title: this.sanitizeTitle(metadata.title || fileName.replace(/\.[^/.]+$/, '')),
                author: metadata.author,
                chapters: chapters,
                totalChapters: chapters.length,
                fileType: 'epub',
                addedAt: Date.now()
            };
        } catch (e) {
            console.error('EPUB parsing error:', e);
            throw new Error('EPUB文件解析失败，文件可能已损坏');
        }
    },

    async loadJSZip() {
        return new Promise((resolve, reject) => {
            if (window.JSZip) {
                resolve(window.JSZip);
                return;
            }
            
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
            script.onload = () => resolve(window.JSZip);
            script.onerror = () => reject(new Error('无法加载JSZip库'));
            document.head.appendChild(script);
        });
    },

    async findOpfPath(zip) {
        const containerContent = await zip.file('META-INF/container.xml')?.async('string');
        if (containerContent) {
            const match = containerContent.match(/full-path=["']([^"']+)["']/);
            if (match) {
                return match[1];
            }
        }
        
        const files = Object.keys(zip.files);
        const opfFile = files.find(f => f.endsWith('.opf'));
        if (opfFile) {
            return opfFile;
        }
        
        throw new Error('无法在EPUB中找到内容文件');
    },

    parseOpfMetadata(opfContent) {
        const result = {
            title: '',
            author: '',
            toc: []
        };
        
        const titleMatch = opfContent.match(/<dc:title[^>]*>([^<]+)<\/dc:title>/i);
        if (titleMatch) {
            result.title = titleMatch[1];
        }
        
        const creatorMatch = opfContent.match(/<dc:creator[^>]*>([^<]+)<\/dc:creator>/i);
        if (creatorMatch) {
            result.author = creatorMatch[1];
        }
        
        return result;
    },

    parseOpfManifest(opfContent) {
        const manifest = {};
        const itemRegex = /<item[^>]+id=["']([^"']+)["'][^>]*href=["']([^"']+)["']/gi;
        let match;
        
        while ((match = itemRegex.exec(opfContent)) !== null) {
            manifest[match[1]] = {
                id: match[1],
                href: match[2]
            };
        }
        
        return manifest;
    },

    parseOpfSpine(opfContent) {
        const spine = [];
        const itemrefRegex = /<itemref[^>]+idref=["']([^"']+)["']/gi;
        let match;
        
        while ((match = itemrefRegex.exec(opfContent)) !== null) {
            spine.push(match[1]);
        }
        
        return spine;
    },

    extractTextFromHtml(html) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        
        const scripts = doc.querySelectorAll('script, style');
        scripts.forEach(el => el.remove());
        
        let text = doc.body?.textContent || doc.textContent;
        
        text = text.replace(/\s+/g, ' ');
        text = text.replace(/&nbsp;/g, ' ');
        text = text.replace(/&[a-z]+;/g, '');
        
        return text.trim();
    },

    sanitizeTitle(title) {
        return title
            .replace(/[<>:"/\\|?*]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    },

    generateId(title) {
        const timestamp = Date.now();
        const hash = title
            .split('')
            .reduce((acc, char) => {
                acc = ((acc << 5) - acc) + char.charCodeAt(0);
                return acc & acc;
            }, 0);
        
        return `${timestamp}_${Math.abs(hash)}`;
    }
};
