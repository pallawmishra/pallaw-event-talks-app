document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allReleaseNotes = [];
    let activeFilters = {
        search: '',
        type: 'ALL',
        period: 'ALL'
    };

    // DOM Elements
    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearch');
    const typeFilter = document.getElementById('typeFilter');
    const dateFilter = document.getElementById('dateFilter');
    const refreshBtn = document.getElementById('refreshBtn');
    const retryBtn = document.getElementById('retryBtn');
    const resetFiltersBtn = document.getElementById('resetFiltersBtn');
    const spinnerIcon = document.getElementById('spinnerIcon');
    const notesList = document.getElementById('notesList');
    const loadingSkeleton = document.getElementById('loadingSkeleton');
    const errorBanner = document.getElementById('errorBanner');
    const errorMessage = document.getElementById('errorMessage');
    const warningBanner = document.getElementById('warningBanner');
    const warningMessage = document.getElementById('warningMessage');
    const emptyState = document.getElementById('emptyState');
    const activeFiltersBar = document.getElementById('activeFiltersBar');
    const activeTagsContainer = document.getElementById('activeTagsContainer');
    const clearAllFiltersBtn = document.getElementById('clearAllFilters');

    // Modal DOM Elements
    const tweetModal = document.getElementById('tweetModal');
    const tweetText = document.getElementById('tweetText');
    const charCount = document.getElementById('charCount');
    const tweetProgressCircle = document.getElementById('tweetProgressCircle');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const cancelTweetBtn = document.getElementById('cancelTweetBtn');
    const sendTweetBtn = document.getElementById('sendTweetBtn');
    const helperTags = document.querySelectorAll('.tag-helper');

    // Radius of character count progress circle
    const r = 12;
    const circumference = 2 * Math.PI * r;
    tweetProgressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    tweetProgressCircle.style.strokeDashoffset = circumference;

    // ==========================================================================
    // Fetching Data
    // ==========================================================================
    async function fetchNotes(forceRefresh = false) {
        setLoading(true);
        hideError();
        hideWarning();
        
        try {
            const response = await fetch(`/api/release-notes?refresh=${forceRefresh}`);
            const data = await response.json();
            
            if (response.ok) {
                allReleaseNotes = data.notes;
                
                if (data.warning) {
                    showWarning(data.warning);
                }
                
                renderNotes();
            } else {
                showError(data.error || 'Could not fetch release notes.');
            }
        } catch (err) {
            showError('Network error occurred while fetching release notes.');
            console.error('Error fetching release notes:', err);
        } finally {
            setLoading(false);
        }
    }

    // ==========================================================================
    // UI State Management Helpers
    // ==========================================================================
    function setLoading(isLoading) {
        if (isLoading) {
            loadingSkeleton.style.display = 'block';
            notesList.style.display = 'none';
            emptyState.style.display = 'none';
            spinnerIcon.classList.add('spinning');
            refreshBtn.disabled = true;
        } else {
            loadingSkeleton.style.display = 'none';
            spinnerIcon.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }

    function showError(msg) {
        errorMessage.textContent = msg;
        errorBanner.style.display = 'flex';
        notesList.style.display = 'none';
        emptyState.style.display = 'none';
    }

    function hideError() {
        errorBanner.style.display = 'none';
    }

    function showWarning(msg) {
        warningMessage.textContent = `Showing cached notes. Refresh failed: ${msg}`;
        warningBanner.style.display = 'flex';
    }

    function hideWarning() {
        warningBanner.style.display = 'none';
    }

    // ==========================================================================
    // Filtering & Searching Logic
    // ==========================================================================
    function applyFilters() {
        activeFilters.search = searchInput.value.trim().toLowerCase();
        activeFilters.type = typeFilter.value;
        activeFilters.period = dateFilter.value;
        
        // Toggle Clear Search button
        if (activeFilters.search) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }

        updateFiltersBar();
        renderNotes();
    }

    function resetFilters() {
        searchInput.value = '';
        typeFilter.value = 'ALL';
        dateFilter.value = 'ALL';
        applyFilters();
    }

    function removeFilterTag(key) {
        if (key === 'search') {
            searchInput.value = '';
        } else if (key === 'type') {
            typeFilter.value = 'ALL';
        } else if (key === 'period') {
            dateFilter.value = 'ALL';
        }
        applyFilters();
    }

    function updateFiltersBar() {
        activeTagsContainer.innerHTML = '';
        let hasFilters = false;

        if (activeFilters.search) {
            hasFilters = true;
            createFilterTag('search', `Search: "${activeFilters.search}"`);
        }
        
        if (activeFilters.type !== 'ALL') {
            hasFilters = true;
            createFilterTag('type', `Type: ${activeFilters.type.charAt(0) + activeFilters.type.slice(1).toLowerCase()}`);
        }
        
        if (activeFilters.period !== 'ALL') {
            hasFilters = true;
            createFilterTag('period', `Period: Last ${activeFilters.period} Days`);
        }

        if (hasFilters) {
            activeFiltersBar.style.display = 'flex';
        } else {
            activeFiltersBar.style.display = 'none';
        }
    }

    function createFilterTag(key, labelText) {
        const tag = document.createElement('div');
        tag.className = 'filter-tag';
        tag.innerHTML = `
            <span>${labelText}</span>
            <i class="fa-solid fa-xmark" data-key="${key}"></i>
        `;
        tag.querySelector('i').addEventListener('click', () => removeFilterTag(key));
        activeTagsContainer.appendChild(tag);
    }

    function isWithinPeriod(noteDateStr, daysLimit) {
        if (daysLimit === 'ALL') return true;
        
        const noteDate = new Date(noteDateStr);
        const today = new Date();
        const diffTime = Math.abs(today - noteDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        return diffDays <= parseInt(daysLimit);
    }

    // ==========================================================================
    // Rendering Release Notes
    // ==========================================================================
    function renderNotes() {
        notesList.innerHTML = '';
        let matchCount = 0;

        allReleaseNotes.forEach(entry => {
            // Check if entry date matches period filter
            if (!isWithinPeriod(entry.date, activeFilters.period)) {
                return;
            }

            // Filter individual updates inside the entry
            const matchedUpdates = entry.updates.filter(update => {
                // Type Filter Check
                if (activeFilters.type !== 'ALL' && update.type.toUpperCase() !== activeFilters.type) {
                    return false;
                }

                // Search Filter Check
                if (activeFilters.search) {
                    const inText = update.textContent.toLowerCase().includes(activeFilters.search);
                    const inType = update.type.toLowerCase().includes(activeFilters.search);
                    const inDate = entry.date.toLowerCase().includes(activeFilters.search);
                    return inText || inType || inDate;
                }

                return true;
            });

            if (matchedUpdates.length > 0) {
                matchCount += matchedUpdates.length;

                // Create Date Group Element
                const dateGroup = document.createElement('div');
                dateGroup.className = 'date-group';

                const dateHeader = document.createElement('div');
                dateHeader.className = 'date-header';
                dateHeader.innerHTML = `
                    <h2 class="date-title">${entry.date}</h2>
                    <div class="date-line"></div>
                `;
                dateGroup.appendChild(dateHeader);

                const updatesListEl = document.createElement('div');
                updatesListEl.className = 'updates-list';

                matchedUpdates.forEach(update => {
                    const updateCard = document.createElement('div');
                    const lowerType = update.type.toLowerCase();
                    updateCard.className = `release-card glassmorphism type-${lowerType}`;
                    
                    updateCard.innerHTML = `
                        <div class="card-header-row">
                            <div class="badge-wrapper">
                                <span class="badge badge-${lowerType}">${update.type}</span>
                            </div>
                            <span class="card-date">${entry.date}</span>
                        </div>
                        <div class="card-content">
                            ${update.htmlContent}
                        </div>
                        <div class="card-actions">
                            <button class="card-tweet-btn" data-date="${entry.date}" data-type="${update.type}" data-text="${encodeURIComponent(update.textContent)}">
                                <i class="fa-brands fa-x-twitter"></i> Share Update
                            </button>
                        </div>
                    `;

                    // Handle Tweet trigger
                    updateCard.querySelector('.card-tweet-btn').addEventListener('click', (e) => {
                        const btn = e.currentTarget;
                        openTweetModal(
                            btn.getAttribute('data-date'),
                            btn.getAttribute('data-type'),
                            decodeURIComponent(btn.getAttribute('data-text'))
                        );
                    });

                    updatesListEl.appendChild(updateCard);
                });

                dateGroup.appendChild(updatesListEl);
                notesList.appendChild(dateGroup);
            }
        });

        if (matchCount > 0) {
            notesList.style.display = 'flex';
            emptyState.style.display = 'none';
        } else {
            notesList.style.display = 'none';
            emptyState.style.display = 'block';
        }
    }

    // ==========================================================================
    // Tweet Modal Logic
    // ==========================================================================
    function openTweetModal(date, type, text) {
        // Clean text - replace newlines with spaces, remove excessive spaces
        let cleanText = text.replace(/\s+/g, ' ').trim();
        
        // Truncate text if it's too long to fit with the prefix and hashtags
        const prefix = `BigQuery ${type} (${date}): `;
        const suffix = ` #BigQuery #GoogleCloud https://cloud.google.com/bigquery/docs/release-notes`;
        const reservedLen = prefix.length + suffix.length;
        const maxTextLen = 280 - reservedLen;

        if (cleanText.length > maxTextLen) {
            cleanText = cleanText.substring(0, maxTextLen - 3) + '...';
        }

        const defaultTweet = `${prefix}"${cleanText}"${suffix}`;
        
        tweetText.value = defaultTweet;
        updateCharCount();
        
        tweetModal.style.display = 'flex';
        tweetText.focus();
    }

    function closeTweetModal() {
        tweetModal.style.display = 'none';
    }

    function updateCharCount() {
        const textLen = tweetText.value.length;
        const remaining = 280 - textLen;
        charCount.textContent = remaining;

        // Circular progress
        const percent = Math.min(textLen / 280, 1);
        const offset = circumference - (percent * circumference);
        tweetProgressCircle.style.strokeDashoffset = offset;

        // Visual alerts depending on characters remaining
        if (remaining < 0) {
            tweetProgressCircle.style.stroke = 'var(--danger)';
            charCount.style.color = 'var(--danger)';
            sendTweetBtn.disabled = true;
            sendTweetBtn.style.opacity = '0.5';
        } else if (remaining <= 20) {
            tweetProgressCircle.style.stroke = 'var(--warning)';
            charCount.style.color = 'var(--warning)';
            sendTweetBtn.disabled = false;
            sendTweetBtn.style.opacity = '1';
        } else {
            tweetProgressCircle.style.stroke = 'var(--primary)';
            charCount.style.color = 'var(--text-muted)';
            sendTweetBtn.disabled = false;
            sendTweetBtn.style.opacity = '1';
        }
    }

    // Add snippet to textarea
    helperTags.forEach(tag => {
        tag.addEventListener('click', () => {
            const addStr = tag.getAttribute('data-add');
            if (tweetText.value.length + addStr.length <= 280) {
                tweetText.value += addStr;
                updateCharCount();
                tweetText.focus();
            }
        });
    });

    // Send Tweet Intent
    function submitTweet() {
        const text = tweetText.value;
        if (text.length > 280) return;
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
        closeTweetModal();
    }

    // ==========================================================================
    // Event Listeners
    // ==========================================================================
    searchInput.addEventListener('input', applyFilters);
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        applyFilters();
    });

    typeFilter.addEventListener('change', applyFilters);
    dateFilter.addEventListener('change', applyFilters);
    
    refreshBtn.addEventListener('click', () => fetchNotes(true));
    retryBtn.addEventListener('click', () => fetchNotes(true));
    resetFiltersBtn.addEventListener('click', resetFilters);
    clearAllFiltersBtn.addEventListener('click', resetFilters);

    // Modal Events
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    sendTweetBtn.addEventListener('click', submitTweet);
    tweetText.addEventListener('input', updateCharCount);

    // Close modal if clicking outside
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Keyboard support
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.style.display === 'flex') {
            closeTweetModal();
        }
    });

    // ==========================================================================
    // Initial Load
    // ==========================================================================
    fetchNotes(false);
});
