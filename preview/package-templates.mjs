// Run after building both Vite projects. The checked-in files also work on static Pages.
// node preview/package-templates.mjs <muindo-map> <ucsadmin>
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

const mapRoot = resolve(process.argv[2] ?? join(homedir(), "muindo-map"));
const adminRoot = resolve(process.argv[3] ?? "../ucsadmin");
const adminRequire = createRequire(join(adminRoot, "package.json"));
const { build } = adminRequire("esbuild");
const { zipSync } = adminRequire("fflate");
const output = resolve("public/template-files");
const text = (root, file) => readFileSync(join(root, file), "utf8");

function collect(root, allowed) {
  const dir = join(root, "dist");
  const files = {};
  for (const path of readdirSync(dir, { recursive: true })) {
    const name = path.replaceAll("\\", "/");
    if (allowed.test(name)) files[name] = readFileSync(join(dir, name));
  }
  return files;
}

function publish(name, files, help) {
  const archive = {};
  for (const [path, data] of Object.entries(files)) {
    // Normalize mixed line endings from the Windows Vite builds before creating either copy.
    const contents = path.endsWith(".html") ? data.toString().replace(/[ \t]*\r*\n/g, "\n") : data;
    const dest = join(output, name.toLowerCase(), path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, contents);
    archive[path] = Buffer.from(contents);
  }
  archive["README.txt"] = Buffer.from("\uFEFF" + name + "\n\n압축을 모두 풀고 Chrome 또는 Edge에서 index.html을 열어 주세요.\n" + help + "\n");
  writeFileSync(join(output, name + ".zip"), zipSync(archive, { level: 9, mtime: new Date(2026, 11, 17) }));
  console.log(name, Object.keys(files).filter(f => f.endsWith(".html")).length, "HTML");
}

const map = collect(mapRoot, /^(?:index\.html|type[123]\.html|(?:icons\/)?[\w-]+\.svg|assets\/[\w-]+\.(?:css|js))$/);
const admin = collect(adminRoot, /^(?:[\w-]+\.html|assets\/[\w.-]+\.(?:css|woff2|svg)|licenses\/[\w-]+\.(?:txt|md)|samples\/[\w-]+\.svg)$/);

// Use the bundled KRDS fonts instead of fetching a remote stylesheet on every open.
let fonts = "";
for (const [file, data] of Object.entries(admin)) {
  if (!file.endsWith(".woff2")) continue;
  const weight = file.includes("Bold") ? 700 : file.includes("Medium") ? 500 : 400;
  map[file] = data;
  fonts += "@font-face{font-family:'Pretendard GOV';font-weight:" + weight + ";font-display:swap;src:url('./" + file.slice(7) + "') format('woff2')}\n";
}
map["assets/fonts.css"] = fonts;
map["licenses/krds-uiux.md"] = admin["licenses/krds-uiux.md"];
map["licenses/openlayers.md"] = readFileSync(join(mapRoot, "node_modules/ol/LICENSE.md"));
for (const [file, data] of Object.entries(map)) {
  if (file.endsWith(".html")) {
    map[file] = data.toString()
      .replace(/(href|src)="\/(?:muindo-map\/)?/g, '$1="./')
      .replace(/https:\/\/cdn\.jsdelivr\.net\/[^"]+pretendard-gov\.min\.css/g, "./assets/fonts.css")
      .replace('type="module" crossorigin', "defer")
      .replaceAll(" crossorigin", "");
  } else if (file.endsWith(".css")) {
    // file: pages cannot load SVG masks via cross-origin requests.
    map[file] = data.toString().replace(/url\(["']?\/(?:muindo-map\/)?(icons\/[\w-]+\.svg)["']?\)/g,
      (_, icon) => "url(data:image/svg+xml;base64," + map[icon].toString("base64") + ")");
  }
}

// A classic deferred bundle works from an extracted ZIP without a module server.
// Reuse the page-specific entry points and Vite's expanded HTML and CSS.
const entries = [];
const editorCss = Object.keys(admin).find(path => /^assets\/editor-.*\.css$/.test(path));
for (const file of Object.keys(admin).filter(path => path.endsWith(".html"))) {
  const entry = text(adminRoot, "src/" + file).match(/<script type="module" src="(\.\/js\/[\w-]+\.js)"/)?.[1];
  if (!entry) throw new Error("Missing entry point for " + file);
  entries.push("case " + JSON.stringify(file.slice(0, -5)) + ": require(" + JSON.stringify(entry) + "); break;");
  const extra = file.startsWith("inquiry-") ? '<link rel="stylesheet" href="./' + editorCss + '">\n' : "";
  admin[file] = admin[file].toString()
    .replace(/\s*<script type="module"[^>]*><\/script>/g, "")
    .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
    .replaceAll(" crossorigin", "")
    .replace("</head>", extra + '<script defer src="./assets/ucsadmin.js"></script>\n</head>');
}
const bundle = await build({
  stdin: {
    resolveDir: join(adminRoot, "src"),
    contents: 'require("./js/common.js"); switch(document.body.dataset.page){' + entries.join("\n") + "}",
  },
  bundle: true, format: "iife", write: false, minify: true,
  loader: { ".css": "empty", ".html": "text" },
  plugins: [{
    name: "template-demo-storage",
    setup(context) {
      context.onLoad({ filter: /[\\/]src[\\/]js[\\/][\w-]+\.js$/ }, ({ path }) => ({
        // Isolate the demo's example data. A new tab starts a fresh tour.
        contents: readFileSync(path, "utf8").replaceAll("'ucs.", "'ucs.template-admin.")
          .replaceAll(/localStorage\.(\w+Item)\(key\('visited'\)/g, "sessionStorage.$1(key('visited')"),
      }));
    },
  }],
});
admin["assets/ucsadmin.js"] = bundle.outputFiles[0].contents;
publish("UCSMAP", map, "type1.html 기본형 · type2.html 좌측 메뉴형 · type3.html 검색 패널형\n배경지도를 표시하려면 인터넷 연결이 필요합니다.");
publish("UCSADMIN", admin, "index.html 좌측 트리형 · top.html 상단 메뉴형 · login.html 로그인 · guide.html 컴포넌트 가이드\n로그인 화면에서는 자동 입력을 누른 뒤 로그인하세요.\n브라우저에 예시 데이터만 저장하는 체험판입니다. 실제 개인정보를 입력하지 마세요.");
