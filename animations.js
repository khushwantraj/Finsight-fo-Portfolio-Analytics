/* ==========================================================================
   Finsight Motion System - animations.js
   - Manages content scrubbing for reveal animations.
   - Applies animations based on viewport visibility.
   - Respects prefers-reduced-motion.
   - Provides a debug mode via '?animation-debug=true'
   ========================================================================== */

(function() {
  'use strict';

  // --- Configuration ---
  const CONFIG = {
    // Selectors to target for scrubbing and animating
    selectors: [
      // Generic text content
      'h1', 'h2', 'h3', 'h4', 'p',
      // Specific data displays
      '.text-3xl', 'div[class*="font-bold"]',
      'td', 'th',
      // Nav Links
      'header nav button',
      // Buttons with text
      'button', 'a.button',
      // Images
      'img:not([data-preserve="true"])',
      // Form inputs that might have pre-filled values
      'input[type="text"]:not([data-preserve="true"])',
      'input[type="number"]:not([data-preserve="true"])',
      'textarea:not([data-preserve="true"])',
      // Explicit opt-in for scrubbing
      '[data-preload="true"]'
    ].join(', '),
    // Animation type to apply on reveal
    revealAnimation: 'fade-up',
    // Check for debug mode
    debugMode: new URLSearchParams(window.location.search).has('animation-debug'),
  };

  // --- State ---
  let reducedMotion = false;
  let intersectionObserver;
  let mutationObserver;

  // --- CORE FUNCTIONS ---

  /**
   * Checks for reduced motion preferences and sets body class.
   */
  function detectMotionPreferences() {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference = localStorage.getItem('prefers-reduced-motion');
    reducedMotion = preference === 'true' || (preference === null && motionQuery.matches);
    document.documentElement.classList.toggle('prefers-reduced-motion', reducedMotion);
  }

  /**
   * Safely scrubs an element's content, replacing it with skeletons.
   * @param {HTMLElement} el The element to scrub.
   */
  function scrubElement(el) {
    if (el.dataset.animationsManaged) return;
    el.dataset.animationsManaged = 'scrubbed';

    // Handle images
    if (el.tagName === 'IMG') {
      el.dataset.originalSrc = el.src;
      el.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect width='100' height='100' fill='%23334155'/%3E%3C/svg%3E";
      el.classList.add('skeleton-img');
      return;
    }

    // Handle inputs
    if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.type !== 'hidden' && el.value) {
      el.dataset.originalValue = el.value;
      el.value = '';
      return;
    }

    // Handle text/HTML content
    if (el.innerHTML.trim().length > 0) {
      el.dataset.originalHtml = el.innerHTML;
      el.innerHTML = ''; // Clear content
      
      // Add skeletons based on original content size
      const lineCount = Math.max(1, Math.round(el.offsetHeight / 24)); // Approx line height
      const container = document.createElement('div');
      container.className = 'skeleton-container';
      for (let i = 0; i < lineCount; i++) {
        const skeleton = document.createElement('div');
        skeleton.className = 'skeleton';
        // Make last line shorter
        if (i === lineCount - 1 && lineCount > 1) {
          skeleton.style.width = '70%';
        }
        container.appendChild(skeleton);
      }
      el.appendChild(container);
    }
  }
  
  /**
   * Restores an element's original content from data attributes.
   * @param {HTMLElement} el The element to restore.
   */
  function restoreElement(el) {
    if (el.dataset.animationsManaged !== 'scrubbed') return;

    if (el.dataset.originalSrc) {
      el.src = el.dataset.originalSrc;
      el.classList.remove('skeleton-img');
    }
    if (el.dataset.originalValue) {
      el.value = el.dataset.originalValue;
    }
    if (el.dataset.originalHtml) {
      el.innerHTML = el.dataset.originalHtml;
    }
    
    delete el.dataset.originalSrc;
    delete el.dataset.originalValue;
    delete el.dataset.originalHtml;
    el.dataset.animationsManaged = 'restored';
  }

  /**
   * Main function to perform content scrubbing on the whole page.
   */
  function scrubPreload() {
    if (CONFIG.debugMode) {
      console.log('[Motion] Debug mode is ON. Skipping content scrubbing.');
      return;
    }
    document.querySelectorAll(CONFIG.selectors).forEach(el => {
      if (el.closest('[data-preserve="true"]')) {
        return;
      }

      // Special check: Do not scrub buttons that ONLY contain an icon.
      if (el.tagName === 'BUTTON' || el.tagName === 'A') {
          const icon = el.querySelector('.material-symbols-outlined');
          if (icon && el.textContent.trim() === icon.textContent.trim()) {
              return; // Skip icon-only buttons
          }
      }

      scrubElement(el);
    });
  }

  /**
   * Restores all scrubbed elements on the page.
   */
  function restoreAll() {
    document.querySelectorAll('[data-animations-managed="scrubbed"]').forEach(restoreElement);
  }

  // --- ANIMATION & OBSERVERS ---

  /**
   * Prepares an element for reveal animation.
   * @param {HTMLElement} el The element to prepare.
   * @param {number|null} staggerIndex The stagger index, if any.
   */
  function prepareElementForAnimation(el, staggerIndex = null) {
      if (el.dataset.animationsManaged === 'animated') return;
      el.dataset.animationsManaged = 'animated';

      el.classList.add('anim-reveal', `anim-${CONFIG.revealAnimation}`);
      if (staggerIndex !== null) {
        el.style.setProperty('--stagger-index', staggerIndex);
      }
      intersectionObserver.observe(el);
  }

  /**
   * Applies animations to all eligible elements currently in the DOM.
   */
  function applyAnimations() {
    // Handle special staggered groups first
    const hero = document.querySelector('.homepage-hero');
    if (hero) {
      const heroElements = hero.querySelectorAll('h1, p, div');
      heroElements.forEach((el, index) => prepareElementForAnimation(el, index));
    }
    
    // Handle general selectors
    document.querySelectorAll(CONFIG.selectors).forEach(el => {
      // Avoid re-animating elements in special groups
      if (!el.closest('.homepage-hero')) {
        prepareElementForAnimation(el);
      }
    });
  }

  /**
   * Callback for the IntersectionObserver.
   */
  function onIntersection(entries) {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        intersectionObserver.unobserve(entry.target);
      }
    });
  }
  
  /**
   * Callback for the MutationObserver to handle dynamic content.
   */
  function onMutation(mutationsList) {
    for (const mutation of mutationsList) {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1) { // ELEMENT_NODE
            // Animate the new node itself if it matches
            if (node.matches(CONFIG.selectors)) {
              prepareElementForAnimation(node);
            }
            // Animate any matching children of the new node
            node.querySelectorAll(CONFIG.selectors).forEach(child => prepareElementForAnimation(child));
          }
        });
      }
    }
  }

  /**
   * Initializes observers.
   */
  function createObservers() {
    intersectionObserver = new IntersectionObserver(onIntersection, {
      rootMargin: '0px',
      threshold: 0.1,
    });

    mutationObserver = new MutationObserver(onMutation);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
  }

  // --- DEBUG PANEL ---

  function createDebugPanel() {
    if (!CONFIG.debugMode) return;

    const panel = document.createElement('div');
    panel.id = 'animation-debug-panel';
    panel.innerHTML = `
      <h4>Motion Debug</h4>
      <label>
        <input type="checkbox" id="reduced-motion-toggle"> Reduced Motion
      </label>
      <button id="restore-content-btn">Restore Content</button>`;
    document.body.appendChild(panel);
    
    const toggle = panel.querySelector('#reduced-motion-toggle');
    toggle.checked = reducedMotion;
    toggle.addEventListener('change', (e) => setReducedMotion(e.target.checked));

    const restoreBtn = panel.querySelector('#restore-content-btn');
    restoreBtn.addEventListener('click', restoreAll);
    
    setTimeout(() => panel.classList.add('visible'), 100);
  }
  
  // --- PUBLIC API ---
  
  /**
   * Sets the reduced motion preference and reloads.
   * @param {boolean} isReduced
   */
  function setReducedMotion(isReduced) {
    localStorage.setItem('prefers-reduced-motion', isReduced);
    window.location.reload();
  }

  /**
   * Main initialization function for the entire system.
   */
  function init() {
    detectMotionPreferences();
    createObservers();
    
    if (!reducedMotion) {
      scrubPreload();
      applyAnimations();
    }
    
    createDebugPanel();
  }

  // Expose public API
  window.__siteAnimations = {
    init,
    scrubPreload,
    restoreAll,
    restoreOriginal: (selector) => {
        const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
        if (el) restoreElement(el);
    },
    setReducedMotion,
  };

  // --- EXECUTION ---
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();