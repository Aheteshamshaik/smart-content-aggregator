document.addEventListener('DOMContentLoaded', () => {
    // State
    const state = {
        currentView: 'home', // home, saved, recommendations
        currentDomain: 'all',
        articles: [],
        isLoading: false
    };

    // DOM Elements
    const elements = {
        sidebar: document.getElementById('sidebar'),
        openSidebarBtn: document.getElementById('openSidebar'),
        closeSidebarBtn: document.getElementById('closeSidebar'),
        navLinks: document.querySelectorAll('.nav-links li'),
        notificationList: document.getElementById('notificationList'),
        domainTopBar: document.querySelector('.domain-top-bar'),

        searchInput: document.getElementById('searchInput'),
        searchBtn: document.getElementById('searchBtn'),
        searchSuggestions: document.getElementById('searchSuggestions'),

        currentViewTitle: document.getElementById('currentViewTitle'),
        viewBadge: document.getElementById('viewBadge'),
        articlesGrid: document.getElementById('articlesGrid'),
        mainLoader: document.getElementById('mainLoader'),
        emptyState: document.getElementById('emptyState'),

        // Reminder Modals
        reminderModal: document.getElementById('reminderModal'),
        closeReminderModalBtn: document.getElementById('closeReminderModal'),
        cancelReminderBtn: document.getElementById('cancelReminder'),
        submitReminderBtn: document.getElementById('submitReminder'),
        reminderDatetimeInput: document.getElementById('reminderDatetimeInput'),

        scrapeModal: document.getElementById('scrapeModal'),
        openScrapeModalBtn: document.getElementById('openScrapeModal'),
        closeScrapeModalBtn: document.getElementById('closeScrapeModal'),
        cancelScrapeBtn: document.getElementById('cancelScrape'),
        submitScrapeBtn: document.getElementById('submitScrape'),
        // Phase 2 / Phase 3 / Phase 4 Elements
        fetchLiveBtn: document.getElementById('fetchLiveBtn'),
        addDomainTopBtn: document.getElementById('addDomainTopBtn'),
        addDomainModal: document.getElementById('addDomainModal'),
        closeAddDomainModalBtn: document.getElementById('closeAddDomainModal'),
        cancelAddDomainBtn: document.getElementById('cancelAddDomain'),
        submitAddDomainBtn: document.getElementById('submitAddDomain'),
        newDomainInput: document.getElementById('addDomainInput'),
        domainTopFilterList: document.getElementById('domainTopFilterList'),
        chatbotPanel: document.getElementById('chatbotPanel'),
        closeChatBtn: document.getElementById('closeChat'),
        chatArticleTitle: document.getElementById('chatArticleTitle'),
        chatArticleSummary: document.getElementById('chatArticleSummary'),
        chatMessages: document.getElementById('chatMessages'),
        chatInput: document.getElementById('chatInput'),
        sendChatBtn: document.getElementById('sendChatBtn'),

        toast: document.getElementById('toast'),
        toastMessage: document.getElementById('toastMessage')
    };

    // Chat State
    const chatState = {
        activeArticleId: null,
        activeArticleContext: null
    };

    // API Base URL
    const API_BASE = 'http://localhost:5000/api';

    // Event Listeners
    elements.openSidebarBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        elements.sidebar.classList.toggle('open');
    });

    elements.closeSidebarBtn.addEventListener('click', () => {
        elements.sidebar.classList.remove('open');
    });

    // Close sidebar when clicking outside of it
    document.addEventListener('click', (e) => {
        if (elements.sidebar.classList.contains('open') &&
            !elements.sidebar.contains(e.target) &&
            !elements.openSidebarBtn.contains(e.target)) {
            elements.sidebar.classList.remove('open');
        }
    });

    // Navigation
    elements.navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            elements.navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            state.currentView = link.dataset.view;
            elements.searchInput.value = ''; // clear search

            // UI Updates
            if (elements.domainTopBar) elements.domainTopBar.style.display = state.currentView === 'home' ? 'flex' : 'none';
            elements.viewBadge.style.display = state.currentView === 'home' ? 'inline-block' : 'none';

            if (state.currentView === 'home') {
                elements.currentViewTitle.textContent = 'Latest Articles';
                fetchArticles();
            } else if (state.currentView === 'saved') {
                elements.currentViewTitle.textContent = 'Saved Articles';
                fetchSavedArticles();
            } else if (state.currentView === 'recommendations') {
                elements.currentViewTitle.textContent = 'AI Recommendations';
                fetchRecommendations();
            } else if (state.currentView === 'reminders') {
                elements.currentViewTitle.textContent = 'Scheduled Reminders';
                fetchReminders();
            }

            if (window.innerWidth <= 768) {
                elements.sidebar.classList.remove('open');
            }
        });
    });

    // Domain Filtering (Local)
    let customDomains = JSON.parse(localStorage.getItem('notifypro_custom_domains')) || ['technology', 'ai & ml'];

    // Initialize top bar with custom domains
    function renderTopDomainBar() {
        if (!elements.domainTopFilterList) return;

        // Keep the 'All' pill
        const allPill = elements.domainTopFilterList.querySelector('li[data-domain="all"]');
        elements.domainTopFilterList.innerHTML = '';
        if (allPill) elements.domainTopFilterList.appendChild(allPill);

        customDomains.forEach(domain => {
            const li = document.createElement('li');
            li.dataset.domain = domain;
            li.textContent = domain;
            if (state.currentDomain === domain) li.classList.add('active');
            elements.domainTopFilterList.appendChild(li);
        });

        attachDomainFilterListeners();
    }

    function attachDomainFilterListeners() {
        if (!elements.domainTopFilterList) return;
        const topFilters = elements.domainTopFilterList.querySelectorAll('li');

        topFilters.forEach(filter => {
            filter.addEventListener('click', (e) => {
                // Remove active from all
                elements.domainTopFilterList.querySelectorAll('li').forEach(f => f.classList.remove('active'));

                // Add active to matching domain
                const target = e.currentTarget;
                const domain = target.dataset.domain;
                target.classList.add('active');

                state.currentDomain = domain;
                elements.viewBadge.textContent = target.textContent === 'All' ? 'All Domains' : target.textContent;

                if (state.currentView === 'home') {
                    renderArticles(state.articles);
                } else if (state.currentView !== 'search') {
                    // switch to home view to see the filtered articles
                    elements.navLinks[0].click(); // Click 'Home' link
                }
            });
        });
    }

    // Initial render
    renderTopDomainBar();

    // Search
    elements.searchBtn.addEventListener('click', handleSearch);
    elements.searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    // Autocomplete Logic
    let suggestTimeout;
    elements.searchInput.addEventListener('input', (e) => {
        clearTimeout(suggestTimeout);
        const query = e.target.value.trim();

        if (query.length < 2) {
            elements.searchSuggestions.classList.remove('active');
            return;
        }

        suggestTimeout = setTimeout(() => {
            fetchSuggestions(query);
        }, 300); // 300ms debounce
    });

    // Close suggestions on outside click
    document.addEventListener('click', (e) => {
        if (!elements.searchInput.contains(e.target) && !elements.searchSuggestions.contains(e.target)) {
            elements.searchSuggestions.classList.remove('active');
        }
    });

    async function fetchSuggestions(query) {
        try {
            const response = await fetch(`${API_BASE}/suggest?q=${encodeURIComponent(query)}`);
            if (!response.ok) return;
            const data = await response.json();

            elements.searchSuggestions.innerHTML = '';
            if (data.length === 0) {
                elements.searchSuggestions.classList.remove('active');
                return;
            }

            data.forEach(item => {
                const div = document.createElement('div');
                div.className = 'suggestion-item';

                let icon = item.type === 'history' ? '<i class="fa-solid fa-clock-rotate-left"></i>' : '<i class="fa-solid fa-align-left"></i>';

                div.innerHTML = `
                    <div class="suggestion-icon">${icon}</div>
                    <div class="suggestion-text">${item.text}</div>
                `;

                div.addEventListener('click', () => {
                    elements.searchInput.value = item.text;
                    elements.searchSuggestions.classList.remove('active');
                    handleSearch();
                });

                elements.searchSuggestions.appendChild(div);
            });

            elements.searchSuggestions.classList.add('active');
        } catch (error) {
            console.error("Error fetching suggestions:", error);
        }
    }

    function handleSearch() {
        const query = elements.searchInput.value.trim();
        if (!query) return;

        state.currentView = 'search';
        elements.navLinks.forEach(l => l.classList.remove('active'));
        elements.currentViewTitle.textContent = `Search Results for "${query}"`;
        elements.viewBadge.style.display = 'none';

        performSemanticSearch(query);
    }

    // Modal
    elements.openScrapeModalBtn.addEventListener('click', () => {
        elements.scrapeModal.classList.add('active');
        elements.scrapeUrlInput.value = '';
        elements.scrapeStatus.textContent = '';
    });

    elements.closeScrapeModalBtn.addEventListener('click', closeModal);
    elements.cancelScrapeBtn.addEventListener('click', closeModal);

    function closeModal() {
        elements.scrapeModal.classList.remove('active');
    }

    // === Chatbot Panel Logic ===
    function openChatbot(articleId, title, summary) {
        chatState.activeArticleId = articleId;
        chatState.activeArticleContext = summary;

        elements.chatArticleTitle.textContent = title;
        elements.chatArticleSummary.textContent = summary || "No summary available.";

        // Reset chat messages
        elements.chatMessages.innerHTML = `
            <div class="message ai-message">
                <p>Hello! I can answer questions about this article. What would you like to know?</p>
            </div>
        `;

        elements.chatInput.value = '';
        elements.chatInput.disabled = false;
        elements.sendChatBtn.disabled = false;

        elements.chatbotPanel.classList.add('open');
    }

    elements.closeChatBtn.addEventListener('click', () => {
        elements.chatbotPanel.classList.remove('open');
        chatState.activeArticleId = null;
    });

    // Chat Sending Logic
    elements.sendChatBtn.addEventListener('click', handleChatSubmit);
    elements.chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleChatSubmit();
    });

    async function handleChatSubmit() {
        const query = elements.chatInput.value.trim();
        if (!query || !chatState.activeArticleId) return;

        // Add user message
        const userMsg = document.createElement('div');
        userMsg.className = 'message user-message';
        userMsg.innerHTML = `<p>${query}</p>`;
        elements.chatMessages.appendChild(userMsg);

        elements.chatInput.value = '';
        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;

        // Add loading state
        const aiLoading = document.createElement('div');
        aiLoading.className = 'message ai-message';
        aiLoading.innerHTML = `<p><i class="fa-solid fa-spinner fa-spin"></i> Thinking...</p>`;
        elements.chatMessages.appendChild(aiLoading);
        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;

        try {
            const response = await fetch(`${API_BASE}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    article_id: chatState.activeArticleId,
                    query: query
                })
            });

            const data = await response.json();

            // Remove loading
            elements.chatMessages.removeChild(aiLoading);

            if (response.ok) {
                const aiMsg = document.createElement('div');
                aiMsg.className = 'message ai-message';
                aiMsg.innerHTML = `<p>${data.answer}</p>`;
                elements.chatMessages.appendChild(aiMsg);
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            elements.chatMessages.removeChild(aiLoading);
            const errorMsg = document.createElement('div');
            errorMsg.className = 'message ai-message';
            errorMsg.innerHTML = `<p style="color: red;">Failed to get answer. Please try again.</p>`;
            elements.chatMessages.appendChild(errorMsg);
        }

        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    }

    // === Add Domain Logic (Modal) ===
    function openAddDomainModal() {
        if (!elements.addDomainModal) return;
        elements.addDomainModal.classList.add('active');
        if (elements.newDomainInput) {
            elements.newDomainInput.value = '';
            elements.newDomainInput.focus();
        }
    }

    function closeAddDomainModal() {
        if (!elements.addDomainModal) return;
        elements.addDomainModal.classList.remove('active');
    }

    // Wiring up the 'plus' button in the top bar manually if elements.addDomainTopBtn didn't pick it up
    const addDomainHeaderBtn = document.querySelector('.add-domain-btn');
    if (addDomainHeaderBtn) {
        addDomainHeaderBtn.addEventListener('click', openAddDomainModal);
    }

    if (elements.addDomainTopBtn) elements.addDomainTopBtn.addEventListener('click', openAddDomainModal);

    elements.closeAddDomainModalBtn.addEventListener('click', closeAddDomainModal);
    elements.cancelAddDomainBtn.addEventListener('click', closeAddDomainModal);

    elements.submitAddDomainBtn.addEventListener('click', () => {
        const newDomain = elements.newDomainInput.value.trim().toLowerCase();
        if (newDomain !== '') {
            if (!customDomains.includes(newDomain)) {
                customDomains.push(newDomain);
                localStorage.setItem('notifypro_custom_domains', JSON.stringify(customDomains));
                renderTopDomainBar();
            }

            // Select the newly added domain programmatically
            const newLi = elements.domainTopFilterList.querySelector(`[data-domain="${newDomain}"]`);
            if (newLi) {
                newLi.click();
            }

            // TRIGGER AUTO FETCH
            if (elements.fetchLiveBtn) {
                elements.fetchLiveBtn.click();
            }

            showToast(`Domain '${newDomain}' auto-fetching...`);
            closeAddDomainModal();
        }
    });

    // === Fetch Live RSS Logic ===
    if (elements.fetchLiveBtn) {
        elements.fetchLiveBtn.addEventListener('click', async () => {
            elements.fetchLiveBtn.disabled = true;
            elements.fetchLiveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            showToast(`Fetching live news for '${state.currentDomain}'...`);

            try {
                const response = await fetch(`${API_BASE}/fetch-live`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ domain: state.currentDomain })
                });

                const data = await response.json();

                if (response.ok) {
                    showToast(data.message);
                    if (state.currentView === 'home') {
                        fetchArticles(); // Refresh the list
                    }
                    fetchNotifications(); // Refresh notifications feed in sidebar
                } else {
                    showToast(`Error: ${data.error}`);
                }
            } catch (error) {
                console.error("Error fetching live news:", error);
                showToast("Connection error fetching live news.");
            } finally {
                elements.fetchLiveBtn.disabled = false;
                elements.fetchLiveBtn.innerHTML = '<i class="fa-solid fa-satellite-dish"></i>';
            }
        });
    }

    elements.submitScrapeBtn.addEventListener('click', async () => {
        const url = elements.scrapeUrlInput.value.trim();
        if (!url) return;

        elements.submitScrapeBtn.disabled = true;
        elements.submitScrapeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Processing...';
        elements.scrapeStatus.textContent = 'Scraping and analyzing with NLP... This might take a minute.';

        try {
            const response = await fetch(`${API_BASE}/scrape`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });

            const data = await response.json();

            if (response.ok) {
                showToast(`Successfully processed: ${data.title}`);
                closeModal();
                if (state.currentView === 'home') fetchArticles();
            } else {
                elements.scrapeStatus.textContent = `Error: ${data.error}`;
                elements.scrapeStatus.style.color = 'red';
            }
        } catch (error) {
            elements.scrapeStatus.textContent = 'Connection error. Make sure backend is running.';
            elements.scrapeStatus.style.color = 'red';
        } finally {
            elements.submitScrapeBtn.disabled = false;
            elements.submitScrapeBtn.textContent = 'Process URL';
        }
    });

    // API Calls
    async function fetchNotifications() {
        try {
            const response = await fetch(`${API_BASE}/notifications`);
            if (!response.ok) return;
            const data = await response.json();

            if (!elements.notificationList) return;

            elements.notificationList.innerHTML = '';

            if (data.length === 0) {
                elements.notificationList.innerHTML = '<div class="notification-item empty">No new notifications</div>';
                return;
            }

            data.forEach(article => {
                let dateStr = 'Recently';
                if (article.published_at) {
                    try {
                        dateStr = new Date(article.published_at).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                    } catch (e) { }
                }

                const node = document.createElement('a');
                node.href = article.url;
                node.target = "_blank";
                node.className = 'notification-item';
                node.innerHTML = `
                    <div class="notification-item-title">${article.title}</div>
                    <div class="notification-item-meta">
                        <span><img src="https://www.google.com/s2/favicons?domain=${article.domain}" style="width: 12px; height: 12px; margin-right: 4px; vertical-align: middle;" alt="">${article.domain}</span>
                        <span>${dateStr}</span>
                    </div>
                `;
                elements.notificationList.appendChild(node);
            });
        } catch (error) {
            console.error("Error fetching notifications:", error);
        }
    }

    async function fetchArticles() {
        showLoader();
        try {
            const response = await fetch(`${API_BASE}/articles`);
            const data = await response.json();
            state.articles = data;
            renderArticles(state.articles);
        } catch (error) {
            console.error("Error fetching articles:", error);
            showEmptyState();
        }
    }

    async function fetchSavedArticles() {
        showLoader();
        try {
            const response = await fetch(`${API_BASE}/saved`);
            const data = await response.json();
            state.articles = data;
            renderArticles(state.articles);
        } catch (error) {
            console.error("Error fetching saved articles:", error);
            showEmptyState();
        }
    }

    async function fetchRecommendations() {
        showLoader();
        try {
            const response = await fetch(`${API_BASE}/recommend`);
            const data = await response.json();
            state.articles = data;
            renderArticles(state.articles);
        } catch (error) {
            console.error("Error fetching recommendations:", error);
            showEmptyState();
        }
    }

    async function fetchReminders() {
        showLoader();
        try {
            const response = await fetch(`${API_BASE}/reminders`);
            const data = await response.json();
            state.articles = data;
            renderArticles(state.articles);
        } catch (error) {
            console.error("Error fetching reminders:", error);
            showEmptyState();
        }
    }

    async function performSemanticSearch(query) {
        showLoader();
        try {
            const response = await fetch(`${API_BASE}/search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
            });
            const data = await response.json();
            state.articles = data;
            renderArticles(state.articles);
        } catch (error) {
            console.error("Error searching:", error);
            showEmptyState();
        }
    }

    async function saveArticle(articleId, btnElement) {
        const isSaved = btnElement.classList.contains('saved');

        try {
            if (isSaved) {
                // Unsave
                const response = await fetch(`${API_BASE}/saved/${articleId}`, {
                    method: 'DELETE'
                });
                if (response.ok) {
                    showToast('Article removed from saved!');
                    btnElement.classList.remove('saved');
                    btnElement.innerHTML = '<i class="fa-regular fa-bookmark"></i>';

                    if (state.currentView === 'saved') {
                        // Optimistically remove from view
                        state.articles = state.articles.filter(a => a.id != articleId);
                        const card = btnElement.closest('.article-card');
                        if (card) {
                            card.style.opacity = '0';
                            setTimeout(() => card.remove(), 300);
                        }
                        if (state.articles.length === 0) showEmptyState();
                    }
                }
            } else {
                // Save
                const response = await fetch(`${API_BASE}/save`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ article_id: articleId })
                });

                if (response.ok) {
                    showToast('Article saved!');
                    btnElement.classList.add('saved');
                    btnElement.innerHTML = '<i class="fa-solid fa-bookmark"></i>';
                }
            }
        } catch (error) {
            console.error("Error toggling saved article:", error);
            showToast("Error processing request.");
        }
    }

    async function deleteArticle(articleId, cardElement) {
        if (!confirm("Are you sure you want to delete this article?")) return;

        try {
            const response = await fetch(`${API_BASE}/articles/${articleId}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                showToast('Article deleted successfully.');
                // Remove from local state
                state.articles = state.articles.filter(a => a.id != articleId);
                // Remove from DOM with a small animation
                cardElement.style.opacity = '0';
                setTimeout(() => cardElement.remove(), 300);
            } else {
                const data = await response.json();
                showToast(`Error: ${data.error}`);
            }
        } catch (error) {
            console.error("Error deleting article:", error);
            showToast("Connection error while deleting.");
        }
    }

    // UI Helpers
    function showLoader() {
        elements.articlesGrid.style.display = 'none';
        elements.emptyState.style.display = 'none';
        elements.mainLoader.style.display = 'flex';
    }

    function showEmptyState() {
        elements.mainLoader.style.display = 'none';
        elements.articlesGrid.style.display = 'none';
        elements.emptyState.style.display = 'flex';
    }

    // Helper to get color class based on category containing keywords
    function getCategoryClass(categoryText) {
        if (!categoryText) return 'cat-Technology';
        const txt = categoryText.toLowerCase();
        if (txt.includes('time') || txt.includes('tech')) return 'cat-Technology';
        if (txt.includes('ai') || txt.includes('machine learning')) return 'cat-AI';
        if (txt.includes('startup') || txt.includes('business')) return 'cat-Startups';
        if (txt.includes('job') || txt.includes('career')) return 'cat-Jobs';
        if (txt.includes('science')) return 'cat-Science';
        return 'cat-Technology'; // default
    }

    function renderArticles(articles) {
        elements.mainLoader.style.display = 'none';
        elements.articlesGrid.innerHTML = '';

        // Filter by domain if in home view
        let filteredArticles = articles;
        if (state.currentView === 'home' && state.currentDomain !== 'all') {
            const searchTerms = state.currentDomain.toLowerCase();
            const term = searchTerms.split(" ")[0]; // Main keyword
            filteredArticles = articles.filter(a => {
                const cat = (a.category || '').toLowerCase();
                const title = (a.title || '').toLowerCase();
                const summary = (a.summary || '').toLowerCase();

                // Allow match if the term is in the assigned category, or if the article title/summary mentions it
                return cat.includes(term) || title.includes(term) || summary.includes(term);
            });
        }

        if (!filteredArticles || filteredArticles.length === 0) {
            showEmptyState();
            return;
        }

        elements.emptyState.style.display = 'none';
        elements.articlesGrid.style.display = 'grid';

        filteredArticles.forEach(article => {
            const card = document.createElement('div');
            card.className = 'article-card';

            const catClass = getCategoryClass(article.category);
            const similarityBadge = article.similarity
                ? `<span class="similarity-badge">${(article.similarity * 100).toFixed(0)}% Match</span>`
                : '';

            card.innerHTML = `
                <div class="card-header">
                    <span class="category-badge ${catClass}">${article.category || 'General'}</span>
                    ${similarityBadge}
                </div>
                <h3 class="card-title">
                    <a href="${article.url}" target="_blank">${article.title}</a>
                </h3>
                <p class="card-summary">${article.summary || article.content?.substring(0, 150) + '...' || 'No summary available.'}</p>
                <div class="card-footer">
                    <div class="domain-info">
                        <img src="https://www.google.com/s2/favicons?domain=${article.domain}" alt="" class="domain-icon" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI2NjYyIgZD0iTTEyIDBDNS4zNyAwIDAgNS4zNyAwIDEyczUuMzcgMTIgMTIgMTIgMTItNS4zNyAxMi0xMlMxOC42MyAwIDEyIDB6TTEyIDIwYzQtNC40MS00LTg4LTRjMy40NiAwIDguMzcuMzQgMTAuMjZDMTAuMzQgMTcuNjQgMTEuMTggMTggMTIgMThzMS42Ni0uMzYgMi4yNi0uMjRjMS44OS0xLjg5IDIuMjYtNi44IDIuMjYtMTAuMjYgMC0uNDQtLjAyLS44NyLS4wNi0xLjI5QzE2Ljg3IDYuODUgMTQuNTYgOCAxMiA4UyA3LjEzIDYuODUgNS41NCA2LjIxQzUuNSAzLjkxIDguNDUgMiA0LjUzSDF6Ii8+PC9zdmc+'">
                        <span>${article.domain}</span>
                    </div>
                    ${article.remind_at ? `<div class="reminder-time">⏰ ${new Date(article.remind_at).toLocaleString()}</div>` : ''}
                    <div class="card-actions">
                        <div class="article-actions-left">
                            ${state.currentView === 'reminders' ?
                    `<button class="delete-reminder-btn" data-reminder-id="${article.reminder_id}" title="Dismiss Reminder">
                                    <i class="fa-solid fa-trash-can"></i>
                                </button>` :
                    `<button class="delete-btn" data-id="${article.id}" title="Delete Article">
                                    <i class="fa-solid fa-trash-can"></i>
                                </button>
                                <button class="remind-btn" data-id="${article.id}" title="Set Reminder">
                                    <i class="fa-solid fa-clock"></i>
                                </button>`
                }
                            <button class="chat-btn" data-id="${article.id}" data-title="${article.title}" data-summary="${article.summary || article.content?.substring(0, 50)}">
                                <i class="fa-solid fa-comment-dots"></i> Chat
                            </button>
                        </div>
                        <button class="action-btn save-btn ${state.currentView === 'saved' ? 'saved' : ''}" data-id="${article.id}" title="${state.currentView === 'saved' ? 'Unsave' : 'Save'} Article">
                            ${state.currentView === 'saved' ? '<i class="fa-solid fa-bookmark"></i>' : '<i class="fa-regular fa-bookmark"></i>'}
                        </button>
                    </div>
                </div>
            `;

            elements.articlesGrid.appendChild(card);
        });

        // Add event listeners for save buttons
        document.querySelectorAll('.save-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const articleId = e.currentTarget.dataset.id;
                saveArticle(articleId, e.currentTarget);
            });
        });

        // Add event listeners for delete buttons
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const articleId = e.currentTarget.dataset.id;
                // Pass the parent article grid card to animate removal
                deleteArticle(articleId, e.currentTarget.closest('.article-card'));
            });
        });

        // Add event listeners for remind buttons
        document.querySelectorAll('.remind-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const articleId = e.currentTarget.dataset.id;
                openReminderModal(articleId);
            });
        });

        // Add event listeners for delete reminder buttons
        document.querySelectorAll('.delete-reminder-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (!confirm("Remove this reminder?")) return;
                const reminderId = e.currentTarget.dataset.reminderId;
                const cardElement = e.currentTarget.closest('.article-card');

                try {
                    const response = await fetch(`${API_BASE}/reminders/${reminderId}`, { method: 'DELETE' });
                    if (response.ok) {
                        showToast('Reminder removed.');
                        cardElement.style.opacity = '0';
                        setTimeout(() => cardElement.remove(), 300);
                        if (elements.articlesGrid.children.length === 1) showEmptyState();
                    }
                } catch (error) {
                    showToast("Error deleting reminder.");
                }
            });
        });

        // Add event listeners for chat buttons
        document.querySelectorAll('.chat-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const articleId = e.currentTarget.dataset.id;
                const title = e.currentTarget.dataset.title;
                const summary = e.currentTarget.dataset.summary;
                openChatbot(articleId, title, summary);
            });
        });
    }

    function showToast(message) {
        elements.toastMessage.textContent = message;
        elements.toast.classList.add('show');
        setTimeout(() => {
            elements.toast.classList.remove('show');
        }, 3000);
    }

    // === Reminders Modal Logic ===
    let activeReminderArticleId = null;
    function openReminderModal(articleId) {
        activeReminderArticleId = articleId;
        elements.reminderModal.classList.add('active');

        // Default to next 24 hours
        let tzoffset = (new Date()).getTimezoneOffset() * 60000;
        let tomorrow = new Date(Date.now() + 86400000 - tzoffset);
        elements.reminderDatetimeInput.value = tomorrow.toISOString().slice(0, 16);
    }

    function closeReminderModal() {
        elements.reminderModal.classList.remove('active');
        activeReminderArticleId = null;
    }

    if (elements.closeReminderModalBtn) elements.closeReminderModalBtn.addEventListener('click', closeReminderModal);
    if (elements.cancelReminderBtn) elements.cancelReminderBtn.addEventListener('click', closeReminderModal);
    if (elements.submitReminderBtn) elements.submitReminderBtn.addEventListener('click', async () => {
        const datetime = elements.reminderDatetimeInput.value;
        if (!datetime || !activeReminderArticleId) return;

        try {
            const response = await fetch(`${API_BASE}/reminders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    article_id: activeReminderArticleId,
                    remind_at: datetime
                })
            });
            if (response.ok) {
                showToast("Reminder created successfully!");
                closeReminderModal();
            } else {
                showToast("Failed to create reminder.");
            }
        } catch (error) {
            showToast("Error creating reminder.");
        }
    });

    // Initialization
    fetchNotifications();
    fetchArticles();
});
