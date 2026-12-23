interface GoatCounterHit {
  path: string;
  title: string;
  referrer?: string;
  event?: boolean;
  no_session?: boolean;
}

const tracker = window as Window & {
  goatcounter?: { count?: (hit: GoatCounterHit) => void };
};

let main: HTMLElement | null = null;
let pageUrl = '';
let referrer = document.referrer;
let counted = false;
let post: HTMLElement | null = null;
let postPath = '';
let postTitle = '';
let depth = 0;
let readingTime = 0;
let lastSample = performance.now();
let lastActivity = lastSample;

const scrollMilestones = [50, 100];
const readingMilestones = [30, 60, 120];
const idleLimit = 60_000;

function countPage() {
  const count = tracker.goatcounter?.count;
  if (!count || !main || counted || document.visibilityState !== 'visible') return;

  count({ path: location.pathname, title: document.title, referrer });
  counted = true;
}

function countEvent(path: string, title: string, everyClick = false) {
  tracker.goatcounter?.count?.({ path, title, event: true, no_session: everyClick });
}

function recordScroll(bounds = post?.getBoundingClientRect()) {
  if (!counted || !bounds || !bounds.height || document.visibilityState !== 'visible') return;
  if (bounds.top >= innerHeight || bounds.bottom <= 0) return;

  const progress = Math.min(100, ((innerHeight - bounds.top + 1) / bounds.height) * 100);
  for (const milestone of scrollMilestones) {
    if (depth < milestone && progress >= milestone) {
      countEvent(`scroll/${milestone}/${postPath}`, `${milestone}% reached · ${postTitle}`);
    }
  }
  depth = Math.max(depth, progress);
}

function startPage() {
  const nextMain = document.querySelector('main');
  if (!nextMain || main === nextMain) return;

  main = nextMain;
  referrer = pageUrl || document.referrer;
  pageUrl = location.origin + location.pathname;
  counted = false;
  post = main.querySelector('[data-blog-post]');
  postPath = location.pathname.replace(/^\/|\/$/g, '');
  postTitle = post?.closest('article')?.querySelector('h1')?.textContent?.trim() || document.title;
  depth = 0;
  readingTime = 0;
  lastSample = lastActivity = performance.now();
  countPage();
  recordScroll();
}

function noteActivity() {
  lastActivity = performance.now();
}

function resume() {
  lastSample = lastActivity = performance.now();
  countPage();
  recordScroll();
}

function sampleReadingTime() {
  const now = performance.now();
  const elapsed = now - lastSample;
  lastSample = now;
  if (!post || !counted || document.visibilityState !== 'visible') return;

  const bounds = post.getBoundingClientRect();
  recordScroll(bounds);
  if (!document.hasFocus() || now - lastActivity >= idleLimit) return;
  if (bounds.top >= innerHeight || bounds.bottom <= 0) return;

  // A delayed timer should never turn a suspended tab into reading time.
  const next = readingTime + Math.min(elapsed, 1000);
  for (const seconds of readingMilestones) {
    if (readingTime < seconds * 1000 && next >= seconds * 1000) {
      countEvent(`reading/${seconds}s/${postPath}`, `${seconds}s active · ${postTitle}`);
    }
  }
  readingTime = next;
}

function recordClick(event: MouseEvent) {
  if (event.button !== (event.type === 'auxclick' ? 1 : 0)) return;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement)) return;

  const url = new URL(link.href);
  if (link.hasAttribute('data-blog-rss')) {
    countEvent(`rss-click/${post ? postPath : 'index'}`, 'RSS link click', true);
  } else if (link.closest('[data-blog-index]') && url.origin === location.origin) {
    const slug = url.pathname.replace(/^\/|\/$/g, '');
    countEvent(`index-click/${slug}`, `Blog index click · ${link.querySelector('.title')?.textContent?.trim() || slug}`, true);
  } else if (post?.contains(link) && /^https?:$/.test(url.protocol) && url.origin !== location.origin) {
    const destination = url.host + url.pathname;
    countEvent(`outbound/${postPath}/${destination}`, `${postTitle} → ${destination}`, true);
  }
}

document.querySelector('script[data-goatcounter]')?.addEventListener('load', resume, { once: true });
document.addEventListener('astro:page-load', startPage);
document.addEventListener('visibilitychange', resume);
document.addEventListener('pointerdown', noteActivity, { passive: true });
document.addEventListener('keydown', noteActivity);
document.addEventListener('click', recordClick, true);
document.addEventListener('auxclick', recordClick, true);
window.addEventListener('focus', resume);
window.addEventListener('scroll', () => {
  noteActivity();
  recordScroll();
}, { passive: true });
window.setInterval(sampleReadingTime, 1000);
startPage();
