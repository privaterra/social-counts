(() => {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || request.action !== 'scrape') return false;
    const data = scrape(request.platform);
    sendResponse(data);
    return true;
  });

  function scrape(platform) {
    switch (platform) {
      case 'x': return scrapeTwitter();
      case 'instagram': return scrapeInstagram();
      case 'facebook': return scrapeFacebook();
      case 'youtube': return scrapeYouTube();
      case 'linkedin': return scrapeLinkedIn();
      default: return { error: `Unknown platform: ${platform}` };
    }
  }

  function scrapeTwitter() {
    try {
      let followers = '';
      let lastPosted = '';

      const followerLink = document.querySelector('a[href$="/verified_followers"], a[href$="/followers"]');
      if (followerLink) {
        const countEl = followerLink.querySelector('span span');
        if (countEl) followers = countEl.textContent.trim();
      }

      if (!followers) {
        const allLinks = document.querySelectorAll('a[role="link"]');
        for (const link of allLinks) {
          if (link.textContent.toLowerCase().includes('follower')) {
            const spans = link.querySelectorAll('span');
            for (const span of spans) {
              if (/^[\d.,]+[KMBkmb]?$/.test(span.textContent.trim())) {
                followers = span.textContent.trim();
                break;
              }
            }
            break;
          }
        }
      }

      const timeEls = document.querySelectorAll('time[datetime]');
      if (timeEls.length > 0) {
        lastPosted = timeEls[0].getAttribute('datetime');
      }

      return {
        followers: followers || 'N/A',
        lastPosted: lastPosted || 'N/A',
        status: document.title.includes('suspended') ? 'Suspended' : 'Active',
      };
    } catch (e) {
      return { error: e.message };
    }
  }

  function scrapeInstagram() {
    try {
      let followers = '';
      let lastPosted = 'N/A';

      const metaDesc = document.querySelector('meta[property="og:description"]');
      if (metaDesc) {
        const content = metaDesc.getAttribute('content') || '';
        const match = content.match(/([\d.,]+[KMB]?)\s*Followers/i);
        if (match) followers = match[1];
      }

      if (!followers) {
        const headerSection = document.querySelector('header section');
        if (headerSection) {
          const spans = headerSection.querySelectorAll('span');
          for (const span of spans) {
            if (span.title && /[\d,]+/.test(span.title)) {
              const nextText = span.closest('li')?.textContent || '';
              if (nextText.toLowerCase().includes('follower')) {
                followers = span.title;
                break;
              }
            }
          }
        }
      }

      const isPrivate = document.body.textContent.includes('This account is private') ||
                         document.body.textContent.includes('This Account is Private');

      return {
        followers: followers || 'N/A',
        lastPosted,
        status: isPrivate ? 'Private' : 'Active',
      };
    } catch (e) {
      return { error: e.message };
    }
  }

  function scrapeFacebook() {
    try {
      let followers = '';
      let likes = '';
      let lastPosted = 'N/A';

      const bodyText = document.body.innerText;

      const followMatch = bodyText.match(/([\d.,]+[KMB]?)\s*(?:people follow|followers)/i);
      if (followMatch) followers = followMatch[1];

      const likeMatch = bodyText.match(/([\d.,]+[KMB]?)\s*(?:people like|likes)/i);
      if (likeMatch) likes = likeMatch[1];

      return {
        followers: followers || likes || 'N/A',
        likes: likes || 'N/A',
        lastPosted,
        status: 'Active',
      };
    } catch (e) {
      return { error: e.message };
    }
  }

  function scrapeYouTube() {
    try {
      let subscribers = '';
      let lastPosted = 'N/A';

      const subEl = document.querySelector('#subscriber-count');
      if (subEl) subscribers = subEl.textContent.trim();

      if (!subscribers) {
        const metaChannelEl = document.querySelector('yt-formatted-string#subscriber-count');
        if (metaChannelEl) subscribers = metaChannelEl.textContent.trim();
      }

      if (!subscribers) {
        const spans = document.querySelectorAll('span');
        for (const span of spans) {
          if (span.textContent.match(/[\d.,]+[KMB]?\s*subscribers/i)) {
            subscribers = span.textContent.replace(/subscribers/i, '').trim();
            break;
          }
        }
      }

      const videoMeta = document.querySelector('#metadata-line span');
      if (videoMeta) {
        const timeSpans = document.querySelectorAll('#metadata-line span');
        for (const s of timeSpans) {
          if (s.textContent.match(/ago|20[0-9]{2}/)) {
            lastPosted = s.textContent.trim();
            break;
          }
        }
      }

      return {
        followers: subscribers || 'N/A',
        lastPosted,
        status: 'Active',
      };
    } catch (e) {
      return { error: e.message };
    }
  }
  function scrapeLinkedIn() {
    try {
      let followers = '';
      let lastPosted = 'N/A';

      const bodyText = document.body.innerText;

      const followerMatch = bodyText.match(/([\d.,]+[KMB]?)\s*followers/i);
      if (followerMatch) followers = followerMatch[1];

      if (!followers) {
        const headerEls = document.querySelectorAll('.pv-top-card--list span, .text-body-small');
        for (const el of headerEls) {
          const match = el.textContent.match(/([\d.,]+[KMB]?)\s*followers/i);
          if (match) {
            followers = match[1];
            break;
          }
        }
      }

      const timeEls = document.querySelectorAll('time');
      if (timeEls.length > 0) {
        const dt = timeEls[0].getAttribute('datetime');
        if (dt) lastPosted = dt;
      }

      if (lastPosted === 'N/A') {
        const activitySpans = document.querySelectorAll('.feed-shared-actor__sub-description, .update-components-actor__sub-description');
        for (const span of activitySpans) {
          const text = span.textContent.trim();
          if (text.match(/\d+[hdwm]\b|ago|hour|day|week|month|year/i)) {
            lastPosted = text;
            break;
          }
        }
      }

      const isRestricted = bodyText.includes('page not found') ||
                            bodyText.includes('Profile Not Found') ||
                            bodyText.includes('couldn\'t be found');

      return {
        followers: followers || 'N/A',
        lastPosted,
        status: isRestricted ? 'Not Found' : 'Active',
      };
    } catch (e) {
      return { error: e.message };
    }
  }
})();
