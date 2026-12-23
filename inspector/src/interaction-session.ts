import type { BrowserContext } from 'playwright';

export async function isolateInteractions(context: BrowserContext): Promise<() => number> {
  let denied = 0;
  const behaviorRequests = new Set(['document','xhr','fetch','script','eventsource','websocket']);
  await context.route('**/*', route => {
    const request = route.request();
    if (!['GET','HEAD'].includes(request.method()) || behaviorRequests.has(request.resourceType())) denied++;
    return route.abort();
  });
  await context.setOffline(true);
  return () => denied;
}
