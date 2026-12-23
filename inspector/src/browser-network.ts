import { lookup } from 'node:dns/promises';
import { createServer, request } from 'node:http';
import { BlockList, connect, type Socket } from 'node:net';
import { chromium } from 'playwright';

const nonPublic = new BlockList();
for (const [address,prefix] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['192.88.99.0',24],
  ['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]
] as const) nonPublic.addSubnet(address,prefix,'ipv4');

async function publicAddress(hostname: string) {
  const addresses = await lookup(hostname,{family:4,all:true});
  if (!addresses.length || addresses.some(({address}) => nonPublic.check(address,'ipv4'))) {
    throw new Error('인터넷에 공개된 웹사이트 주소를 입력하세요.');
  }
  return addresses[0].address;
}

export async function verifyPublicUrl(input: string) {
  const url = new URL(input);
  if (!['http:','https:'].includes(url.protocol) || url.port || url.username || url.password) {
    throw new Error('기본 포트의 공개 HTTP(S) 주소를 입력하세요.');
  }
  await publicAddress(url.hostname);
}

export async function startPublicProxy() {
  const sockets = new Set<Socket>();
  const retain = (socket: Socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
  };
  const proxy = createServer((incoming,outgoing) => {
    const fail = () => {
      if (!outgoing.headersSent && !outgoing.destroyed) outgoing.writeHead(502).end();
      else outgoing.destroy();
    };
    void (async () => {
      const url = new URL(incoming.url ?? '');
      if (url.protocol !== 'http:' || url.port || url.username || url.password) return fail();
      const address = await publicAddress(url.hostname);
      if (outgoing.destroyed) return;
      const headers = {...incoming.headers,host:url.host,connection:'close'};
      delete headers['proxy-authorization' as keyof typeof headers];
      delete headers['proxy-connection' as keyof typeof headers];
      const upstream = request({host:address,port:80,path:url.pathname+url.search,method:incoming.method,headers}, response => {
        outgoing.writeHead(response.statusCode ?? 502,response.headers);
        response.pipe(outgoing);
      });
      upstream.setTimeout(25_000, () => upstream.destroy());
      upstream.on('error',fail);
      outgoing.on('close',() => upstream.destroy());
      incoming.pipe(upstream);
    })().catch(fail);
  });
  proxy.on('connection',retain);
  proxy.on('connect',(incoming,client,head) => {
    void (async () => {
      const authority = /^([a-z0-9.-]+):443$/i.exec(incoming.url ?? '');
      if (!authority) { client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
      const address = await publicAddress(authority[1]);
      if (client.destroyed) return;
      const upstream = connect({host:address,port:443});
      retain(upstream);
      upstream.setTimeout(60_000,() => upstream.destroy());
      upstream.on('close',() => client.destroy());
      client.on('close',() => upstream.destroy());
      upstream.once('connect',() => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) upstream.write(head);
        client.pipe(upstream).pipe(client);
      });
    })().catch(() => client.end('HTTP/1.1 403 Forbidden\r\n\r\n'));
  });
  await new Promise<void>((resolve,reject) => {
    proxy.once('error',reject);
    proxy.listen(0,'127.0.0.1',resolve);
  });
  const address = proxy.address();
  if (!address || typeof address === 'string') throw new Error('검사 연결을 준비할 수 없습니다.');
  return {
    url:`http://127.0.0.1:${address.port}`,
    close() {
      proxy.close();
      for (const socket of sockets) socket.destroy();
    }
  };
}

export type BrowserAccess = {url:string; signal:AbortSignal};

export async function launchInspectionBrowser(access?: BrowserAccess) {
  access?.signal.throwIfAborted();
  const browser = await chromium.launch({headless:true,...(access && {
    proxy:{server:access.url,bypass:'<-loopback>'},
    args:['--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--disable-quic']
  })});
  if (access) {
    const close = () => { void browser.close().catch(() => {}); };
    access.signal.addEventListener('abort',close,{once:true});
    browser.once('disconnected',() => access.signal.removeEventListener('abort',close));
    if (access.signal.aborted) close();
  }
  return browser;
}
