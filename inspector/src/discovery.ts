import type { APIResponse } from 'playwright';
import { DEFAULT_COLLECTION_LIMIT, DESKTOP_VIEWPORT, MAX_SCAN_URLS } from './types.js';
import { launchInspectionBrowser, type BrowserAccess } from './browser-network.js';

type DiscoveredPage = { url: string; title: string };
const maxDepth = 2;
const nonPage = /\.(?:pdf|hwp[x]?|docx?|xlsx?|pptx?|odt|csv|txt|zip|rar|7z|gz|xml|json|rss|css|m?js|png|jpe?g|gif|webp|svg|ico|mp[34]|woff2?|exe)(?:\/|$)/i;
const action = /(?:^|[^a-z])(?:log[-_]?out|sign[-_]?out|logoff|download|delete|remove)(?:[^a-z]|$)|(?:file(?:down|download)|doLogout|doDelete)/i;

function pageUrl(value: string, base?: string) {
  try {
    const url = new URL(value, base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 4096) return;
    url.hash = '';
    return url;
  } catch {
    return;
  }
}

function key(url: URL) {
  const canonical = new URL(url.href);
  canonical.searchParams.sort();
  return canonical.href;
}

function eligible(url: URL) {
  let pathname: string;
  try { pathname = decodeURIComponent(url.pathname); } catch { return false; }
  return !nonPage.test(pathname) && isReadOnlyUrl(url,pathname);
}

function isReadOnlyUrl(url: URL, pathname = url.pathname) {
  return !action.test(pathname) &&
    !Array.from(url.searchParams).some(([name,value]) => /^(?:action|cmd|mode|act|method)$/i.test(name) && action.test(value));
}

function isSeedRedirect(seed: URL, destination: URL) {
  return !seed.port && !destination.port &&
    seed.hostname.replace(/^www\./, '') === destination.hostname.replace(/^www\./, '') &&
    (seed.protocol === destination.protocol || (seed.protocol === 'http:' && destination.protocol === 'https:'));
}

export async function discoverPages(input: string, limit = DEFAULT_COLLECTION_LIMIT, access?: BrowserAccess) {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SCAN_URLS) {
    throw new Error(`수집 페이지 수를 1~${MAX_SCAN_URLS}개 사이의 정수로 입력하세요.`);
  }
  const seed = pageUrl(input);
  if (!seed || !eligible(seed)) throw new Error('공개 웹페이지(HTML)의 시작 주소를 입력하세요.');
  const browser = await launchInspectionBrowser(access);
  try {
    const context = await browser.newContext({
      locale:'ko-KR', viewport:DESKTOP_VIEWPORT, acceptDownloads:false, serviceWorkers:'block'
    });
    const page = await context.newPage();
    let origin = seed.origin;
    let preparedDocument: {url:string; response:APIResponse; used:boolean} | undefined;
    const maxVisits = Math.ceil(limit * 1.6);
    const deadline = Date.now() + (limit <= DEFAULT_COLLECTION_LIMIT ? 35_000 : 85_000);
    const timeLeft = () => Math.max(0, deadline-Date.now());
    await context.route('**/*', async route => {
      const request = route.request();
      if (!['GET','HEAD'].includes(request.method())) return route.abort();
      const url = pageUrl(request.url());
      if (request.isNavigationRequest()) {
        const prepared = preparedDocument;
        if (!prepared || prepared.used || url?.href !== prepared.url) return route.abort();
        try { if (request.frame() !== page.mainFrame()) return route.abort(); } catch { return route.abort(); }
        prepared.used = true;
        return route.fulfill({response:prepared.response});
      }
      if (url?.origin !== origin || !['script','stylesheet','xhr','fetch'].includes(request.resourceType()) || !isReadOnlyUrl(url)) {
        return route.abort();
      }
      try {
        const resource = await route.fetch({maxRedirects:0,timeout:Math.min(4000,Math.max(1,timeLeft()))});
        try {
          if (resource.status() >= 300 && resource.status() < 400) return await route.abort();
          return await route.fulfill({response:resource});
        } finally {
          await resource.dispose();
        }
      } catch {
        return route.abort().catch(() => {});
      }
    });
    await context.routeWebSocket('**/*', socket => socket.close());

    const pages = new Map<string, DiscoveredPage>();
    const queued = new Set([key(seed)]);
    const queue = [{url:seed,depth:0}];
    let skipped = 0;
    let visits = 0;
    while (queue.length && pages.size < limit && visits < maxVisits && timeLeft() > 0) {
      access?.signal.throwIfAborted();
      const item = queue.shift()!;
      const firstPage = visits === 0;
      visits++;
      let current = item.url;
      let response: APIResponse | undefined;
      try {
        for (let redirects=0; redirects<5 && timeLeft()>0; redirects++) {
          response = await context.request.get(current.href,{timeout:Math.min(5000,timeLeft()),maxRedirects:0});
          const next = response.headers().location;
          if (response.status() < 300 || response.status() >= 400 || !next) break;
          const destination = pageUrl(next,current.href);
          if (!destination || !eligible(destination) ||
              (destination.origin !== origin && !(firstPage && isSeedRedirect(seed,destination)))) {
            throw new Error('시작 주소가 다른 사이트로 연결됩니다. 이동한 주소를 시작 URL로 입력하세요.');
          }
          await response.dispose();
          response = undefined;
          current = destination;
        }
        if (!response) throw new Error('시작 주소의 연결을 확인하지 못했습니다.');
        if (!response.ok()) throw new Error(`페이지를 열 수 없습니다(HTTP ${response.status()}).`);
        if (!/^(?:text\/html|application\/xhtml\+xml)(?:[;\s]|$)/i.test(response.headers()['content-type'] ?? '')) {
          throw new Error('시작 주소가 HTML 페이지인지 확인하세요.');
        }
        if (firstPage) origin = current.origin;
        if (pages.has(key(current))) continue;
        preparedDocument = {url:current.href,response,used:false};
        await page.goto(current.href,{waitUntil:'domcontentloaded',timeout:Math.min(5000,Math.max(1,timeLeft()))});
        await page.waitForLoadState('load',{timeout:Math.min(600,Math.max(1,timeLeft()))}).catch(() => {});
        const found = await page.evaluate(() => {
          const name = (value: string | null | undefined) => (value ?? '').replace(/\s+/g,' ').trim().slice(0,200);
          const title = name(document.title) || name(document.querySelector('main h1,[role=main] h1,h1')?.textContent);
          const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]:not([download])'))
            .filter(link => !link.closest('.krds-pagination,.pagination,.paging,[data-pagination]'))
            .map(link => link.href).slice(0,1500);
          return {title,links,url:location.href};
        });
        const finalUrl = pageUrl(found.url);
        if (!finalUrl || finalUrl.origin !== origin || !eligible(finalUrl)) throw new Error('현재 사이트의 페이지를 확인하지 못했습니다.');
        queued.add(key(finalUrl));
        if (!pages.has(key(finalUrl))) pages.set(key(finalUrl),{url:finalUrl.href,title:found.title});
        if (item.depth >= maxDepth) continue;
        for (const value of found.links) {
          if (queue.length >= maxVisits * 3) break;
          const link = pageUrl(value);
          if (!link || link.origin !== origin || !eligible(link) || queued.has(key(link))) continue;
          queued.add(key(link));
          queue.push({url:link,depth:item.depth+1});
        }
      } catch (error) {
        if (firstPage) {
          if (error instanceof Error && !error.message.includes('apiRequestContext') && !error.message.includes('page.goto')) throw error;
          throw new Error('시작 URL을 열지 못했습니다. 주소와 사이트 연결을 확인하세요.');
        }
        skipped++;
      } finally {
        preparedDocument = undefined;
        await response?.dispose();
      }
    }
    return {pages:[...pages.values()],skipped,limited:queue.length>0 && (visits>=maxVisits || !timeLeft() || pages.size>=limit)};
  } finally {
    await browser.close();
  }
}
