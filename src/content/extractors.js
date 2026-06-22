// Job-text extractors. Runs in the content-script isolated world.
// Exposed on globalThis so content.js (same world, listed after this file) can use it.
//
// Each adapter returns { text, company, role } best-effort.
// The generic extractor is the fallback for any site without an adapter.

(function () {
  function clean(s) {
    return (s || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function textLen(el) {
    return el ? (el.innerText || '').trim().length : 0;
  }

  // Largest <article>/<main>, else the densest text block on the page.
  function generic() {
    const candidates = [...document.querySelectorAll('article, main, [role="main"]')];
    let best = candidates.sort((a, b) => textLen(b) - textLen(a))[0];

    if (!best || textLen(best) < 200) {
      // Fall back to densest generic block.
      const blocks = [...document.querySelectorAll('section, div')];
      best = blocks
        .filter((el) => textLen(el) > 200 && el.querySelectorAll('p, li').length >= 2)
        .sort((a, b) => textLen(b) - textLen(a))[0];
    }
    const el = best || document.body;
    return {
      text: clean(el.innerText),
      company: '',
      role: clean(document.title.split(/[|\-–—·]/)[0] || ''),
      adapter: 'generic',
    };
  }

  function pick(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && (el.innerText || '').trim()) return clean(el.innerText);
    }
    return '';
  }

  // --- Per-site adapters ---
  const adapters = {
    'linkedin.com': () => {
      const text = pick([
        '.jobs-description__content',
        '.jobs-description-content__text',
        '#job-details',
        '.show-more-less-html__markup',
      ]);
      const role = pick(['.job-details-jobs-unified-top-card__job-title', '.topcard__title', 'h1']);
      const company = pick(['.job-details-jobs-unified-top-card__company-name', '.topcard__org-name-link', '.jobs-unified-top-card__company-name']);
      return text ? { text, company, role, adapter: 'linkedin' } : null;
    },

    'onlinejobs.ph': () => {
      const text = pick(['#job-description', '.job-desc', '.jobpost-content', '.col-md-9']);
      const role = pick(['h1', '.job-title']);
      const company = pick(['.employer-name', '.company-name']);
      return text ? { text, company, role, adapter: 'onlinejobs' } : null;
    },

    'weworkremotely.com': () => {
      const text = pick(['.listing-container', '#job-listing-show-container', '.lis-container__job__content__description']);
      const role = pick(['.listing-header-container h1', 'h1']);
      const company = pick(['.company-card h2', '.listing-header-container .company']);
      return text ? { text, company, role, adapter: 'weworkremotely' } : null;
    },

    'upwork.com': () => {
      const text = pick(['[data-test="Description"]', '.job-description', '.up-truncation-content', 'section']);
      const role = pick(['[data-test="job-title"]', 'h1']);
      const company = pick(['[data-test="about-client-container"] strong', '.client-name']);
      return text ? { text, company, role, adapter: 'upwork' } : null;
    },
  };

  function extract() {
    const host = location.hostname.replace(/^www\./, '');
    const key = Object.keys(adapters).find((k) => host.endsWith(k));
    if (key) {
      try {
        const out = adapters[key]();
        if (out && out.text && out.text.length > 80) {
          return { ...out, url: location.href };
        }
      } catch (_) { /* fall through to generic */ }
    }
    return { ...generic(), url: location.href };
  }

  globalThis.JobTriageExtractors = { extract, generic, adapters };
})();
